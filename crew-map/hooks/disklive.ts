import type { EngineInterface } from 'claude-code'
import { diskKeyOf, driveKey, linuxDisks, macDrives } from './disk'
import { note, platformOf } from './track'

// ── Disk watch, live ────────────────────────────────────────────────────────────────────────────────
// While someone looks (the Disk watch fold open in a page that is showing), every LIVE_MS: each drive's busy %
// (as Task Manager's "active time") and read and write speed, and what the programs Claude started read and
// wrote. One reader for the whole machine: the chat holding ~/.claude/crew-map/disk-live.lock runs it and writes
// disk-live.json for every chat. A chat whose page looks touches disk-live/<chat>.want every 2 s; with none of
// those fresh, the setting off, or its chat gone, the reader stops within about 10 s. On Windows it is one
// PowerShell that loops, and ends by itself when the Claude that started it is gone or the lock is no longer
// its; on Linux and macOS the holder reads /proc or ioreg each time (no process stays). The 5-minute history
// sampler (disk.ts) is apart from this.
//
// Accuracy: Windows counts each program's I/O, pipes included, and a read from memory as a read, with no
// per-program disk counter readable without admin. So claude.exe itself (mostly pipes between its processes)
// is left out, and Claude's total, and its programs together, are never shown above what the drives did.

export const LIVE_MS = 2500
/** A page's "looking" counts this long (pages say so every 2 s). */
export const WANT_MS = 6000
/** The reader's lock, not rewritten this long: its chat is gone; another takes over. */
export const LIVE_STALE_MS = 10_000
/** A reading older than this is not shown as live. */
export const LIVE_SHOWN_MS = 8000
const MB = 1024 * 1024
const ABSURD_MBS = 50_000

/** One reading: each drive's cumulative bytes and busy time, and each program under a claude process. */
export type LiveDrive = { key: string; name: string; r: number; w: number; /** Counters' clock, seconds. */ t: number; /** Busy time and the time it is out of (same units), for busy %. */ busy?: number; span?: number }
export type LiveProc = { pid: number; name: string; /** When it started (any stable mark): a pid reused is another program. */ start: number; r: number; w: number; /** The claude process it runs under. */ root: number; /** When it started, in seconds on the reading's own clock (`LiveRaw.t`), where the OS tells. */ born?: number }
/** `procs` only where the OS tells which program read and wrote (not macOS without root). */
export type LiveRaw = { t: number; drives: LiveDrive[]; procs?: LiveProc[] }
/** What a page shows: per drive busy % (absent where the OS gives none) and MB/s; Claude's total; its programs by name. */
export type LiveView = { v: 1; at: number; every: number; drives: { key: string; name: string; busy?: number; r: number; w: number }[]; claude?: { r: number; w: number }; progs: { name: string; r: number; w: number; root: number; /** Its copies (programs of that name under that Claude). */ n: number }[] }

const r1 = (n: number) => Math.round(n * 10) / 10
const clamp = (n: number) => Math.min(100, Math.max(0, n))
/**
 * From two readings: each drive's busy % (100 − idle, clamped 0–100) and MB/s; a drive not in both, or whose
 * counters went back, gives none. Claude's programs: what each read and wrote between them, by pid, the same
 * program only (a pid reused, or counters gone back: nothing); a program new or gone counts from what was seen.
 * Together never above what all the drives did: scaled down to fit.
 */
