import type { EngineInterface } from 'claude-code'
import { hash, note, platformOf } from './track'

// ── Disk watch ──────────────────────────────────────────────────────────────────────────────────────
// Every drive's read and write speed every 5 minutes (averages since the last sample, from the OS's
// cumulative counters, per drive), which processes started by Claude wrote the most, and once a day each
// drive's health. One sampler for the whole machine: every chat with Disk watch on looks at a shared file,
// ~/.claude/crew-map/disk2.json, and only the one that finds it due (and takes its lock) samples. Each sample
// is one short command that ends (PowerShell on Windows; /proc on Linux; ioreg on macOS). Health without admin:
// on Windows the NVMe health log (a query-only handle, no access rights) and Windows' own health status; on
// macOS diskutil; on Linux smartctl only if installed. Off, nothing runs. Nothing is installed.
// (1.15.0's first build kept one drive in disk.json: a chat still on that code keeps using it and its own lock;
// this one only reads it once, for its log.)

/** Sustained writing this fast (MB/s, averaged over a sample) on a drive is heavy: amber. */
export const HEAVY_MBS = 100
export const SAMPLE_MS = 5 * 60_000
export const HEALTH_MS = 24 * 3_600_000
/** A drive asleep at the daily check is looked at again this much later (never woken for it). */
const ASLEEP_RETRY_MS = 3_600_000
const KEEP = 12
const LOG_KEEP = 20
const LOCK_MS = 2 * 60_000
/** A speed past this (MB/s) is a counter that jumped, not a reading. */
const ABSURD_MBS = 50_000

/** A program Claude started, by name only (its command line can hold secrets: never kept). */
export type DiskWriter = { pid: number; proc: string; mbs: number; bytes: number }
/** A drive as the OS lists it, by a key from its serial number (hashed: the serial itself is never kept). */
export type DriveInfo = { key: string; name: string; letters: string[]; model?: string; size?: number; bus?: string; media?: string; system?: boolean; dev?: string }
export type DiskSample = { at: number; drives: Record<string, { r: number; w: number }>; writers: DiskWriter[] }
/**
 * A drive's daily health: Windows' own status (Healthy, Warning, Failing), and where the drive says more (NVMe):
 * wear (% of its rated life used), what's left, total written, temperature, spare, hours. `why`: nothing readable.
 */
export type DriveHealth = { at: number; /** How the drive connects (NVMe, SATA, USB) and what it is (SSD, HDD), as Windows says. */ bus?: string; media?: string; status?: 'Healthy' | 'Warning' | 'Failing'; wear?: number; pct?: number; written?: number; tempC?: number; spare?: number; hours?: number; asleep?: boolean; why?: 'admin' | 'smartctl' | 'none' }
export type DiskLog = { at: number; t: string; heavy?: boolean }
type RawDrive = { r: number; w: number; t?: number }
/** The shared file: the drives, the raw counters at the last read (for the next sample), the samples, health, log. */
export type DiskFile = {
  v: 2
  drives: DriveInfo[]
  raw?: { at: number; drives: Record<string, RawDrive>; procs: Record<string, number> }
  samples: DiskSample[]
  health: Record<string, DriveHealth>
  log: DiskLog[]
  /** When it was turned on here first (the log says it once). */
  since?: number
}

