import type { EngineInterface } from 'claude-code'
import { note, platformOf } from './track'

// ── Disk watch ──────────────────────────────────────────────────────────────────────────────────────
// The system drive's read and write speed every 5 minutes (as averages since the last sample, from the
// OS's cumulative counters), which processes started by Claude wrote the most, and once a day its health.
// One sampler for the whole machine: every chat with Disk watch on looks at a shared file,
// ~/.claude/crew-map/disk.json, and only the one that finds it due (and takes its lock) samples. Each sample
// is one short command that ends (PowerShell on Windows; sh on Linux; ioreg on macOS); smartctl only if it
// is installed. Off, nothing runs. Nothing is installed.

/** Sustained writing this fast (MB/s, averaged over a 5-minute sample) is heavy: amber. */
export const HEAVY_MBS = 100
export const SAMPLE_MS = 5 * 60_000
export const HEALTH_MS = 24 * 3_600_000
const KEEP = 12
const LOG_KEEP = 20
const LOCK_MS = 2 * 60_000

export type DiskWriter = { pid: number; proc: string; cmd: string; mbs: number; bytes: number }
export type DiskSample = { at: number; r: number; w: number; writers: DiskWriter[] }
export type DiskHealth = { at: number; drive: string; model?: string; size?: number; bus?: string; pct?: number; wear?: number; written?: number; rated?: number; why?: 'admin' | 'smartctl' | 'none' }
export type DiskLog = { at: number; t: string; heavy?: boolean }
/** The shared file: the raw counters at the last read (to make the next sample's averages), the samples, health, log. */
export type DiskFile = {
  v: 1
  /** (1.15.0's first lock, in the file; now disk.lock beside it: left alone.) */
  lock?: { by: string; at: number }
  raw?: { at: number; r: number; w: number; procs: Record<string, number> }
  samples: DiskSample[]
  health?: DiskHealth
  log: DiskLog[]
  /** When it was turned on here first (the log says it once). */
  since?: number
}

let home = ''
let me = ''
const path = () => `${home}/.claude/crew-map/disk.json`
const lockPath = () => `${home}/.claude/crew-map/disk.lock`
export const bindDisk = (homeDir: string, id: string) => {
  home = homeDir
  me = id || me || `chat-${Math.random().toString(36).slice(2, 10)}`
}
const empty = (): DiskFile => ({ v: 1, samples: [], log: [] })
export async function readDisk($: EngineInterface): Promise<DiskFile> {
  if (!home) return empty()
  const t = await Promise.resolve()
    .then(() => $.fs.read(path()) as Promise<string>)
    .catch(() => '')
  try {
    const f = JSON.parse(t) as DiskFile
    return f && f.v === 1 && Array.isArray(f.samples) && Array.isArray(f.log) ? f : empty()
  } catch {
    return empty()
  }
}
async function save($: EngineInterface, f: DiskFile) {
  await Promise.resolve()
    .then(() => $.fs.write(path(), JSON.stringify(f)))
    .catch(err => note(`disk watch: ${String(err).slice(0, 160)}`))
}
/**
 * The sampler's lock: disk.lock, made only where none is (the engine's conditional write is one step against
 * every chat's, whatever their timing). One older than LOCK_MS is a sampler that died: taken over, again only
 * at the version seen, so one chat alone takes it. Answers the version to remove it at, or 0 (not ours).
 */
async function takeLock($: EngineInterface): Promise<number> {
  const mine = JSON.stringify({ by: me, at: Date.now() })
  const got = (await Promise.resolve()
    .then(() => $.fs.write(lockPath(), mine, { ifVersion: 0 }))
    .catch(() => undefined)) as { isSet?: boolean; version?: number } | undefined
  if (got?.isSet) return got.version || -1
  const st = (await Promise.resolve()
    .then(() => $.fs.stat(lockPath()))
    .catch(() => undefined)) as { mtimeMs?: number; version?: number } | undefined
  if (!st?.version || Date.now() - (st.mtimeMs ?? Date.now()) < LOCK_MS) return 0
  const took = (await Promise.resolve()
    .then(() => $.fs.write(lockPath(), mine, { ifVersion: st.version as number }))
    .catch(() => undefined)) as { isSet?: boolean; version?: number } | undefined
  return took?.isSet ? took.version || -1 : 0
}
async function dropLock($: EngineInterface, version: number) {
  await Promise.resolve()
    .then(() => (version > 0 ? $.fs.remove(lockPath(), { ifVersion: version }) : $.fs.remove(lockPath())))
    .catch(() => undefined)
}
const addLog = (f: DiskFile, t: string, heavy = false): DiskFile => ({ ...f, log: [...f.log, { at: Date.now(), t, ...(heavy ? { heavy: true } : {}) }].slice(-LOG_KEEP) })
const MB = 1024 * 1024

