// Disk watch, every drive: per-drive speeds from one reading of the OS's counters, each drive by a key from its
// serial (hashed, never kept), drives plugged in and pulled out, the first speeds at once (two readings a second
// apart), health without admin (the NVMe log, else Windows' own status), sleeping drives left alone, heavy writing
// per drive, and the first build's file. Pretend drives only.
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { build } from 'esbuild'
const here = fileURLToPath(new URL('.', import.meta.url))
const out = join(here, '..', '.build', 'disk-drives-unit.mjs')
await build({ stdin: { contents: "export * from './disk'\n", resolveDir: join(here, '..', '..', 'crew-map', 'hooks'), loader: 'ts' }, outfile: out, bundle: true, format: 'esm', platform: 'node', alias: { 'claude-code': join(here, '..', 'stub.mjs') }, tsconfigRaw: {}, logLevel: 'warning' })
const D = await import(`file://${out.replace(/\\/g, '/')}`)
let fails = 0
const check = (label, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`) }
const MB = 1024 * 1024
let now = Date.parse('2031-05-01T09:00:00Z')
Date.now = () => now

// ── A pretend machine: its drives as Windows lists them, their counters, and its health answers ──
// (Serials built at run time, so nothing here reads like a real one.)
const sn = n => ['PRETEND', 'SN', String(n).padStart(4, '0')].join('-')
const three = () => [
  { i: 1, serial: sn(1), model: 'Pretend NVMe 990 2TB', size: 2e12, letters: ['C:'], bt: 'NVMe', mt: 'SSD', st: 'Healthy', n: [0, 308, 100, 4, 114303746, 6474], r: 9e11, w: 6e11 },
  { i: 0, serial: sn(2), model: 'Pretend SATA 860 1TB', size: 1e12, letters: ['D:'], bt: 'SATA', mt: 'SSD', st: 'Healthy', t: 31, r: 3e11, w: 1e11 },
  { i: 2, serial: sn(3), model: 'Pretend USB Portable', size: 2e12, letters: ['E:'], bt: 'USB', mt: 'HDD', st: 'Healthy', r: 5e10, w: 2e10 },
]
let drives = three()
let addType = true
let runs = []
const perfRows = () => drives.map(d => [`${d.i}${d.letters.length ? ` ${d.letters.join(' ')}` : ''}`, d.r, d.w, now * 10, 1e4])
const sampleOut = twice => {
  const before = twice ? perfRows() : null
  if (twice) { for (const d of drives) { d.r += 2 * MB; d.w += (d.burst ?? 5) * MB }; now += 1000 }
  return JSON.stringify({ a: before, d: perfRows(), dd: drives.map(d => [d.i, ` ${d.serial} `, `SCSI\\DISK&VEN_PRETEND\\${d.i}`, d.model, d.size, 'SCSI', d.bt === 'USB' ? 'External hard disk media' : 'Fixed hard disk media']), sys: 'C:', pa: twice ? [[42, 'node.exe', 1e9, 'node build.mjs']] : null, procs: [[42, 'node.exe', 1e9 + 5 * MB, 'node build.mjs']] })
}
const healthOut = () => JSON.stringify({ dh: addType, disks: drives.map(d => ({ i: d.i, s: d.serial, p: `SCSI\\DISK&VEN_PRETEND\\${d.i}`, m: d.model, z: d.size, st: d.st, mt: d.mt, bt: d.bt, ...(addType && d.asleep ? { asleep: true } : {}), ...(addType && !d.asleep && d.n ? { n: d.n } : {}), ...(addType && !d.asleep && !d.n && d.t !== undefined ? { t: d.t } : {}) })) })
const files = new Map()
const ver = new Map()
const HOME = 'C:/qa-home'
const F2 = `${HOME}/.claude/crew-map/disk2.json`
const F1 = `${HOME}/.claude/crew-map/disk.json`
const $ = {
  env: { get: async n => (n === 'OS' ? 'Windows_NT' : undefined) },
  fs: {
    read: async p => (files.has(p) ? files.get(p) : Promise.reject(new Error('none'))),
    write: async (p, t, o) => {
      const v = files.has(p) ? ver.get(p) : 0
      if (o && 'ifVersion' in o && o.ifVersion !== v) return { isSet: false, version: v }
      files.set(p, t)
      ver.set(p, v + 1)
      return { isSet: true, version: v + 1 }
    },
    stat: async p => (files.has(p) ? { version: ver.get(p), mtimeMs: now } : Promise.reject(new Error('none'))),
    remove: async p => void files.delete(p),
  },
  process: {
    run: async argv => {
      const sc = String(argv[argv.length - 1])
      if (argv[0] !== 'powershell.exe') return { exitCode: 1, stdout: '', stderr: '' }
      if (sc.includes('Win32_PerfRawData')) return runs.push(sc.includes('Start-Sleep') ? 'sample2' : 'sample'), { exitCode: 0, stdout: sampleOut(sc.includes('Start-Sleep')), stderr: '' }
      if (sc.includes('Get-PhysicalDisk')) return runs.push('health'), { exitCode: 0, stdout: healthOut(), stderr: '' }
      return { exitCode: 1, stdout: '', stderr: '' }
    },
  },
}
const shared = () => JSON.parse(files.get(F2) ?? '{}')
const grow = (mbR, mbW, secs = 300) => { for (const d of drives) { d.r += mbR * MB * secs; d.w += (d.burst ?? mbW) * MB * secs } }
const later = async (ms, { r = 1, w = 2 } = {}) => { grow(r, w, ms / 1000); now += ms; await D.tickDisk($) }
const byName = f => Object.fromEntries((f.drives ?? []).map(d => [d.name, d]))

try {
  // ── The scripts themselves: read only ──
  check('the sample: one reading, per disk (not _Total), the disks by serial, the system drive', /Win32_PerfRawData_PerfDisk_PhysicalDisk/.test(D.winSample(false)) && /-ne '_Total'/.test(D.winSample(false)) && /Win32_DiskDrive/.test(D.winSample(false)) && !/Start-Sleep/.test(D.winSample(false)))
  check('...just turned on: two readings a second apart, in the same command', /Read-Perf; \$pa = Read-Procs; Start-Sleep -Milliseconds 1000/.test(D.winSample(true)))
  check('health: a handle with no access rights, only IOCTL_STORAGE_QUERY_PROPERTY, properties 50 and 52; no admin-only counter', /CreateFileW\(@"\\\\\.\\PhysicalDrive" \+ disk, 0, 3/.test(D.WIN_HEALTH) && (D.WIN_HEALTH.match(/DeviceIoControl\(h, 0x[0-9A-F]+/g) ?? []).every(x => x.endsWith('0x2D1400')) && /P\(q, 0, 50\)/.test(D.WIN_HEALTH) && /P\(q, 0, 52\)/.test(D.WIN_HEALTH) && !/Get-StorageReliabilityCounter/.test(D.WIN_HEALTH))
  check('...Add-Type only in Full Language mode, and Windows\' own health status either way', /LanguageMode -eq 'FullLanguage'/.test(D.WIN_HEALTH) && /HealthStatus/.test(D.WIN_HEALTH))
  check('...a spun-down hard or USB drive asked nothing (GetDevicePowerState, which does not wake it)', /if \(\$o\.mt -eq 'HDD' -or \$o\.bt -eq 'USB'\) \{ if \(\[CrewDH\]::On\(\$i\) -eq 0\) \{ \$o\.asleep = \$true \} \}/.test(D.WIN_HEALTH) && /if \(-not \$o\.asleep\)/.test(D.WIN_HEALTH))

  // ── Parsing ──
  const p3 = D.parseWin(sampleOut(false))
  check('three drives: C:, D:, E:, the system one marked, each a key that is not the serial', p3.now.drives.map(d => d.name).join() === 'C:,D:,E:' && p3.now.drives[0].system && !p3.now.drives[1].system && p3.now.drives.every(d => /^d[0-9a-z]+$/.test(d.key) && !d.key.includes('PRETEND')), JSON.stringify(p3.now.drives.map(d => [d.name, d.key])))
  const keys0 = p3.now.drives.map(d => d.key)
  const swapped = JSON.parse(sampleOut(false))
  swapped.d = swapped.d.map(r => [r[0].replace(/^(\d)/, m => String((Number(m) + 1) % 3)), ...r.slice(1)])
  swapped.dd = swapped.dd.map(r => [(r[0] + 1) % 3, ...r.slice(1)])
  check("...keyed by serial, not disk number: renumbered disks keep their keys", D.parseWin(JSON.stringify(swapped)).now.drives.map(d => d.key).join() === keys0.join())
  drives = [{ ...three()[0] }]
  check('one drive', D.parseWin(sampleOut(false)).now.drives.length === 1)
  drives = Array.from({ length: 8 }, (_, i) => ({ ...three()[1], i, serial: sn(10 + i), letters: [String.fromCharCode(67 + i) + ':'] }))
  const p8 = D.parseWin(sampleOut(false))
  check('eight drives: eight keys, C: to J:', p8.now.drives.length === 8 && new Set(p8.now.drives.map(d => d.key)).size === 8 && p8.now.drives.at(-1).name === 'J:', p8.now.drives.map(d => d.name).join())
  drives = [{ ...three()[0], letters: ['C:', 'F:'] }, { ...three()[1], letters: [] }]
  const pl = D.parseWin(sampleOut(false))
  check('two letters on one drive: "C: F:"; no letter: its model', pl.now.drives[0].name === 'C: F:' && pl.now.drives[1].name === 'Pretend SATA 860 1TB', pl.now.drives.map(d => d.name).join(' | '))
  // Health answers.
  drives = three()
  const h3 = D.parseWinHealth(healthOut(), now)
  const [kC, kD, kE] = keys0
  check('health, NVMe (no admin): used 4% → 96% left, 58.5 TB written, 35 °C, spare 100%, 6474 hours; Windows says Healthy', h3[kC]?.pct === 96 && h3[kC].wear === 4 && Math.round(h3[kC].written / 1e11) === 585 && h3[kC].tempC === 35 && h3[kC].spare === 100 && h3[kC].hours === 6474 && h3[kC].status === 'Healthy' && h3[kC].bus === 'NVMe', JSON.stringify(h3[kC]))
  check('...SATA: Windows\' status and its temperature; USB: its status only', h3[kD]?.status === 'Healthy' && h3[kD].tempC === 31 && h3[kD].pct === undefined && h3[kE]?.status === 'Healthy' && h3[kE].tempC === undefined, JSON.stringify([h3[kD], h3[kE]]))
  drives[1].st = 'Warning'
  drives[2].st = 'Unhealthy'
  const hw = D.parseWinHealth(healthOut(), now)
  check('HealthStatus Warning → Warning, Unhealthy → Failing', hw[kD].status === 'Warning' && hw[kE].status === 'Failing')
  drives[2].st = 'Unknown'
  check('...an unknown status: none, and no health value', D.parseWinHealth(healthOut(), now)[kE].status === undefined && D.parseWinHealth(healthOut(), now)[kE].why === 'none')
  addType = false
  const hb = D.parseWinHealth(healthOut(), now)
  check('Add-Type blocked (Constrained Language Mode): Windows\' status only, nothing from the drive', hb[kC].status === 'Healthy' && hb[kC].pct === undefined && hb[kC].tempC === undefined)
  addType = true
  drives = three()
  drives[0].n = [0, 273, 100, 4, 1, 6474]
  check('a 0 °C reading is unknown (no temperature)', D.parseWinHealth(healthOut(), now)[kC].tempC === undefined)
  drives[0].n = [0, 900, 100, 4, 1, 6474]
  check('...and an absurd one too', D.parseWinHealth(healthOut(), now)[kC].tempC === undefined)
  check('a reply that is not the health log (too short a list): not trusted, Windows\' status only', D.parseWinHealth(JSON.stringify({ dh: true, disks: [{ i: 1, s: drives[0].serial, st: 'Healthy', n: [1, 2] }] }), now)[kC].pct === undefined)

  // ── The sampler ──
  drives = three()
  D.bindDisk(HOME, 'local_me')
  // The first build's file, with "admin" health a few hours old and a log.
  files.set(F1, JSON.stringify({ v: 1, since: now - 86_400_000, raw: { at: now - 60_000, r: 1, w: 1, procs: {} }, samples: [], health: { at: now - 3 * 3600_000, drive: 'C:', why: 'admin' }, log: [{ at: now - 86_400_000, t: 'Disk watch on · first reading of C:, health is checked daily' }] }))
  const v1Text = files.get(F1)
  await D.tickDisk($)
  let f = shared()
  check('turned on: two readings a second apart at once (first speeds now), then health of every drive', runs.join() === 'sample2,health' && f.samples.length === 1 && Object.keys(f.samples[0].drives).length === 3 && f.samples[0].drives[kC].w === 5, `${runs} ${JSON.stringify(f.samples)}`)
  check('the first build\'s file: its log kept, health read again at once (not in a day), the old file left as it was', f.log[0].t === 'Disk watch on · first reading of C:, health is checked daily' && f.since && f.health[kC]?.pct === 96 && files.get(F1) === v1Text, JSON.stringify(f.log.map(l => l.t)))
  check('...in a file of its own (disk2.json), so a chat still on the first build never overwrites it', files.has(F2) && f.v === 2)
  check('no serial number in the shared file', !files.get(F2).includes('PRETEND'))
  check('health for each drive, by its key; the log a line each', f.health[kD]?.status === 'Healthy' && f.health[kE]?.status === 'Healthy' && JSON.stringify(f.log.slice(1).map(l => l.t)) === JSON.stringify(['C: 96% · wear 4%', 'D: Healthy', 'E: Healthy']), JSON.stringify(f.log.map(l => l.t)))
  // Five minutes on: one reading, every drive's speed.
  runs = []
  await later(300_000, { r: 1, w: 2 })
  f = shared()
  check('5 minutes on: one reading (no health), each drive its own speed', runs.join() === 'sample' && f.samples.length === 2 && f.samples[1].drives[kD].w === 2 && f.samples[1].drives[kE].r === 1, `${runs} ${JSON.stringify(f.samples[1])}`)
  // Heavy writing on one drive: judged per drive, the line names it.
  drives[1].burst = 150
  await later(300_000)
  f = shared()
  const heavy = f.log.filter(l => l.heavy)
  check('heavy writing judged per drive: one line, naming D:, its speed and the program by name (no .exe)', heavy.length === 1 && /^D: \d+ MB\/s( · [^.]+)?$/.test(heavy[0].t) && f.samples.at(-1).drives[kC].w < 100, JSON.stringify(heavy))
  delete drives[1].burst
  // E: pulled out.
  const e = drives.pop()
  await later(300_000)
  f = shared()
  check('a drive pulled out: it leaves the list, its health goes', f.drives.length === 2 && !f.drives.some(d => d.key === kE) && !f.health[kE] && !f.samples.at(-1).drives[kE], JSON.stringify(Object.keys(byName(f))))
  // Back, its counters from 0 (a fresh plug): no negative or giant speed; it starts fresh.
  drives.push({ ...e, r: 1000, w: 1000 })
  runs = []
  await later(300_000)
  f = shared()
  check('...plugged back in: listed again, no speed this time (it starts fresh), its health read again', f.drives.length === 3 && !f.samples.at(-1).drives[kE] && f.health[kE]?.status === 'Healthy' && runs.join() === 'sample,health', `${runs} ${JSON.stringify(f.samples.at(-1))}`)
  await later(300_000)
  f = shared()
  check('...the next reading: its speed, sane', f.samples.at(-1).drives[kE]?.w === 2, JSON.stringify(f.samples.at(-1).drives[kE]))
  // A counter that goes back (re-plugged between two readings): no speed, never negative.
  drives[2].w = 10
  await later(300_000)
  f = shared()
  check('a counter that went back: no speed for that drive (never negative)', !f.samples.at(-1).drives[kE] && Object.values(f.samples.at(-1).drives).every(x => x.w >= 0))
  // A sleeping drive at its daily check: asked nothing, what was known kept, looked at again in an hour.
  drives[0].n = [0, 308, 100, 4, 114303746, 6474]
  drives[1].mt = 'HDD'
  drives[1].asleep = true
  drives[1].t = 44
  now += 86_400_000
  runs = []
  await later(300_000)
  f = shared()
  check('a hard drive spun down at the daily check: not woken; its last health kept, marked asleep', f.health[kD]?.status === 'Healthy' && f.health[kD].asleep === true && f.health[kD].tempC === 31, JSON.stringify(f.health[kD]))
  delete drives[1].asleep
  runs = []
  await later(300_000)
  check('...not asked again within the hour', runs.join() === 'sample')
  await later(3_600_000)
  f = shared()
  check('...an hour on, awake: read (its temperature now)', runs.includes('health') && f.health[kD]?.tempC === 44 && !f.health[kD].asleep, JSON.stringify(f.health[kD]))
  // Off and on again after a long gap: the first speeds at once again.
  runs = []
  now += 3 * 3600_000
  await D.tickDisk($)
  check('back on after hours: two readings a second apart again (speeds at once)', runs[0] === 'sample2', runs.join())
} catch (err) {
  fails++
  console.log(`FAIL no crash: ${err?.stack ?? err}`)
}
console.log(`${fails} failing check(s)`)
process.exit(fails ? 1 : 0)
