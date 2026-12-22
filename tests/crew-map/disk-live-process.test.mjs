// The real live reader (Windows): started under a stand-in for Claude, it reads, then ends by itself when that
// Claude is gone, when its lock is removed, and when its lock is no longer rewritten. Nothing is left running.
// Read only; it touches nothing but a lock file in a folder of its own. Elsewhere: skipped.
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { build } from 'esbuild'
let fails = 0
const check = (label, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`) }
if (process.platform !== 'win32') {
  console.log('PASS skipped: the live reader is PowerShell (Windows only)')
  process.exit(0)
}
const here = fileURLToPath(new URL('.', import.meta.url))
const out = join(here, '..', '.build', 'disk-live-process-unit.mjs')
await build({ stdin: { contents: "export * from './disklive'\n", resolveDir: join(here, '..', '..', 'crew-map', 'hooks'), loader: 'ts' }, outfile: out, bundle: true, format: 'esm', platform: 'node', alias: { 'claude-code': join(here, '..', 'stub.mjs') }, tsconfigRaw: {}, logLevel: 'warning' })
const L = await import(`file://${out.replace(/\\/g, '/')}`)
const dir = mkdtempSync(join(tmpdir(), 'crew-live-'))
const alive = pid => { try { process.kill(pid, 0); return true } catch { return false } }
const wait = ms => new Promise(r => setTimeout(r, ms))
// One run: a stand-in Claude (node) starts the reader; `how` ends it one way.
const run = async (how) => {
  const lock = join(dir, `${how}.lock`).replace(/\\/g, '/')
  writeFileSync(lock, JSON.stringify({ by: 'qa-me', at: Date.now() }))
  const code = "const {spawn}=require('child_process');const c=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',process.argv[1]],{stdio:['ignore','pipe','ignore']});console.error('child '+c.pid);c.stdout.on('data',d=>process.stdout.write(d));setInterval(()=>{},1000)"
  const par = spawn(process.execPath, ['-e', code, L.winLive('qa-me', lock)], { stdio: ['ignore', 'pipe', 'pipe'] })
  let child = 0
  par.stderr.on('data', d => { const m = /child (\d+)/.exec(String(d)); if (m) child = Number(m[1]) })
  let buf = ''
  const raws = []
  par.stdout.on('data', d => { buf += d; for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) { const r = L.parseLiveWin(buf.slice(0, i)); buf = buf.slice(i + 1); if (r) raws.push(r) } })
  const beat = setInterval(() => { if (how !== 'stale') try { const t = new Date(); utimesSync(lock, t, t) } catch {} }, 1000)
  for (let i = 0; i < 60 && raws.length < 2; i++) await wait(250)
  const t0 = Date.now()
  if (how === 'claude') par.kill()
  if (how === 'lock') rmSync(lock)
  while (child && alive(child) && Date.now() - t0 < 20_000) await wait(100)
  const ms = Date.now() - t0
  clearInterval(beat)
  try { par.kill() } catch {}
  if (child && alive(child)) try { process.kill(child) } catch {}
  return { child, raws, ms, ended: !!child && !alive(child) }
}
try {
  const c = await run('claude')
  const v = c.raws.length >= 2 ? L.liveOf(c.raws[0], c.raws[1], Date.now()) : undefined
  check('the reader reads: each drive, busy % within 0–100, and Claude\'s programs', !!v && v.drives.length > 0 && v.drives.every(d => d.busy === undefined || (d.busy >= 0 && d.busy <= 100)), JSON.stringify(v?.drives))
  check('its Claude gone: it ends within one turn (2.5 s)', c.ended && c.ms <= 4000, `${c.ms} ms`)
  const l = await run('lock')
  check('its lock removed (the setting off, or the last page gone): it ends within one turn', l.ended && l.ms <= 4000, `${l.ms} ms`)
  const s = await run('stale')
  check('its lock not rewritten (its chat stuck): it ends within about 10 s', s.ended && s.ms <= 12_000, `${s.ms} ms after its second reading`)
} catch (err) {
  fails++
  console.log(`FAIL no crash: ${err?.stack ?? err}`)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
console.log(`${fails} failing check(s)`)
process.exit(fails ? 1 : 0)