// ── Reading the counters ──
type Raw = { r: number; w: number; procs: { pid: number; proc: string; w: number; cmd: string }[] }
/** Windows: the drives' cumulative bytes (perf counters, raw), and each process under Claude Code's claude.exe with its bytes written. */
const WIN_SAMPLE = [
  "$ErrorActionPreference='SilentlyContinue'",
  "$d = Get-CimInstance Win32_PerfRawData_PerfDisk_PhysicalDisk -Filter \"Name='_Total'\"",
  '$p = @(Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,ExecutablePath,WriteTransferCount,CommandLine)',
  '$kids = @{}; foreach ($x in $p) { $k = [int]$x.ParentProcessId; if (-not $kids.ContainsKey($k)) { $kids[$k] = New-Object System.Collections.ArrayList }; [void]$kids[$k].Add($x) }',
  "$q = New-Object System.Collections.Queue; foreach ($x in $p) { if ($x.Name -ieq 'claude.exe' -and [string]$x.ExecutablePath -notmatch 'WindowsApps') { $q.Enqueue([int]$x.ProcessId) } }",
  '$seen = @{}; $out = New-Object System.Collections.ArrayList',
  "while ($q.Count) { $id = $q.Dequeue(); if ($kids.ContainsKey($id)) { foreach ($k in $kids[$id]) { $n = [int]$k.ProcessId; if (-not $seen.ContainsKey($n) -and $k.Name -ine 'claude.exe') { $seen[$n] = 1; $q.Enqueue($n); $c = [string]$k.CommandLine; [void]$out.Add(@($n, [string]$k.Name, [double]$k.WriteTransferCount, $c.Substring(0, [Math]::Min(160, $c.Length)))) } } } }",
  "@{ r = [double]$d.DiskReadBytesPersec; w = [double]$d.DiskWriteBytesPersec; procs = $out } | ConvertTo-Json -Compress -Depth 4",
].join('\n')
async function rawWin($: EngineInterface): Promise<Raw | undefined> {
  const r = await $.process.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', WIN_SAMPLE], { timeoutMs: 30_000 }).catch(() => undefined)
  if (!r || r.exitCode !== 0) return undefined
  try {
    const j = JSON.parse(String(r.stdout).trim()) as { r: number; w: number; procs?: unknown }
    const list = Array.isArray(j.procs) ? j.procs : j.procs ? [j.procs] : []
    return { r: Number(j.r) || 0, w: Number(j.w) || 0, procs: (list as unknown[][]).filter(Array.isArray).map(x => ({ pid: Number(x[0]) || 0, proc: String(x[1] ?? ''), w: Number(x[2]) || 0, cmd: String(x[3] ?? '') })) }
  } catch {
    return undefined
  }
}
/** Linux: /proc/diskstats (whole disks: sectors read and written), and Claude's descendants' write_bytes. */
async function rawLinux($: EngineInterface): Promise<Raw | undefined> {
  const s = await Promise.resolve()
    .then(() => $.fs.read('/proc/diskstats') as Promise<string>)
    .catch(() => '')
  if (!s) return undefined
  let r = 0
  let w = 0
  for (const line of s.split('\n')) {
    const f = line.trim().split(/\s+/)
    const name = f[2] ?? ''
    // (Whole disks only: no partitions, loop or ram devices.)
    if (!name || /^(loop|ram|zram|dm-|sr)/.test(name) || /^(sd[a-z]+|vd[a-z]+|xvd[a-z]+|hd[a-z]+)\d+$/.test(name) || /^(nvme\d+n\d+|mmcblk\d+)p\d+$/.test(name)) continue
    r += (Number(f[5]) || 0) * 512
    w += (Number(f[9]) || 0) * 512
  }
  const ps = await $.process.run(['ps', '-eo', 'pid=,ppid=,comm=,args='], { timeoutMs: 10_000 }).catch(() => undefined)
  const rows = String(ps?.stdout ?? '')
    .split('\n')
    .map(l => l.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s*(.*)$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map(m => ({ pid: Number(m[1]), ppid: Number(m[2]), comm: m[3], args: m[4] }))
  const under = descendants(rows, x => x.comm === 'claude')
  const procs: Raw['procs'] = []
  for (const x of under.slice(0, 200)) {
    const io = await Promise.resolve()
      .then(() => $.fs.read(`/proc/${x.pid}/io`) as Promise<string>)
      .catch(() => '')
    const wb = Number(io.match(/^write_bytes:\s*(\d+)/m)?.[1])
    if (Number.isFinite(wb)) procs.push({ pid: x.pid, proc: x.comm ?? '', w: wb, cmd: (x.args ?? '').slice(0, 160) })
  }
  return { r, w, procs }
}
/** macOS: each drive's cumulative bytes read and written (ioreg). Which process wrote isn't said without root. */
async function rawMac($: EngineInterface): Promise<Raw | undefined> {
  const o = await $.process.run(['ioreg', '-c', 'IOBlockStorageDriver', '-r', '-w', '0'], { timeoutMs: 10_000 }).catch(() => undefined)
  const t = String(o?.stdout ?? '')
  if (!t) return undefined
  const sum = (k: string) => [...t.matchAll(new RegExp(`"${k}"=(\\d+)`, 'g'))].reduce((n, m) => n + Number(m[1]), 0)
  return { r: sum('Bytes \\(Read\\)'), w: sum('Bytes \\(Write\\)'), procs: [] }
}
export const descendants = <T extends { pid: number; ppid: number }>(rows: T[], root: (x: T) => boolean): T[] => {
  const kids = new Map<number, T[]>()
  for (const x of rows) kids.set(x.ppid, [...(kids.get(x.ppid) ?? []), x])
  const roots = rows.filter(root)
  const out: T[] = []
  const seen = new Set(roots.map(x => x.pid))
  const queue = roots.map(x => x.pid)
  while (queue.length) {
    const id = queue.shift() as number
    for (const k of kids.get(id) ?? [])
      if (!seen.has(k.pid) && !root(k)) {
        seen.add(k.pid)
        out.push(k)
        queue.push(k.pid)
      }
  }
  return out
}

/** One sample from two readings of the counters: the averages between them, and the writers in that time. */
export const sampleOf = (prev: NonNullable<DiskFile['raw']>, now: Raw, at: number): DiskSample => {
  const secs = Math.max(1, (at - prev.at) / 1000)
  const writers = now.procs
    .map(p => {
      const before = prev.procs[String(p.pid)]
      const bytes = before === undefined ? 0 : Math.max(0, p.w - before)
      return { pid: p.pid, proc: p.proc, cmd: p.cmd, bytes, mbs: Math.round((bytes / MB / secs) * 10) / 10 }
    })
    .filter(x => x.bytes > 0)
    .sort((x, y) => y.bytes - x.bytes)
    .slice(0, 5)
  return { at, r: Math.round((Math.max(0, now.r - prev.r) / MB / secs) * 10) / 10, w: Math.round((Math.max(0, now.w - prev.w) / MB / secs) * 10) / 10, writers }
}

// ── Health (once a day) ──
const WIN_HEALTH = [
  "$ErrorActionPreference='Stop'",
  '$o = [ordered]@{ drive = $env:SystemDrive }',
  "try { $part = Get-Partition -DriveLetter ($env:SystemDrive.TrimEnd(':')); $disk = Get-Disk -Number $part.DiskNumber; $o.model = [string]$disk.FriendlyName; $o.size = [double]$disk.Size; $o.bus = [string]$disk.BusType",
  '  $pd = Get-PhysicalDisk | Where-Object { [string]$_.DeviceId -eq [string]$part.DiskNumber } | Select-Object -First 1',
  '  try { $rc = $pd | Get-StorageReliabilityCounter; if ($null -ne $rc.Wear) { $o.wear = [double]$rc.Wear } else { $o.err = \'admin\' } } catch { $o.err = \'admin\' }',
  '} catch { $o.err = \'none\' }',
  '$o | ConvertTo-Json -Compress',
].join('\n')
async function healthOf($: EngineInterface, os: string): Promise<DiskHealth> {
  const at = Date.now()
  if (os === 'win') {
    const r = await $.process.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', WIN_HEALTH], { timeoutMs: 30_000 }).catch(() => undefined)
    try {
      const j = JSON.parse(String(r?.stdout ?? '').trim()) as { drive?: string; model?: string; size?: number; bus?: string; wear?: number; err?: string }
      const base = { at, drive: j.drive || 'C:', ...(j.model ? { model: j.model } : {}), ...(j.size ? { size: j.size } : {}), ...(j.bus ? { bus: j.bus } : {}) }
      if (typeof j.wear === 'number') return { ...base, wear: Math.round(j.wear), pct: Math.max(0, 100 - Math.round(j.wear)) }
      return { ...base, why: j.err === 'admin' ? 'admin' : 'none' }
    } catch {
      return { at, drive: 'C:', why: 'none' }
    }
  }
  // macOS and Linux: smartctl, only if it is installed (a missing program rejects).
  const scan = await $.process.run(['smartctl', '--scan', '-j'], { timeoutMs: 10_000 }).catch(() => undefined)
  if (!scan) return { at, drive: 'System drive', why: 'smartctl' }
  let dev = ''
  try {
    dev = (JSON.parse(String(scan.stdout)) as { devices?: { name?: string }[] }).devices?.[0]?.name ?? ''
  } catch {
    dev = ''
  }
  if (!dev) return { at, drive: 'System drive', why: 'none' }
  const r = await $.process.run(['smartctl', '-a', '-j', dev], { timeoutMs: 20_000 }).catch(() => undefined)
  try {
    const j = JSON.parse(String(r?.stdout ?? '')) as { model_name?: string; user_capacity?: { bytes?: number }; device?: { protocol?: string }; nvme_smart_health_information_log?: { percentage_used?: number; data_units_written?: number }; smart_status?: { passed?: boolean } }
    const n = j.nvme_smart_health_information_log
    const base = { at, drive: dev, ...(j.model_name ? { model: j.model_name } : {}), ...(j.user_capacity?.bytes ? { size: j.user_capacity.bytes } : {}), ...(j.device?.protocol ? { bus: j.device.protocol } : {}) }
    if (typeof n?.percentage_used === 'number') return { ...base, wear: n.percentage_used, pct: Math.max(0, 100 - n.percentage_used), ...(n.data_units_written ? { written: n.data_units_written * 512_000 } : {}) }
    // (Not root: smartctl can't open the device.)
    return { ...base, why: r?.exitCode && r.exitCode & 2 ? 'admin' : 'none' }
  } catch {
    return { at, drive: dev, why: 'none' }
  }
}

// ── The sampler ──
let busy = false
/**
 * Samples when due (or now, when asked and the last is over a minute old): only the chat that takes the
 * shared file's lock. Health when it is a day old. What it reads goes in the shared file for every chat.
 */
export async function tickDisk($: EngineInterface, now = false) {
  if (busy || !home) return
  busy = true
  let held = 0
  try {
    const t = Date.now()
    const isDue = (f: DiskFile) => {
      const last = f.raw?.at ?? 0
      return { due: !f.raw || t - last >= SAMPLE_MS || (now && t - last >= 60_000), healthDue: !f.health || t - f.health.at >= HEALTH_MS }
    }
    let f = await readDisk($)
    if (!isDue(f).due && !isDue(f).healthDue) return
    held = await takeLock($)
    if (!held) return
    // (Read again under the lock: a chat that held it a moment ago may have just sampled.)
    f = await readDisk($)
    const { due, healthDue } = isDue(f)
    if (!due && !healthDue) return
    const os = await platformOf($)
    if (!f.since) f = addLog({ ...f, since: t }, `Disk watch on · first reading of ${os === 'win' ? 'C:' : 'the drive'}, health is checked daily`)
    if (due) {
      const raw = os === 'win' ? await rawWin($) : os === 'mac' ? await rawMac($) : await rawLinux($)
      if (raw) {
        const at = Date.now()
        if (f.raw && at - f.raw.at < 3 * SAMPLE_MS) {
          const s = sampleOf(f.raw, raw, at)
          f = { ...f, samples: [...f.samples, s].slice(-KEEP) }
          const top = s.writers[0]
          if (s.w >= HEAVY_MBS) f = addLog(f, `write ${fmtMbs(s.w)} MB/s${top ? ` · ${top.proc} (started by Claude)` : ''}`, true)
        }
        f = { ...f, raw: { at, r: raw.r, w: raw.w, procs: Object.fromEntries(raw.procs.map(p => [String(p.pid), p.w])) } }
      }
    }
    if (healthDue) {
      const h = await healthOf($, os)
      f = { ...f, health: h }
      f = addLog(f, h.pct !== undefined ? `health ${h.pct}% · wear ${h.wear}% · daily check` : h.why === 'admin' ? (os === 'win' ? 'health unavailable · Windows needs admin to read drive health' : 'Drive health needs root') : h.why === 'smartctl' ? 'Health: needs smartctl' : 'health unavailable')
    }
    await save($, { ...f, lock: undefined })
    diskChanged()
  } catch (err) {
    note(`disk watch: ${String(err).slice(0, 160)}`)
  } finally {
    if (held) await dropLock($, held)
    busy = false
  }
}
export const fmtMbs = (n: number) => (n >= 100 ? String(Math.round(n)) : n >= 10 ? String(Math.round(n)) : String(Math.round(n * 10) / 10))

let viewAt = 0
let view: DiskFile | undefined
/** The shared file as the website shows it (read again at most every 5 seconds). */
export async function diskView($: EngineInterface) {
  if (!view || Date.now() - viewAt > 5000) {
    view = await readDisk($)
    viewAt = Date.now()
  }
  return view
}
/** (After a sample here: read again now.) */
export const diskChanged = () => void (viewAt = 0)