let home = ''
let me = ''
const path = () => `${home}/.claude/crew-map/disk2.json`
const v1Path = () => `${home}/.claude/crew-map/disk.json`
const lockPath = () => `${home}/.claude/crew-map/disk2.lock`
export const bindDisk = (homeDir: string, id: string) => {
  home = homeDir
  me = id || me || `chat-${Math.random().toString(36).slice(2, 10)}`
}
const empty = (): DiskFile => ({ v: 2, drives: [], samples: [], health: {}, log: [] })
async function readText($: EngineInterface, p: string) {
  return String(
    (await Promise.resolve()
      .then(() => $.fs.read(p) as Promise<string>)
      .catch(() => '')) ?? '',
  )
}
export async function readDisk($: EngineInterface): Promise<DiskFile> {
  if (!home) return empty()
  try {
    const f = JSON.parse(await readText($, path())) as DiskFile
    // (Writers by name only: a command line an earlier build kept is dropped.)
    if (f && f.v === 2 && Array.isArray(f.samples) && Array.isArray(f.log) && Array.isArray(f.drives))
      return { ...f, samples: f.samples.map(x => ({ ...x, writers: (Array.isArray(x.writers) ? x.writers : []).map(w => ({ pid: w.pid, proc: w.proc, mbs: w.mbs, bytes: w.bytes })) })), health: f.health && typeof f.health === 'object' ? f.health : {} }
  } catch {
    // (None yet, or unreadable: start again, from the first build's file if there is one.)
  }
  // The first build's file: its log and when it was turned on (its one drive's health is read again now).
  try {
    const old = JSON.parse(await readText($, v1Path())) as { v?: number; log?: DiskLog[]; since?: number }
    if (old?.v === 1) return { ...empty(), log: Array.isArray(old.log) ? old.log.slice(-LOG_KEEP) : [], ...(old.since ? { since: old.since } : {}) }
  } catch {
    // (No first-build file.)
  }
  return empty()
}
async function save($: EngineInterface, f: DiskFile) {
  await Promise.resolve()
    .then(() => $.fs.write(path(), JSON.stringify(f)))
    .catch(err => note(`disk watch: ${String(err).slice(0, 160)}`))
}
/**
 * The sampler's lock: disk2.lock, made only where none is (the engine's conditional write is one step against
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

// ── Drives and their keys ──
/** A drive's key: from its serial number (else the OS's device id), hashed twice; never the serial itself. */
export const driveKey = (id: string) => `d${hash(id).toString(36)}${hash(`·${id}`).toString(36)}`
/** A Windows disk's key, from Win32_DiskDrive: its serial, else its device id, else its model, size and number. */
export const diskKeyOf = (index: number, serial: string, pnp: string, model: string, size: number) => driveKey(serial.trim() || pnp || `${model.trim()}|${size || 0}|${index}`)
/** A drive's name: its letters ("C:", "D: E:"), else its model, else its device. */
export const driveName = (d: Pick<DriveInfo, 'letters' | 'model' | 'dev'>) => d.letters.join(' ') || d.model || d.dev || 'Drive'
const uniq = (xs: string[]) => [...new Set(xs)]

// ── Reading the counters ──
type Proc = { pid: number; proc: string; w: number }
/** One reading: each drive and its cumulative bytes (and the counters' own clock, seconds, where the OS gives one). */
export type Reading = { drives: (DriveInfo & RawDrive)[]; procs: Proc[] }
/** What a sampler read: now, and (when it took two, a second apart, for a first sample at once) the one before. */
export type Read = { now: Reading; before?: Reading }

const WIN_PROCS = [
  'function Read-Procs {',
  "  $p = @(Get-CimInstance -Query 'SELECT ProcessId,ParentProcessId,Name,ExecutablePath,WriteTransferCount FROM Win32_Process')",
  '  $kids = @{}; foreach ($x in $p) { $k = [int]$x.ParentProcessId; if (-not $kids.ContainsKey($k)) { $kids[$k] = New-Object System.Collections.ArrayList }; [void]$kids[$k].Add($x) }',
  "  $q = New-Object System.Collections.Queue; foreach ($x in $p) { if ($x.Name -ieq 'claude.exe' -and [string]$x.ExecutablePath -notmatch 'WindowsApps') { $q.Enqueue([int]$x.ProcessId) } }",
  '  $seen = @{}; $out = New-Object System.Collections.ArrayList',
  "  while ($q.Count) { $id = $q.Dequeue(); if ($kids.ContainsKey($id)) { foreach ($k in $kids[$id]) { $n = [int]$k.ProcessId; if (-not $seen.ContainsKey($n) -and $k.Name -ine 'claude.exe') { $seen[$n] = 1; $q.Enqueue($n); [void]$out.Add(@($n, [string]$k.Name, [double]$k.WriteTransferCount)) } } } }",
  '  ,$out',
  '}',
].join('\n')
/**
 * Windows: each physical disk's cumulative bytes (perf counters, raw: one row a disk, "1 C:"), the disks
 * themselves (Win32_DiskDrive: index, serial, model, size), the system drive, and each process under Claude
 * Code's claude.exe with its bytes written. `twice`: read, wait a second, read again (the first speeds now).
 */