export function liveOf(prev: LiveRaw, cur: LiveRaw, at: number): LiveView {
  const before = new Map(prev.drives.map(d => [d.key, d]))
  const drives: LiveView['drives'] = []
  let dr = 0
  let dw = 0
  for (const d of cur.drives) {
    const p = before.get(d.key)
    if (!p) continue
    const secs = d.t - p.t
    if (!(secs > 0)) continue
    const r = (d.r - p.r) / MB / secs
    const w = (d.w - p.w) / MB / secs
    if (r < 0 || w < 0 || r > ABSURD_MBS || w > ABSURD_MBS) continue
    const span = (d.span ?? 0) - (p.span ?? 0)
    const busy = d.busy !== undefined && p.busy !== undefined && span > 0 ? r1(clamp(((d.busy - p.busy) / span) * 100)) : undefined
    drives.push({ key: d.key, name: d.name, ...(busy !== undefined ? { busy } : {}), r: r1(r), w: r1(w) })
    dr += r
    dw += w
  }
  const secs = cur.t - prev.t
  const was = new Map((prev.procs ?? []).map(p => [p.pid, p]))
  const per = new Map<string, { name: string; root: number; r: number; w: number; n: number }>()
  let sr = 0
  let sw = 0
  if (secs > 0)
    for (const p of cur.procs ?? []) {
      const q = was.get(p.pid)
      const same = !!q && q.name === p.name && q.start === p.start
      // A program not in the last reading (or a pid reused since): counted whole when it started after that reading
      // (all it did is in this one), else only from now. (Not on a reading less than a second after the last, and
      // not on a start time past this reading: a clock that doesn't agree counts nothing.)
      const fresh = !same && p.born !== undefined && p.born > prev.t && p.born <= cur.t + 1 && secs >= 1
      if (same ? p.r < (q as LiveProc).r || p.w < (q as LiveProc).w : !fresh) continue
      const r = (p.r - (same ? (q as LiveProc).r : 0)) / MB / secs
      const w = (p.w - (same ? (q as LiveProc).w : 0)) / MB / secs
      if (!r && !w) continue
      sr += r
      sw += w
      const k = `${p.name}\u0000${p.root}`
      const x = per.get(k) ?? { name: p.name, root: p.root, r: 0, w: 0, n: 0 }
      x.r += r
      x.w += w
      x.n++
      per.set(k, x)
    }
  const kr = sr > dr ? (sr ? dr / sr : 0) : 1
  const kw = sw > dw ? (sw ? dw / sw : 0) : 1
  const progs = [...per.values()]
    .map(x => ({ name: x.name, root: x.root, r: r1(x.r * kr), w: r1(x.w * kw), n: x.n }))
    .filter(x => x.r > 0 || x.w > 0)
    .sort((a, b) => b.r + b.w - (a.r + a.w) || (a.name < b.name ? -1 : 1))
    .slice(0, 6)
  return { v: 1, at, every: LIVE_MS, drives, ...(cur.procs && prev.procs ? { claude: { r: r1(sr * kr), w: r1(sw * kw) } } : {}), progs }
}

