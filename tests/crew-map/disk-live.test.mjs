// Disk watch, live: busy % and speeds per drive, Claude's total and its programs (claude.exe left out, never above
// what the drives did), and the machine's one reader: started while a page looks, kept while any chat looks,
// stopped within 10 s of the last one, the setting going off, or its chat dying (another takes over).
// Pretend drives, programs and chats only; the reader is pretend here (disk-live-process tests the real one).
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { build } from 'esbuild'
const here = fileURLToPath(new URL('.', import.meta.url))
const out = join(here, '..', '.build', 'disk-live-unit.mjs')
await build({ stdin: { contents: "export * from './disklive'\nexport { diskKeyOf, parseWin } from './disk'\n", resolveDir: join(here, '..', '..', 'crew-map', 'hooks'), loader: 'ts' }, outfile: out, bundle: true, format: 'esm', platform: 'node', alias: { 'claude-code': join(here, '..', 'stub.mjs') }, tsconfigRaw: {}, logLevel: 'warning' })
const load = tag => import(`file://${out.replace(/\\/g, '/')}?${tag}`)
const L = await load('unit')
let fails = 0
const check = (label, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`) }
const MB = 1024 * 1024
let now = Date.parse('2031-06-01T10:00:00Z')
Date.now = () => now

// ── The numbers ──
const drive = (key, r, w, t, busy, span) => ({ key, name: key.toUpperCase() + ':', r, w, t, busy, span })
const proc = (pid, name, r, w, start = 1, root = 100) => ({ pid, name, start, r, w, root })
const A = { t: 0, drives: [drive('c', 0, 0, 0, 0, 0), drive('d', 0, 0, 0, 0, 0)], procs: [proc(7, 'node.exe', 0, 0), proc(8, 'git.exe', 0, 0), proc(9, 'pipe.exe', 0, 0)] }
// 2 s later: C: busy 1.2 of 2 s, read 20 MB/s, wrote 10; D: idle; node wrote 6 MB/s, git read 4, pipe "wrote" 50 MB to a pipe.
const B = { t: 2, drives: [drive('c', 40 * MB, 20 * MB, 2, 1.2, 2), drive('d', 0, 0, 2, 0, 2)], procs: [proc(7, 'node.exe', 0, 12 * MB), proc(8, 'git.exe', 8 * MB, 0), proc(9, 'pipe.exe', 0, 50 * MB)] }
let v = L.liveOf(A, B, now)
check('busy % per drive: 100 − idle (C: 60%, D: 0%); MB/s from the counters', v.drives[0].busy === 60 && v.drives[0].r === 20 && v.drives[0].w === 10 && v.drives[1].busy === 0 && v.drives[1].w === 0, JSON.stringify(v.drives))
check("Claude's total never above what the drives did: wrote 31 MB/s by its counters (a pipe's 25 among them), shown 10", v.claude.w === 10 && v.claude.r === 4, JSON.stringify(v.claude))
check('copies of a program under one Claude grouped and counted', (() => { const two = L.liveOf({ ...A, procs: [...A.procs, proc(10, 'node.exe', 0, 0)] }, { ...B, procs: [...B.procs, proc(10, 'node.exe', 0, 2 * MB)] }, now); return two.progs.find(p => p.name === 'node.exe')?.n === 2 && v.progs.every(p => p.n === 1) })())
check('...its programs scaled to fit, by name only, the most first', v.progs.map(p => `${p.name}:${p.r}/${p.w}`).join() === 'pipe.exe:0/8.1,git.exe:4/0,node.exe:0/1.9', JSON.stringify(v.progs))
const busyHi = L.liveOf({ t: 0, drives: [drive('c', 0, 0, 0, 0, 0)], procs: [] }, { t: 1, drives: [drive('c', 0, 0, 1, 3, 2)], procs: [] }, now)
const busyLo = L.liveOf({ t: 0, drives: [drive('c', 0, 0, 0, 5, 0)], procs: [] }, { t: 1, drives: [drive('c', 0, 0, 1, 4, 2)], procs: [] }, now)
check('busy clamped to 0–100 (a counter over its span: 100; one gone back: 0)', busyHi.drives[0].busy === 100 && busyLo.drives[0].busy === 0, JSON.stringify([busyHi.drives, busyLo.drives]))
const idle = L.liveOf({ t: 0, drives: [drive('c', 5, 5, 0, 0, 0)], procs: [proc(7, 'node.exe', 0, 0)] }, { t: 2, drives: [drive('c', 5, 5, 2, 0, 2)], procs: [proc(7, 'node.exe', 9 * MB, 9 * MB)] }, now)
check('no drive busy: 0%, and Claude shown 0 however much its programs moved (all of it pipes or memory)', idle.drives[0].busy === 0 && idle.claude.r === 0 && idle.claude.w === 0 && idle.progs.length === 0, JSON.stringify(idle))
const reused = L.liveOf({ ...A, procs: [proc(7, 'node.exe', 0, 0, 1), proc(8, 'git.exe', 0, 900 * MB)] }, { ...B, procs: [proc(7, 'python.exe', 0, 12 * MB, 5), proc(8, 'git.exe', 0, 1 * MB)] }, now)
check('a pid reused by another program, or a counter gone back: nothing counted for it', reused.claude.w === 0 && reused.progs.length === 0, JSON.stringify(reused.progs))
const nw = L.liveOf({ ...A, procs: [proc(7, 'node.exe', 0, 0)] }, { ...B, procs: [proc(7, 'node.exe', 0, 2 * MB), proc(11, 'new.exe', 0, 9 * MB)] }, now)
check('a program new since the last reading, its start not told: counts from now (nothing yet); one gone, nothing', nw.progs.map(p => p.name).join() === 'node.exe' && nw.claude.w === 1, JSON.stringify(nw.progs))
// A program's start on the reading's clock (born): one that started after the last reading is counted whole.
const P0 = { t: 1000, drives: [drive('c', 0, 0, 1000, 0, 0)], procs: [proc(7, 'node.exe', 0, 0)] }
const P1 = (procs, w = 400 * MB, t = 1002.5) => ({ t, drives: [drive('c', 0, w, t, 1, t - 1000)], procs })
const born = (pid, name, w, at, start = 5) => ({ ...proc(pid, name, 0, w, start), born: at })
const whole = L.liveOf(P0, P1([proc(7, 'node.exe', 0, 0), born(11, 'w.exe', 250 * MB, 1001)]), now)
check('a program started after the last reading: all it wrote counted (250 MB in 2.5 s = 100 MB/s)', whole.claude.w === 100 && whole.progs[0]?.name === 'w.exe' && whole.progs[0].w === 100, JSON.stringify([whole.claude, whole.progs]))
const joined = L.liveOf(P0, P1([born(12, 'old.exe', 900 * MB, 900)]), now)
check("...one started before it but not in Claude's tree then: from now, as before (nothing yet)", joined.claude.w === 0 && joined.progs.length === 0, JSON.stringify(joined.progs))
const reusedNew = L.liveOf({ ...P0, procs: [proc(7, 'old.exe', 0, 900 * MB, 1)] }, P1([born(7, 'w.exe', 250 * MB, 1001, 2)]), now)
const reusedOld = L.liveOf({ ...P0, procs: [proc(7, 'old.exe', 0, 900 * MB, 1)] }, P1([born(7, 'w.exe', 250 * MB, 999, 2)]), now)
const sameStart = L.liveOf({ ...P0, procs: [proc(7, 'w.exe', 0, 900 * MB, 2)] }, P1([born(7, 'w.exe', 100 * MB, 1001, 2)]), now)
check('a reused pid: the new program counted whole only if it started after the last reading; never the old one\'s counters', reusedNew.claude.w === 100 && reusedOld.claude.w === 0, JSON.stringify([reusedNew.claude, reusedOld.claude]))
check('...the same program (same pid and start) whose counter went back: nothing (not counted whole)', sameStart.claude.w === 0, JSON.stringify(sameStart.claude))
const future = L.liveOf(P0, P1([born(11, 'w.exe', 250 * MB, 1010)]), now)
check("a start after this reading (clocks that don't agree): nothing", future.claude.w === 0)
const close = L.liveOf(P0, P1([born(11, 'w.exe', 50 * MB, 1000.2)], 400 * MB, 1000.4), now)
check('two readings less than a second apart (a late reader flushing): a new program not counted whole', close.claude.w === 0, JSON.stringify(close.claude))
const late = L.liveOf(P0, P1([born(11, 'w.exe', 300 * MB, 1200)], 300 * MB, 1300), now)
check('a paused or late reader (300 s between readings): a new program averaged over the whole gap (1 MB/s), no spike', late.claude.w === 1 && late.drives[0].w === 1, JSON.stringify([late.claude, late.drives]))
const capped = L.liveOf(P0, P1([born(11, 'w.exe', 900 * MB, 1001)], 100 * MB), now)
check('...and the caps hold: never above what the drives did', capped.claude.w === 40, JSON.stringify(capped.claude))
const gone = L.liveOf(A, { ...B, drives: [B.drives[0]] }, now)
check('a drive pulled out: left out; a counter going back: no speed', gone.drives.length === 1 && L.liveOf({ t: 0, drives: [drive('c', 9e9, 9e9, 0, 0, 0)] }, { t: 1, drives: [drive('c', 1, 1, 1, 0, 1)] }, now).drives.length === 0)
const mac = L.liveOf({ t: 0, drives: [{ key: 'm', name: '', r: 0, w: 0, t: 0 }] }, { t: 1, drives: [{ key: 'm', name: '', r: MB, w: MB, t: 1 }] }, now)
check('macOS: no busy % and no Claude total (not readable without root): left out', mac.drives[0].busy === undefined && mac.claude === undefined && mac.drives[0].w === 1)
// The reader's line (Windows): disks by the same key as the 5-minute sampler's.
const sn = ['QA', 'LIVE', '1'].join('-')
const line = JSON.stringify({ t: 1e7 * 5, d: [['0 C: F:', 1e7, 2e7, 5 * MB, 7 * MB, 100, 10]], p: [[7, 'node.exe', 3, 1, 2, 500]], dd: [[0, sn, 'PCI\\QA', 'Pretend NVMe', 1e12]] })
const raw = L.parseLiveWin(line)
check("the reader's line: each program's start on the reading's clock (both FILETIMEs: seconds)", raw.procs[0].born === 3 / 1e7 && raw.t === 5, JSON.stringify(raw.procs))
check('...the reader writes the time and each start as UTC FILETIMEs (one clock)', /UtcNow\.ToFileTimeUtc\(\)/.test(L.winLive('x', 'y')) && /CreationDate\.ToFileTimeUtc\(\)/.test(L.winLive('x', 'y')) && !/UtcNow\.Ticks/.test(L.winLive('x', 'y')))
check("the reader's line: drives keyed as the sampler keys them, letters as their name; programs by name and the claude they run under", raw.drives[0].key === L.diskKeyOf(0, sn, 'PCI\\QA', 'Pretend NVMe', 1e12) && raw.drives[0].name === 'C: F:' && raw.drives[0].t === 10 && raw.drives[0].busy === 1e7 && raw.procs[0].root === 500 && raw.t === 5, JSON.stringify(raw))
const sc = L.winLive("local_qa'x", 'C:/qa/disk-live.lock')
check('the reader: read only; ends when its Claude is gone, or its lock gone, stale or not its own', /\$pp = Get-Process -Id \$par; if \(-not \$pp -or \$pp\.StartTime -ne \$p0\) \{ exit 0 \}/.test(sc) && /TotalMilliseconds -gt 10000\) \{ exit 0 \}/.test(sc) && /\$lj\.by -ne \$me\) \{ exit 0 \}/.test(sc) && /\$me = 'local_qa''x'/.test(sc))
check("...claude.exe itself left out; programs by name and pid only (no command line)", /if \(IsClaude\(name\[i\]\)\) \{ q\.Enqueue/.test(sc) && /if \(\$k\.Name -ieq 'claude\.exe'\) \{ \$qu\.Enqueue/.test(sc) && !/CommandLine/.test(sc))
check('...the native process list only where Add-Type may run, else WMI', /LanguageMode -eq 'FullLanguage' -and \[IntPtr\]::Size -eq 8/.test(sc) && /if \(\$null -eq \$pj\) \{/.test(sc) && !/\x00/.test(sc))

// ── The machine's one reader, between pretend chats ──
const files = new Map()
const ver = new Map()
const mt = new Map()
const HOME = 'C:/qa-home'
const LOCK = `${HOME}/.claude/crew-map/disk-live.lock`
const LIVE = `${HOME}/.claude/crew-map/disk-live.json`
let setting = true
const readers = []
// A chat: its own copy of the mod, sharing the files; its pretend reader ends as the real one does.
const chat = async id => {
  const M = await load(id)
  const me = { id, M, alive: true }
  me.$ = {
    env: { get: async n => (n === 'OS' ? 'Windows_NT' : undefined) },
    store: { get: async k => (k === 'diskWatch' ? setting : undefined) },
    fs: {
      read: async p => (files.has(p) ? files.get(p) : Promise.reject(new Error('none'))),
      write: async (p, t, o) => {
        const v = files.has(p) ? ver.get(p) : 0
        if (o && 'ifVersion' in o && o.ifVersion !== v) return { isSet: false, version: v }
        files.set(p, t)
        ver.set(p, v + 1)
        mt.set(p, now)
        return { isSet: true, version: v + 1 }
      },
      stat: async p => (files.has(p) ? { version: ver.get(p), mtimeMs: mt.get(p) } : Promise.reject(new Error('none'))),
      list: async d => [...files.keys()].filter(p => p.startsWith(`${d}/`)).map(p => ({ name: p.slice(d.length + 1), mtimeMs: mt.get(p) })),
      remove: async (p, o) => { if (o && 'ifVersion' in o && ver.get(p) !== o.ifVersion) return; files.delete(p) },
    },
    process: {
      run: async () => ({ exitCode: 1, stdout: '', stderr: '' }),
      spawn: () => {
        const r = { chat: id, running: true, lines: 0 }
        readers.push(r)
        let n = 0
        return (async function* () {
          try {
            for (;;) {
              await new Promise(res => (r.step = res))
              // (As the real one: its Claude gone, or the lock gone, stale or another's: it ends.)
              let lock
              try { lock = JSON.parse(files.get(LOCK)) } catch {}
              if (!me.alive || !lock || lock.by !== id || now - mt.get(LOCK) > 10_000) return { code: 0, signal: null }
              n++
              r.lines++
              yield { stream: 'stdout', text: JSON.stringify({ t: n * 25e6, d: [['0 C:', n * 1e7, n * 25e6, n * 10 * MB, n * 20 * MB, n * 2.5, 1]], p: [[7, 'node.exe', 1, 0, n * MB, 900]], ...(n === 1 ? { dd: [[0, sn, 'p', 'm', 1]] } : {}) }) + '\n' }
            }
          } finally {
            r.running = false
          }
        })()
      },
    },
  }
  me.M.bindLive(HOME, id)
  return me
}
const running = () => readers.filter(r => r.running)
const drive$ = async (chats, secs, { look = [] } = {}) => {
  // Each 2.5 s: pages that look say so (every 2 s, so each tick), each chat ticks, each reader takes a reading.
  for (let t = 0; t < secs; t += 2.5) {
    now += 2500
    for (const c of chats) if (c.alive && look.includes(c.id)) c.M.wantLive()
    for (const c of chats) if (c.alive) await c.M.tickLive(c.$)
    for (const r of running()) r.step?.()
    await new Promise(res => setImmediate(res))
    await new Promise(res => setImmediate(res))
  }
}
try {
  const a = await chat('local_a')
  const b = await chat('local_b')
  check('nothing runs while no page looks', (await drive$([a, b], 10), readers.length === 0 && !files.has(LOCK)))
  a.M.wantLive()
  await a.M.tickLive(a.$)
  check("a page opens Disk watch: this chat takes the machine's lock and starts the one reader", running().length === 1 && running()[0].chat === 'local_a' && JSON.parse(files.get(LOCK)).by === 'local_a')
  await drive$([a, b], 7.5, { look: ['local_a'] })
  const live = await a.M.liveView(a.$)
  check('...its readings shared: busy % and MB/s per drive, Claude\'s total', !!live && live.drives[0].busy === 60 && live.drives[0].w === 8 && live.claude?.w === 0.4, JSON.stringify(live))
  check('...a second page of the same chat: still one reader', (await drive$([a, b], 5, { look: ['local_a', 'local_a'] }), running().length === 1))
  await drive$([a, b], 5, { look: ['local_a', 'local_b'] })
  check('another chat looks too: still one reader (it reads the shared file)', running().length === 1 && !!(await b.M.liveView(b.$)))
  await drive$([a, b], 10, { look: ['local_b'] })
  check("the first chat's page hidden or closed: the reader stays while the other looks", running().length === 1)
  const stopAt = now
  let stopped = 0
  for (let i = 0; i < 8 && !stopped; i++) {
    await drive$([a, b], 2.5)
    if (!running().length) stopped = now - stopAt
  }
  check('the last page closed, hidden or folded: the reader ends within 10 s, its lock gone', stopped > 0 && stopped <= 10_000 && !files.has(LOCK), `${stopped} ms`)
  // The owner's chat dies while another looks: its reader ends with it; the other takes over once the lock is stale.
  await drive$([a, b], 5, { look: ['local_a'] })
  await drive$([a, b], 2.5, { look: ['local_a', 'local_b'] })
  const owner = running()[0]?.chat
  const dead = owner === 'local_a' ? a : b
  const other = dead === a ? b : a
  dead.alive = false
  await drive$([a, b], 2.5, { look: [other.id] })
  check("its chat dies (Claude closed or crashed): its reader ends by itself", !readers.some(r => r.running && r.chat === dead.id))
  await drive$([a, b], 12.5, { look: [other.id] })
  check('...the other chat, still looking, starts the one reader once the lock is stale', running().length === 1 && running()[0].chat === other.id)
  // The setting turned off: it stops at once.
  setting = false
  await drive$([a, b], 2.5, { look: [other.id] })
  await drive$([a, b], 2.5, { look: [other.id] })
  check('Disk watch turned off: the reader ends, nothing starts again', running().length === 0 && !files.has(LOCK))
  setting = true
  check('nothing left running anywhere', running().length === 0 && readers.every(r => !r.running))
} catch (err) {
  fails++
  console.log(`FAIL no crash: ${err?.stack ?? err}`)
}
console.log(`${fails} failing check(s)`)
process.exit(fails ? 1 : 0)