export const winSample = (twice: boolean) =>
  [
    "$ErrorActionPreference='SilentlyContinue'",
    'function Read-Perf { $o = New-Object System.Collections.ArrayList; foreach ($x in @(Get-CimInstance Win32_PerfRawData_PerfDisk_PhysicalDisk)) { if ($x.Name -ne \'_Total\') { [void]$o.Add(@([string]$x.Name, [double]$x.DiskReadBytesPersec, [double]$x.DiskWriteBytesPersec, [double]$x.Timestamp_PerfTime, [double]$x.Frequency_PerfTime)) } }; ,$o }',
    WIN_PROCS,
    '$a = $null; $pa = $null',
    twice ? '$a = Read-Perf; $pa = Read-Procs; Start-Sleep -Milliseconds 1000' : '',
    '$d = Read-Perf; $procs = Read-Procs',
    '$dd = New-Object System.Collections.ArrayList; foreach ($x in @(Get-CimInstance Win32_DiskDrive)) { [void]$dd.Add(@([int]$x.Index, ([string]$x.SerialNumber).Trim(), [string]$x.PNPDeviceID, [string]$x.Model, [double]$x.Size, [string]$x.InterfaceType, [string]$x.MediaType)) }',
    '@{ a = $a; d = $d; dd = $dd; sys = $env:SystemDrive; pa = $pa; procs = $procs } | ConvertTo-Json -Compress -Depth 5',
  ]
    .filter(Boolean)
    .join('\n')
const arr = (x: unknown): unknown[][] => (Array.isArray(x) ? (x.length && !Array.isArray(x[0]) ? [x] : (x as unknown[]).filter(Array.isArray)) as unknown[][] : [])
const procsOf = (x: unknown): Proc[] => arr(x).map(p => ({ pid: Number(p[0]) || 0, proc: String(p[1] ?? ''), w: Number(p[2]) || 0 }))
/** The Windows sample's answer as readings (exported for tests). */
export const parseWin = (stdout: string): Read | undefined => {
  let j: { a?: unknown; d?: unknown; dd?: unknown; sys?: string; pa?: unknown; procs?: unknown }
  try {
    j = JSON.parse(stdout.trim())
  } catch {
    return undefined
  }
  const sys = String(j.sys ?? 'C:').toUpperCase()
  const disks = new Map(arr(j.dd).map(x => [Number(x[0]), x]))
  const reading = (perf: unknown, procs: unknown): Reading => ({
    drives: arr(perf).flatMap(p => {
      const m = /^(\d+)\s*(.*)$/.exec(String(p[0] ?? '').trim())
      if (!m) return []
      const index = Number(m[1])
      const letters = uniq((m[2] ?? '').toUpperCase().match(/[A-Z]:/g) ?? [])
      const dd = disks.get(index)
      const serial = String(dd?.[1] ?? '').trim()
      const pnp = String(dd?.[2] ?? '')
      const model = String(dd?.[3] ?? '').trim()
      const size = Number(dd?.[4]) || 0
      const freq = Number(p[4]) || 0
      const info: DriveInfo = {
        key: diskKeyOf(index, serial, pnp, model, size),
        name: '',
        letters,
        ...(model ? { model } : {}),
        ...(size ? { size } : {}),
        ...(dd?.[5] ? { bus: String(dd[5]) } : {}),
        ...(/removable|external/i.test(String(dd?.[6] ?? '')) ? { media: 'external' } : {}),
        ...(letters.includes(sys) ? { system: true } : {}),
        dev: String(index),
      }
      return [{ ...info, name: driveName(info), r: Number(p[1]) || 0, w: Number(p[2]) || 0, ...(freq > 0 ? { t: (Number(p[3]) || 0) / freq } : {}) }]
    }),
    procs: procsOf(procs),
  })
  const now = reading(j.d, j.procs)
  if (!now.drives.length) return undefined
  return { now, ...(j.a ? { before: reading(j.a, j.pa) } : {}) }
}
async function readWin($: EngineInterface, twice: boolean): Promise<Read | undefined> {
  const r = await $.process.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', winSample(twice)], { timeoutMs: 30_000 }).catch(() => undefined)
  return r && r.exitCode === 0 ? parseWin(String(r.stdout)) : undefined
}
/** (A second's pause between two readings, off Windows: the shell's sleep.) */
async function pause($: EngineInterface) {
  await $.process.run(['sleep', '1'], { timeoutMs: 5000 }).catch(() => undefined)
}
async function readF($: EngineInterface, p: string) {
  return (await readText($, p)).trim()
}
/** Linux: whole disks in /proc/diskstats (sectors read and written; no partitions, loop, ram or dm devices). */
export const linuxDisks = (diskstats: string) =>
  diskstats
    .split('\n')
    .map(line => line.trim().split(/\s+/))
    .filter(f => {
      const name = f[2] ?? ''
      return !!name && !/^(loop|ram|zram|dm-|sr|md)/.test(name) && !/^(sd[a-z]+|vd[a-z]+|xvd[a-z]+|hd[a-z]+)\d+$/.test(name) && !/^(nvme\d+n\d+|mmcblk\d+)p\d+$/.test(name)
    })
    .map(f => ({ name: f[2] as string, r: (Number(f[5]) || 0) * 512, w: (Number(f[9]) || 0) * 512 }))