// ── Windows: one PowerShell, looping ──
/** The process list from one native query (SystemProcessInformation, x64 layout), its tree under claude.exe. */
const LIVE_CS = `using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class CrewLive {
  [DllImport("ntdll.dll")] static extern int NtQuerySystemInformation(int c, IntPtr b, int l, out int r);
  static int len = 1 << 20;
  static bool IsClaude(string n) { return string.Equals(n, "claude.exe", StringComparison.OrdinalIgnoreCase); }
  static string Clean(string s) { var b = new StringBuilder(); foreach (char c in s) if (c >= ' ' && c != '"' && c != '\\\\') b.Append(c); return b.ToString(); }
  public static string Tree() {
    IntPtr b = IntPtr.Zero; int r = 0;
    for (int i = 0; i < 8; i++) {
      b = Marshal.AllocHGlobal(len);
      int st = NtQuerySystemInformation(5, b, len, out r);
      if (st == 0) break;
      Marshal.FreeHGlobal(b); b = IntPtr.Zero;
      if (st != unchecked((int)0xC0000004)) return null;
      len = Math.Max(len * 2, r + 65536);
    }
    if (b == IntPtr.Zero) return null;
    try {
      var pid = new List<long>(); var ppid = new List<long>(); var name = new List<string>(); var ct = new List<long>(); var rd = new List<long>(); var wr = new List<long>();
      int off = 0;
      while (off >= 0 && off < r) {
        IntPtr e = IntPtr.Add(b, off);
        int next = Marshal.ReadInt32(e, 0);
        int nl = Marshal.ReadInt16(e, 56) & 0xFFFF; IntPtr nb = Marshal.ReadIntPtr(e, 64);
        name.Add(nl > 0 && nb != IntPtr.Zero ? Marshal.PtrToStringUni(nb, nl / 2) : "");
        ct.Add(Marshal.ReadInt64(e, 32)); pid.Add(Marshal.ReadIntPtr(e, 80).ToInt64()); ppid.Add(Marshal.ReadIntPtr(e, 88).ToInt64());
        rd.Add(Marshal.ReadInt64(e, 232)); wr.Add(Marshal.ReadInt64(e, 240));
        if (next <= 0) break;
        off += next;
      }
      var kids = new Dictionary<long, List<int>>();
      for (int i = 0; i < pid.Count; i++) { List<int> l; if (!kids.TryGetValue(ppid[i], out l)) { l = new List<int>(); kids[ppid[i]] = l; } l.Add(i); }
      var seen = new HashSet<long>(); var q = new Queue<int[]>();
      for (int i = 0; i < pid.Count; i++) if (IsClaude(name[i])) { seen.Add(pid[i]); q.Enqueue(new int[] { i, i }); }
      var o = new StringBuilder();
      while (q.Count > 0) {
        var x = q.Dequeue(); List<int> l;
        if (!kids.TryGetValue(pid[x[0]], out l)) continue;
        foreach (int i in l) {
          // (A child is never older than its parent: an older one's parent id was reused.)
          if (seen.Contains(pid[i]) || ct[i] < ct[x[0]]) continue;
          seen.Add(pid[i]);
          if (IsClaude(name[i])) { q.Enqueue(new int[] { i, i }); continue; }
          if (o.Length > 0) o.Append(',');
          o.Append('[').Append(pid[i]).Append(",\\"").Append(Clean(name[i])).Append("\\",").Append(ct[i]).Append(',').Append(rd[i]).Append(',').Append(wr[i]).Append(',').Append(pid[x[1]]).Append(']');
          q.Enqueue(new int[] { i, x[1] });
        }
      }
      return o.ToString();
    } finally { Marshal.FreeHGlobal(b); }
  }
}`
const q = (s: string) => s.replace(/'/g, "''")
/**
 * The reader: every LIVE_MS one line of JSON (each disk's raw counters, and each program under a claude.exe,
 * claude.exe itself left out, by name and pid only, never its command line), until the Claude that started it
 * is gone or the lock is gone, stale or someone else's. Read only.
 */
export const winLive = (me: string, lock: string) =>
  [
    "$ErrorActionPreference='SilentlyContinue'",
    `$me = '${q(me)}'; $lock = '${q(lock)}'`,
    '$par = [int](Get-CimInstance -Query "SELECT ParentProcessId FROM Win32_Process WHERE ProcessId=$PID").ParentProcessId',
    '$p0 = (Get-Process -Id $par).StartTime',
    '$n = 0; $dd = $null',
    // (The process list in one native query, read only, where Add-Type may run (about half a second, once);
    // else from WMI, which costs more each time.)
    '$fast = $false',
    `if ($ExecutionContext.SessionState.LanguageMode -eq 'FullLanguage' -and [IntPtr]::Size -eq 8) { try { if (-not ('CrewLive' -as [type])) { Add-Type -TypeDefinition @'\n${LIVE_CS}\n'@ -ErrorAction Stop }; $fast = $true } catch { $fast = $false } }`,
    'while ($true) {',
    '  $pp = Get-Process -Id $par; if (-not $pp -or $pp.StartTime -ne $p0) { exit 0 }',
    '  $li = Get-Item -LiteralPath $lock; if (-not $li -or ([DateTime]::UtcNow - $li.LastWriteTimeUtc).TotalMilliseconds -gt ' + LIVE_STALE_MS + ') { exit 0 }',
    '  $lj = $null; try { $lj = (Get-Content -LiteralPath $lock -Raw) | ConvertFrom-Json } catch {}; if (-not $lj -or $lj.by -ne $me) { exit 0 }',
    // (Each line's JSON written by hand: ConvertTo-Json over a couple of hundred programs costs more than the reading.)
    "  function J([string]$v) { '\"' + ($v -replace '[\\\\\"]', '' -replace '[\\x00-\\x1f]', '') + '\"' }",
    "  $d = New-Object System.Collections.ArrayList; foreach ($x in @(Get-CimInstance -Query 'SELECT Name,PercentIdleTime,Timestamp_Sys100NS,DiskReadBytesPersec,DiskWriteBytesPersec,Timestamp_PerfTime,Frequency_PerfTime FROM Win32_PerfRawData_PerfDisk_PhysicalDisk')) { if ($x.Name -ne '_Total') { [void]$d.Add('[' + (J $x.Name) + ',' + [UInt64]$x.PercentIdleTime + ',' + [UInt64]$x.Timestamp_Sys100NS + ',' + [UInt64]$x.DiskReadBytesPersec + ',' + [UInt64]$x.DiskWriteBytesPersec + ',' + [UInt64]$x.Timestamp_PerfTime + ',' + [UInt64]$x.Frequency_PerfTime + ']') } }",
    '  $pj = $null; if ($fast) { $pj = [CrewLive]::Tree() }',
    '  if ($null -eq $pj) {',
    "  $all = @(Get-CimInstance -Query 'SELECT ProcessId,ParentProcessId,Name,CreationDate,ReadTransferCount,WriteTransferCount FROM Win32_Process')",
    '  $kids = @{}; foreach ($x in $all) { $k = [int]$x.ParentProcessId; if (-not $kids.ContainsKey($k)) { $kids[$k] = New-Object System.Collections.ArrayList }; [void]$kids[$k].Add($x) }',
    "  $seen = @{}; $qu = New-Object System.Collections.Queue; foreach ($x in $all) { if ($x.Name -ieq 'claude.exe') { $i = [int]$x.ProcessId; $seen[$i] = 1; $qu.Enqueue(@($i, $i)) } }",
    '  $p = New-Object System.Collections.ArrayList',
    "  while ($qu.Count) { $e = $qu.Dequeue(); $id = $e[0]; $root = $e[1]; if ($kids.ContainsKey($id)) { foreach ($k in $kids[$id]) { $c = [int]$k.ProcessId; if ($seen.ContainsKey($c)) { continue }; $seen[$c] = 1; if ($k.Name -ieq 'claude.exe') { $qu.Enqueue(@($c, $c)) } else { $s = 0; if ($k.CreationDate) { $s = $k.CreationDate.ToFileTimeUtc() }; [void]$p.Add('[' + $c + ',' + (J $k.Name) + ',' + $s + ',' + [UInt64]$k.ReadTransferCount + ',' + [UInt64]$k.WriteTransferCount + ',' + $root + ']'); $qu.Enqueue(@($c, $root)) } } } }",
    "  $pj = $p -join ','",
    '  }',
    "  $dd = ''; if ($n % 24 -eq 0) { $z = New-Object System.Collections.ArrayList; foreach ($x in @(Get-CimInstance -Query 'SELECT Index,SerialNumber,PNPDeviceID,Model,Size FROM Win32_DiskDrive')) { [void]$z.Add('[' + [int]$x.Index + ',' + (J ([string]$x.SerialNumber).Trim()) + ',' + (J $x.PNPDeviceID) + ',' + (J ([string]$x.Model).Trim()) + ',' + [UInt64]$x.Size + ']') }; $dd = ',\"dd\":[' + ($z -join ',') + ']' }",
    "  [Console]::Out.WriteLine('{\"t\":' + [DateTime]::UtcNow.ToFileTimeUtc() + ',\"d\":[' + ($d -join ',') + '],\"p\":[' + $pj + ']' + $dd + '}'); [Console]::Out.Flush()",
    '  $n++',
    `  Start-Sleep -Milliseconds ${LIVE_MS}`,
    '}',
  ].join('\n')
const rows = (x: unknown): unknown[][] => (Array.isArray(x) ? (x.length && !Array.isArray(x[0]) ? [x] : (x as unknown[]).filter(Array.isArray)) as unknown[][] : [])
/** The Windows disks' keys by number, from the reader's disk list (kept between lines: it comes every minute). */
const winKeys = new Map<number, string>()
/** One line of the reader as a reading (exported for tests). */
export function parseLiveWin(line: string): LiveRaw | undefined {
  let j: { t?: number; d?: unknown; p?: unknown; dd?: unknown }
  try {
    j = JSON.parse(line.trim())
  } catch {
    return undefined
  }
  if (!j || typeof j !== 'object') return undefined
  const dd = rows(j.dd)
  if (dd.length) {
    winKeys.clear()
    for (const x of dd) winKeys.set(Number(x[0]), diskKeyOf(Number(x[0]), String(x[1] ?? ''), String(x[2] ?? ''), String(x[3] ?? ''), Number(x[4]) || 0))
  }
  const drives = rows(j.d).flatMap((x): LiveDrive[] => {
    const m = /^(\d+)\s*(.*)$/.exec(String(x[0] ?? '').trim())
    if (!m) return []
    const index = Number(m[1])
    const key = winKeys.get(index)
    if (!key) return []
    const idle = Number(x[1]) || 0
    const sys = Number(x[2]) || 0
    const perf = Number(x[5]) || 0
    const freq = Number(x[6]) || 0
    const letters = [...new Set((m[2] ?? '').toUpperCase().match(/[A-Z]:/g) ?? [])]
    return [{ key, name: letters.join(' '), r: Number(x[3]) || 0, w: Number(x[4]) || 0, t: freq > 0 ? perf / freq : sys / 1e7, busy: sys - idle, span: sys }]
  })
  // (Its start and the reading's time are both FILETIMEs, UTC, in 100 ns: seconds on one clock.)
  const procs = rows(j.p).map(x => ({ pid: Number(x[0]) || 0, name: String(x[1] ?? ''), start: Number(x[2]) || 0, r: Number(x[3]) || 0, w: Number(x[4]) || 0, root: Number(x[5]) || 0, ...(Number(x[2]) > 0 ? { born: Number(x[2]) / 1e7 } : {}) }))
  return { t: (Number(j.t) || 0) / 1e7, drives, procs }
}

// ── Linux and macOS: read each time by the holder ──
async function readText($: EngineInterface, p: string) {
  return String((await Promise.resolve().then(() => $.fs.read(p) as Promise<string>).catch(() => '')) ?? '')
}
const devKeys = new Map<string, { key: string; at: number }>()
async function linuxKey($: EngineInterface, dev: string) {
  const k = devKeys.get(dev)
  if (k && Date.now() - k.at < 60_000) return k.key
  const sys = `/sys/block/${dev}`
  const serial = ((await readText($, `${sys}/device/serial`)) || (await readText($, `${sys}/device/wwid`)) || (await readText($, `${sys}/wwid`))).trim()
  const model = (await readText($, `${sys}/device/model`)).trim()
  const size = (Number((await readText($, `${sys}/size`)).trim()) || 0) * 512
  const key = driveKey(serial || `${dev}|${model}|${size}`)
  devKeys.set(dev, { key, at: Date.now() })
  return key
}
/** Linux: each whole disk's sectors and io_ticks (ms busy); the programs under claude, their storage bytes. */
export async function readLinuxLive($: EngineInterface): Promise<LiveRaw | undefined> {
  const s = await readText($, '/proc/diskstats')
  if (!s) return undefined
  const t = Date.now() / 1000
  // (Seconds since boot now, so a program's start, in clock ticks after boot (100 a second), is on this clock.)
  const up = Number((await readText($, '/proc/uptime')).trim().split(/\s+/)[0])
  const ticks = new Map(s.split('\n').map(l => l.trim().split(/\s+/)).map(f => [f[2] ?? '', Number(f[12]) || 0]))
  const drives: LiveDrive[] = []
  for (const d of linuxDisks(s)) drives.push({ key: await linuxKey($, d.name), name: '', r: d.r, w: d.w, t, busy: ticks.get(d.name) ?? 0, span: t * 1000 })
  const ps = await $.process.run(['ps', '-eo', 'pid=,ppid=,comm='], { timeoutMs: 10_000 }).catch(() => undefined)
  const list = String(ps?.stdout ?? '')
    .split('\n')
    .map(l => l.trim().match(/^(\d+)\s+(\d+)\s+(\S+)/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map(m => ({ pid: Number(m[1]), ppid: Number(m[2]), comm: m[3] ?? '' }))
  const kids = new Map<number, typeof list>()
  for (const x of list) kids.set(x.ppid, [...(kids.get(x.ppid) ?? []), x])
  const seen = new Set<number>()
  const queue: [number, number][] = list.filter(x => x.comm === 'claude').map(x => (seen.add(x.pid), [x.pid, x.pid]))
  const procs: LiveProc[] = []
  while (queue.length && procs.length < 200) {
    const [id, root] = queue.shift() as [number, number]
    for (const k of kids.get(id) ?? []) {
      if (seen.has(k.pid)) continue
      seen.add(k.pid)
      if (k.comm === 'claude') {
        queue.push([k.pid, k.pid])
        continue
      }
      const io = await readText($, `/proc/${k.pid}/io`)
      const r = Number(/^read_bytes:\s*(\d+)/m.exec(io)?.[1])
      const w = Number(/^write_bytes:\s*(\d+)/m.exec(io)?.[1])
      const start = Number((await readText($, `/proc/${k.pid}/stat`)).split(') ').pop()?.split(' ')[19]) || 0
      if (Number.isFinite(r) && Number.isFinite(w)) procs.push({ pid: k.pid, name: k.comm, start, r, w, root, ...(start > 0 && up > 0 ? { born: t - up + start / 100 } : {}) })
      queue.push([k.pid, root])
    }
  }
  return { t, drives, procs }
}
/** macOS: each physical drive's bytes (ioreg); no busy %, and which program wrote isn't readable without root. */
export async function readMacLive($: EngineInterface): Promise<LiveRaw | undefined> {
  const o = await $.process.run(['ioreg', '-c', 'IOBlockStorageDriver', '-r', '-l', '-w', '0', '-d', '3'], { timeoutMs: 10_000 }).catch(() => undefined)
  const s = String(o?.stdout ?? '')
  if (!s) return undefined
  const t = Date.now() / 1000
  return { t, drives: macDrives(s).map(d => ({ key: driveKey(d.uuid || `${d.dev}|${d.model}|${d.size}`), name: '', r: d.r, w: d.w, t })) }
}

// ── One reader for the machine ──
let home = ''
let me = ''
const base = () => `${home}/.claude/crew-map`
const livePath = () => `${base()}/disk-live.json`
const lockPath = () => `${base()}/disk-live.lock`
const wantDir = () => `${base()}/disk-live`
const wantPath = () => `${wantDir()}/${me}.want`
export const bindLive = (homeDir: string, id: string) => {
  home = homeDir
  me = id || me || `chat-${Math.random().toString(36).slice(2, 10)}`
}
let wantAt = 0
let wroteWant = 0
let owning: { version: number } | undefined
let last: LiveRaw | undefined
let busy = false
/** A page of this chat looks now (its Disk watch fold open, the page showing). */
export const wantLive = () => void (wantAt = Date.now())
/** (For tests: what this chat holds.) */
export const liveState = () => ({ owning: !!owning, wanting: Date.now() - wantAt < WANT_MS })
async function anyWant($: EngineInterface) {
  const list = ((await Promise.resolve().then(() => $.fs.list(wantDir())).catch(() => [])) ?? []) as { name: string; mtimeMs?: number }[]
  return list.some(f => f.name.endsWith('.want') && Date.now() - (f.mtimeMs ?? 0) < WANT_MS)
}
type Wrote = { isSet?: boolean; version?: number } | undefined
async function writeAt($: EngineInterface, p: string, text: string, ifVersion?: number): Promise<Wrote> {
  return (await Promise.resolve()
    .then((): Promise<unknown> => (ifVersion === undefined ? $.fs.write(p, text) : $.fs.write(p, text, { ifVersion })))
    .catch(() => undefined)) as Wrote
}
/** The reader's lock: made where none is, or taken over at the version seen once its holder stopped rewriting it. */
async function takeLiveLock($: EngineInterface): Promise<number> {
  const mine = JSON.stringify({ by: me, at: Date.now() })
  const got = await writeAt($, lockPath(), mine, 0)
  if (got?.isSet) return got.version || -1
  const st = (await Promise.resolve()
    .then(() => $.fs.stat(lockPath()))
    .catch(() => undefined)) as { mtimeMs?: number; version?: number } | undefined
  if (!st?.version || Date.now() - (st.mtimeMs ?? Date.now()) < LIVE_STALE_MS) return 0
  const took = await writeAt($, lockPath(), mine, st.version)
  return took?.isSet ? took.version || -1 : 0
}
async function publish($: EngineInterface, raw: LiveRaw) {
  const prev = last
  last = raw
  if (!prev) return
  await writeAt($, livePath(), JSON.stringify(liveOf(prev, raw, Date.now())))
}
async function stopLive($: EngineInterface) {
  const own = owning
  owning = undefined
  last = undefined
  // (The reader sees its lock gone at its next turn and ends; leaving its loop ends it too.)
  if (own) await Promise.resolve().then((): Promise<unknown> => (own.version > 0 ? $.fs.remove(lockPath(), { ifVersion: own.version }) : $.fs.remove(lockPath()))).catch(() => undefined)
}
async function runReader($: EngineInterface, own: { version: number }) {
  let buf = ''
  try {
    const stream = $.process.spawn({ argv: ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', winLive(me, lockPath())] })
    for await (const piece of stream) {
      if (owning !== own) break
      if (piece.stream !== 'stdout') continue
      buf += piece.text
      for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
        const raw = parseLiveWin(buf.slice(0, i))
        buf = buf.slice(i + 1)
        if (raw && owning === own) await publish($, raw)
      }
    }
  } catch (err) {
    note(`disk live: ${String(err).slice(0, 160)}`)
  }
  // (It ended by itself, or could not start: the lock goes, and the next look starts one again.)
  if (owning === own) await stopLive($)
}
/**
 * Every LIVE_MS in each chat (nothing to do unless it looks or holds the reader): says it looks while a page of it
 * does; holding the reader, keeps it while any chat looks and the setting is on (else stops it), else starts one
 * when it looks and none runs.
 */
export async function tickLive($: EngineInterface) {
  if (!home || busy) return
  const now = Date.now()
  const wanting = now - wantAt < WANT_MS
  if (!wanting && !owning && !wroteWant) return
  busy = true
  try {
    if (wanting && now - wroteWant >= 1500) {
      await writeAt($, wantPath(), JSON.stringify({ at: now }))
      wroteWant = now
    } else if (!wanting && wroteWant) {
      await Promise.resolve().then(() => $.fs.remove(wantPath())).catch(() => undefined)
      wroteWant = 0
    }
    const on = (await $.store.get('diskWatch').catch(() => undefined)) === true
    if (owning) {
      if (!on || !(await anyWant($))) return await stopLive($)
      const got = await writeAt($, lockPath(), JSON.stringify({ by: me, at: now }), owning.version)
      if (!got?.isSet) {
        // (Taken over: its holder thought this chat gone. Its reader ends by itself.)
        owning = undefined
        last = undefined
        return
      }
      owning.version = got.version || owning.version
      if ((await platformOf($)) !== 'win') {
        const raw = (await platformOf($)) === 'mac' ? await readMacLive($) : await readLinuxLive($)
        if (raw) await publish($, raw)
      }
      return
    }
    if (!wanting || !on) return
    const v = await takeLiveLock($)
    if (!v) return
    const own = { version: v }
    owning = own
    last = undefined
    if ((await platformOf($)) === 'win') void runReader($, own)
    else {
      const raw = (await platformOf($)) === 'mac' ? await readMacLive($) : await readLinuxLive($)
      if (raw) await publish($, raw)
    }
  } catch (err) {
    note(`disk live: ${String(err).slice(0, 160)}`)
  } finally {
    busy = false
  }
}
let viewAt = 0
let view: LiveView | undefined
/** The machine's live reading, while fresh (read again at most every second). */
export async function liveView($: EngineInterface): Promise<LiveView | undefined> {
  if (!home) return undefined
  if (Date.now() - viewAt > 1000) {
    viewAt = Date.now()
    try {
      const j = JSON.parse(await readText($, livePath())) as LiveView
      view = j && j.v === 1 && Array.isArray(j.drives) ? j : undefined
    } catch {
      view = undefined
    }
  }
  return view && Date.now() - view.at < LIVE_SHOWN_MS ? view : undefined
}