async function readLinuxOnce($: EngineInterface): Promise<Reading | undefined> {
  const s = await readText($, '/proc/diskstats')
  if (!s) return undefined
  const mounts = await readText($, '/proc/mounts')
  const rootDev = /^\/dev\/(\S+)\s+\/\s/m.exec(mounts)?.[1] ?? ''
  const drives: Reading['drives'] = []
  for (const d of linuxDisks(s)) {
    const sys = `/sys/block/${d.name}`
    const serial = (await readF($, `${sys}/device/serial`)) || (await readF($, `${sys}/device/wwid`)) || (await readF($, `${sys}/wwid`))
    const model = await readF($, `${sys}/device/model`)
    const size = (Number(await readF($, `${sys}/size`)) || 0) * 512
    const removable = (await readF($, `${sys}/removable`)) === '1'
    const info: DriveInfo = { key: driveKey(serial || `${d.name}|${model}|${size}`), name: '', letters: [], ...(model ? { model } : {}), ...(size ? { size } : {}), ...(removable ? { media: 'external' } : {}), ...(rootDev && rootDev.startsWith(d.name) ? { system: true } : {}), dev: d.name }
    drives.push({ ...info, name: driveName(info), r: d.r, w: d.w })
  }
  const ps = await $.process.run(['ps', '-eo', 'pid=,ppid=,comm='], { timeoutMs: 10_000 }).catch(() => undefined)
  const rows = String(ps?.stdout ?? '')
    .split('\n')
    .map(l => l.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s*(.*)$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map(m => ({ pid: Number(m[1]), ppid: Number(m[2]), comm: m[3] }))
  const procs: Proc[] = []
  for (const x of descendants(rows, x => x.comm === 'claude').slice(0, 200)) {
    const wb = Number((await readText($, `/proc/${x.pid}/io`)).match(/^write_bytes:\s*(\d+)/m)?.[1])
    if (Number.isFinite(wb)) procs.push({ pid: x.pid, proc: x.comm ?? '', w: wb })
  }
  return drives.length ? { drives, procs } : undefined
}
/**
 * macOS: each physical drive's driver (ioreg, with its whole disk under it): its cumulative bytes read and written.
 * Disk images (IOHDIX) left out. Which process wrote isn't said without root.
 */
export const macDrives = (ioreg: string) =>
  ioreg
    .split(/\n(?=\s*[|+\s]*\+-o IOBlockStorageDriver)/)
    .filter(b => /IOBlockStorageDriver/.test(b) && !/IOHDIX|Virtual Interface/i.test(b))
    .flatMap(b => {
      const r = Number(/"Bytes \(Read\)"=(\d+)/.exec(b)?.[1])
      const w = Number(/"Bytes \(Write\)"=(\d+)/.exec(b)?.[1])
      const dev = /"BSD Name" = "(disk\d+)"/.exec(b)?.[1] ?? ''
      if (!Number.isFinite(r) || !Number.isFinite(w)) return []
      const size = Number(/"Size" = (\d+)/.exec(b)?.[1]) || 0
      const uuid = /"UUID" = "([^"]+)"/.exec(b)?.[1] ?? ''
      const model = (/"Product Name" = "([^"]+)"/.exec(b)?.[1] ?? '').trim()
      return [{ dev, r, w, size, uuid, model, external: /"Removable" = Yes|"Ejectable" = Yes/.test(b) }]
    })
async function readMacOnce($: EngineInterface): Promise<Reading | undefined> {
  const o = await $.process.run(['ioreg', '-c', 'IOBlockStorageDriver', '-r', '-l', '-w', '0', '-d', '3'], { timeoutMs: 10_000 }).catch(() => undefined)
  const t = String(o?.stdout ?? '')
  if (!t) return undefined
  const drives = macDrives(t).map(d => {
    const info: DriveInfo = { key: driveKey(d.uuid || `${d.dev}|${d.model}|${d.size}`), name: '', letters: [], ...(d.model ? { model: d.model } : {}), ...(d.size ? { size: d.size } : {}), ...(d.external ? { media: 'external' } : {}), ...(d.dev === 'disk0' ? { system: true } : {}), dev: d.dev }
    return { ...info, name: driveName(info), r: d.r, w: d.w }
  })
  return drives.length ? { drives, procs: [] } : undefined
}
async function readOther($: EngineInterface, os: string, twice: boolean): Promise<Read | undefined> {
  const once = () => (os === 'mac' ? readMacOnce($) : readLinuxOnce($))
  const before = twice ? await once() : undefined
  if (before) await pause($)
  const now = await once()
  return now ? { now, ...(before ? { before } : {}) } : undefined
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

/** The raw counters a reading leaves for the next sample. */
export const rawOf = (r: Reading, at: number): NonNullable<DiskFile['raw']> => ({ at, drives: Object.fromEntries(r.drives.map(d => [d.key, { r: d.r, w: d.w, ...(d.t ? { t: d.t } : {}) }])), procs: Object.fromEntries(r.procs.map(p => [String(p.pid), p.w])) })
/**
 * One sample from two readings: each drive's average read and write since the last (by the counters' own
 * clock where there is one), and the writers in that time. A drive not in the last reading (new, or back
 * after being pulled out) starts fresh: no speed until the next. A counter that went back (a drive re-plugged)
 * or jumped absurdly gives no speed either.
 */
export const sampleOf = (prev: NonNullable<DiskFile['raw']>, now: Reading, at: number): DiskSample => {
  const wall = Math.max(0.5, (at - prev.at) / 1000)
  const drives: DiskSample['drives'] = {}
  for (const d of now.drives) {
    const p = prev.drives[d.key]
    if (!p || d.r < p.r || d.w < p.w) continue
    const secs = d.t && p.t && d.t > p.t ? d.t - p.t : wall
    const r = (d.r - p.r) / MB / secs
    const w = (d.w - p.w) / MB / secs
    if (r > ABSURD_MBS || w > ABSURD_MBS) continue
    drives[d.key] = { r: Math.round(r * 10) / 10, w: Math.round(w * 10) / 10 }
  }
  // (A program's bytes written are all its output, pipes included, not only to disk: together they are never
  // shown above what the drives wrote in the time, scaled down to fit. A program new since then counts from now.)
  const raw = now.procs
    .map(p => {
      const before = prev.procs[String(p.pid)]
      return { pid: p.pid, proc: p.proc, bytes: before === undefined ? 0 : Math.max(0, p.w - before) }
    })
    .filter(x => x.bytes > 0)
  const diskBytes = Object.values(drives).reduce((n, x) => n + x.w, 0) * MB * wall
  const sum = raw.reduce((n, x) => n + x.bytes, 0)
  const scale = sum > diskBytes ? diskBytes / sum : 1
  const writers = raw
    .map(x => ({ ...x, bytes: Math.round(x.bytes * scale) }))
    .map(x => ({ ...x, mbs: Math.round((x.bytes / MB / wall) * 10) / 10 }))
    .filter(x => x.bytes > 0)
    .sort((x, y) => y.bytes - x.bytes)
    .slice(0, 5)
  return { at, drives, writers }
}

// ── Health (once a day) ──
// Windows, no admin: a handle to \\.\PhysicalDriveN with no access rights (query only), and only
// IOCTL_STORAGE_QUERY_PROPERTY: the NVMe health log (property 50, log page 2) and, where a drive answers, its
// temperature (property 52). SATA and USB drives refuse the NVMe query: Windows' own HealthStatus (no admin)
// is their health. A hard or USB drive that is spun down is left alone (GetDevicePowerState, which doesn't
// wake it). Add-Type compiles for about half a second and is refused in Constrained Language Mode: then
// HealthStatus only. Get-StorageReliabilityCounter (needs admin) is not used.
const DH_TYPE = `using System;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class CrewDH {
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern SafeFileHandle CreateFileW(string n, uint access, uint share, IntPtr sa, uint disp, uint flags, IntPtr t);
  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool DeviceIoControl(SafeFileHandle h, uint code, byte[] i, int il, byte[] o, int ol, out int ret, IntPtr ov);
  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool GetDevicePowerState(SafeFileHandle h, out bool on);
  static SafeFileHandle Open(int disk) { return CreateFileW(@"\\\\.\\PhysicalDrive" + disk, 0, 3, IntPtr.Zero, 3, 0, IntPtr.Zero); }
  static byte[] Q(int disk, byte[] q, int outLen) {
    using (var h = Open(disk)) {
      if (h.IsInvalid) return null;
      var o = new byte[outLen]; int r;
      if (!DeviceIoControl(h, 0x2D1400, q, q.Length, o, o.Length, out r, IntPtr.Zero)) return null;
      if (r < 0 || r > o.Length) return null;
      Array.Resize(ref o, r); return o;
    }
  }
  static void P(byte[] b, int at, int v) { BitConverter.GetBytes(v).CopyTo(b, at); }
  public static int On(int disk) {
    using (var h = Open(disk)) { bool on; if (h.IsInvalid || !GetDevicePowerState(h, out on)) return -1; return on ? 1 : 0; }
  }
  public static double[] Nvme(int disk) {
    var q = new byte[8 + 40 + 512];
    P(q, 0, 50); P(q, 4, 0); P(q, 8, 3); P(q, 12, 2); P(q, 16, 2); P(q, 20, 0); P(q, 24, 40); P(q, 28, 512);
    var o = Q(disk, q, q.Length);
    if (o == null || o.Length < 48) return null;
    if (BitConverter.ToInt32(o, 8) != 3 || BitConverter.ToInt32(o, 12) != 2) return null;
    int off = BitConverter.ToInt32(o, 24), len = BitConverter.ToInt32(o, 28);
    if (off < 40 || len < 512) return null;
    int d = 8 + off;
    if (d + 512 > o.Length) return null;
    return new double[] { o[d], BitConverter.ToUInt16(o, d + 1), o[d + 3], o[d + 5], BitConverter.ToUInt64(o, d + 48), BitConverter.ToUInt64(o, d + 128) };
  }
  public static int Temp(int disk) {
    var q = new byte[12]; P(q, 0, 52);
    var o = Q(disk, q, 512);
    if (o == null || o.Length < 28 || BitConverter.ToInt16(o, 12) < 1) return -999;
    return BitConverter.ToInt16(o, 26);
  }
}`
export const WIN_HEALTH = [
  "$ErrorActionPreference='SilentlyContinue'",
  '$dh = $false',
  `if ($ExecutionContext.SessionState.LanguageMode -eq 'FullLanguage') { try { if (-not ('CrewDH' -as [type])) { Add-Type -TypeDefinition @'\n${DH_TYPE}\n'@ -ErrorAction Stop }; $dh = $true } catch { $dh = $false } }`,
  '$pd = @{}; foreach ($p in @(Get-PhysicalDisk)) { $pd[[string]$p.DeviceId] = $p }',
  '$out = New-Object System.Collections.ArrayList',
  'foreach ($x in @(Get-CimInstance Win32_DiskDrive)) {',
  '  $i = [int]$x.Index; $p = $pd[[string]$i]',
  '  $o = [ordered]@{ i = $i; s = ([string]$x.SerialNumber).Trim(); p = [string]$x.PNPDeviceID; m = ([string]$x.Model).Trim(); z = [double]$x.Size; st = [string]$p.HealthStatus; mt = [string]$p.MediaType; bt = [string]$p.BusType }',
  "  if ($dh) {",
  "    if ($o.mt -eq 'HDD' -or $o.bt -eq 'USB') { if ([CrewDH]::On($i) -eq 0) { $o.asleep = $true } }",
  "    if (-not $o.asleep) { if ($o.bt -eq 'NVMe') { $n = [CrewDH]::Nvme($i); if ($n) { $o.n = $n } }; if (-not $o.n) { $t = [CrewDH]::Temp($i); if ($t -ne -999) { $o.t = $t } } }",
  '  }',
  '  [void]$out.Add($o)',
  '}',
  '@{ dh = $dh; disks = $out } | ConvertTo-Json -Compress -Depth 4',
].join('\n')
const sane = (c: number) => (Number.isFinite(c) && c > 0 && c < 120 ? Math.round(c) : undefined)
const STATUS: Record<string, DriveHealth['status']> = { healthy: 'Healthy', warning: 'Warning', unhealthy: 'Failing' }
/** The Windows health check's answer: each drive's health by its key (exported for tests). */
export const parseWinHealth = (stdout: string, at: number): Record<string, DriveHealth> => {
  let j: { disks?: unknown }
  try {
    j = JSON.parse(stdout.trim())
  } catch {
    return {}
  }
  const disks = (Array.isArray(j.disks) ? j.disks : j.disks ? [j.disks] : []) as Record<string, unknown>[]
  const out: Record<string, DriveHealth> = {}
  for (const d of disks) {
    if (!d || typeof d !== 'object') continue
    const key = diskKeyOf(Number(d.i), String(d.s ?? ''), String(d.p ?? ''), String(d.m ?? ''), Number(d.z) || 0)
    const status = STATUS[String(d.st ?? '').toLowerCase()]
    const h: DriveHealth = { at, ...(status ? { status } : {}), ...(/^(NVMe|SATA|USB|SAS|SCSI|RAID|SD|MMC)$/i.test(String(d.bt ?? '')) ? { bus: String(d.bt) } : {}), ...(/^(SSD|HDD|SCM)$/i.test(String(d.mt ?? '')) ? { media: String(d.mt) } : {}) }
    if (d.asleep === true) h.asleep = true
    const n = Array.isArray(d.n) ? (d.n as unknown[]).map(Number) : undefined
    // (The NVMe log: critical warning, temperature in kelvin, spare %, % used, units written of 512,000 bytes, hours.)
    if (n && n.length >= 6 && n.every(Number.isFinite)) {
      const used = n[3] as number
      if (used >= 0 && used <= 255) {
        h.wear = used
        h.pct = Math.max(0, 100 - used)
      }
      const t = sane((n[1] as number) - 273)
      if (t !== undefined) h.tempC = t
      if ((n[2] as number) >= 0 && (n[2] as number) <= 100) h.spare = n[2] as number
      if ((n[4] as number) > 0) h.written = (n[4] as number) * 512_000
      if ((n[5] as number) > 0 && (n[5] as number) < 2_000_000) h.hours = n[5] as number
    } else {
      const t = sane(Number(d.t))
      if (t !== undefined) h.tempC = t
    }
    if (!h.status && h.pct === undefined) h.why = 'none'
    out[key] = h
  }
  return out
}
async function healthWin($: EngineInterface, at: number) {
  const r = await $.process.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', WIN_HEALTH], { timeoutMs: 60_000 }).catch(() => undefined)
  return r ? parseWinHealth(String(r.stdout ?? ''), at) : {}
}
/** macOS: diskutil's SMART status for each whole physical disk (no root): Verified is Healthy. */
async function healthMac($: EngineInterface, drives: DriveInfo[], at: number) {
  const out: Record<string, DriveHealth> = {}
  for (const d of drives.slice(0, 8)) {
    if (!d.dev) continue
    const r = await $.process.run(['diskutil', 'info', '-plist', d.dev], { timeoutMs: 15_000 }).catch(() => undefined)
    const smart = /<key>SMARTStatus<\/key>\s*<string>([^<]*)<\/string>/.exec(String(r?.stdout ?? ''))?.[1] ?? ''
    const status = /^verified$/i.test(smart) ? 'Healthy' : /^failing$/i.test(smart) ? 'Failing' : undefined
    out[d.key] = { at, ...(status ? { status } : { why: 'none' as const }) }
  }
  return out
}
/** Linux: smartctl, only if it is installed (a missing program rejects); each drive it finds. */
async function healthLinux($: EngineInterface, drives: DriveInfo[], at: number) {
  const out: Record<string, DriveHealth> = {}
  const scan = await $.process.run(['smartctl', '--scan', '-j'], { timeoutMs: 10_000 }).catch(() => undefined)
  if (!scan) {
    for (const d of drives) out[d.key] = { at, why: 'smartctl' }
    return out
  }
  let devs: string[] = []
  try {
    devs = ((JSON.parse(String(scan.stdout)) as { devices?: { name?: string }[] }).devices ?? []).map(x => x.name ?? '').filter(Boolean)
  } catch {
    devs = []
  }
  for (const d of drives.slice(0, 8)) {
    const dev = devs.find(x => d.dev && (x === `/dev/${d.dev}` || d.dev.startsWith(x.replace(/^\/dev\//, ''))))
    if (!dev) {
      out[d.key] = { at, why: 'none' }
      continue
    }
    const r = await $.process.run(['smartctl', '-a', '-j', dev], { timeoutMs: 20_000 }).catch(() => undefined)
    try {
      const j = JSON.parse(String(r?.stdout ?? '')) as { nvme_smart_health_information_log?: { percentage_used?: number; data_units_written?: number; temperature?: number; available_spare?: number; power_on_hours?: number }; smart_status?: { passed?: boolean }; temperature?: { current?: number } }
      const n = j.nvme_smart_health_information_log
      const h: DriveHealth = { at, ...(typeof j.smart_status?.passed === 'boolean' ? { status: j.smart_status.passed ? 'Healthy' : 'Failing' } : {}) }
      if (typeof n?.percentage_used === 'number') Object.assign(h, { wear: n.percentage_used, pct: Math.max(0, 100 - n.percentage_used), ...(n.data_units_written ? { written: n.data_units_written * 512_000 } : {}), ...(typeof n.available_spare === 'number' ? { spare: n.available_spare } : {}), ...(n.power_on_hours ? { hours: n.power_on_hours } : {}) })
      const t = sane(Number(j.temperature?.current ?? n?.temperature))
      if (t !== undefined) h.tempC = t
      // (Not root: smartctl can't open the device.)
      if (!h.status && h.pct === undefined) h.why = r?.exitCode && r.exitCode & 2 ? 'admin' : 'none'
      out[d.key] = h
    } catch {
      out[d.key] = { at, why: 'none' }
    }
  }
  return out
}

// ── The sampler ──
let busy = false
/** Drives whose health is due: never read, a day old, or asleep at the last check an hour ago. */
const healthDueOf = (f: DiskFile, t: number) => f.drives.filter(d => {
  const h = f.health[d.key]
  return !h || t - h.at >= (h.asleep ? ASLEEP_RETRY_MS : HEALTH_MS)
})
/**
 * Samples when due (or now, when asked and the last is over a minute old): only the chat that takes the
 * shared file's lock. No recent sample (just turned on): two readings a second apart, so the first speeds
 * show at once. Health for each drive once a day. What it reads goes in the shared file for every chat.
 */
export async function tickDisk($: EngineInterface, now = false) {
  if (busy || !home) return
  busy = true
  let held = 0
  try {
    const t = Date.now()
    const isDue = (f: DiskFile) => {
      const last = f.raw?.at ?? 0
      return { due: !f.raw || t - last >= SAMPLE_MS || (now && t - last >= 60_000), healthDue: !f.drives.length || healthDueOf(f, t).length > 0 }
    }
    let f = await readDisk($)
    if (!isDue(f).due && !isDue(f).healthDue) return
    held = await takeLock($)
    if (!held) return
    // (Read again under the lock: a chat that held it a moment ago may have just sampled.)
    f = await readDisk($)
    let { due, healthDue } = isDue(f)
    if (!due && !healthDue) return
    const os = await platformOf($)
    const fresh = !f.raw || t - f.raw.at >= 3 * SAMPLE_MS
    // (The drives are listed by a sample: health waits for the first.)
    if (!f.drives.length) due = true
    if (due) {
      const read = os === 'win' ? await readWin($, fresh) : await readOther($, os, fresh)
      if (read) {
        const at = Date.now()
        // (Just turned on: the reading a second before, its clock the counters' own; else the last sample's.)
        const before = fresh ? (read.before ? rawOf(read.before, at - 1000) : undefined) : f.raw
        const drives = read.now.drives.map(({ r, w, t: _t, ...info }) => info)
        if (!f.since) f = addLog({ ...f, since: t }, `Watching ${drives.map(driveName).join(', ') || 'the drive'}`)
        // (Plugged in or pulled out since the last: the list follows, a pulled drive's health goes; one back again starts fresh.)
        const keys = new Set(drives.map(d => d.key))
        f = { ...f, drives, health: Object.fromEntries(Object.entries(f.health).filter(([k]) => keys.has(k))) }
        if (before) {
          const s = sampleOf(before, read.now, at)
          f = { ...f, samples: [...f.samples, s].slice(-KEEP) }
          const top = s.writers[0]
          for (const d of drives) {
            const w = s.drives[d.key]?.w ?? 0
            if (w >= HEAVY_MBS) f = addLog(f, `${driveName(d)} ${fmtMbs(w)} MB/s${top ? ` · ${progName(top.proc)}` : ''}`, true)
          }
        }
        f = { ...f, raw: rawOf(read.now, at) }
        healthDue = healthDueOf(f, t).length > 0
      }
    }
    if (healthDue && f.drives.length) {
      const which = healthDueOf(f, t)
      const at = Date.now()
      const got = os === 'win' ? await healthWin($, at) : os === 'mac' ? await healthMac($, which, at) : await healthLinux($, which, at)
      const health = { ...f.health }
      for (const d of which) {
        const h = got[d.key]
        if (!h) {
          health[d.key] = { at, why: 'none' }
          continue
        }
        // (Asleep: what was known stays, looked at again in an hour.)
        health[d.key] = h.asleep && health[d.key] ? { ...health[d.key], at, asleep: true } : h
        const name = driveName(d)
        const x = health[d.key]
        if (!x || x.asleep) continue
        f = addLog(f, x.pct !== undefined ? `${name} ${x.pct}% · wear ${x.wear}%` : x.status ? `${name} ${x.status}` : x.why === 'admin' ? 'Drive health needs root' : x.why === 'smartctl' ? 'Health: needs smartctl' : `${name} health unavailable`)
      }
      f = { ...f, health }
    }
    await save($, f)
    diskChanged()
  } catch (err) {
    note(`disk watch: ${String(err).slice(0, 160)}`)
  } finally {
    if (held) await dropLock($, held)
    busy = false
  }
}
/** A program as people call it: its name without .exe ("Robocopy"). */
export const progName = (p: string) => p.replace(/\.exe$/i, '')
export const fmtMbs = (n: number) => (n >= 10 ? String(Math.round(n)) : String(Math.round(n * 10) / 10))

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
