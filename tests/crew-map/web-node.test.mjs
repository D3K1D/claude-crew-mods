// Node for the website, and /crew in each app. The website needs Node 18+: Crew looks for it beyond the
// PATH (install places, version managers), and when there is none, or only an old one, /crew and the pane
// say so with the one step that fixes it. Only the desktop app has a browser pane for Claude to open:
// in a terminal /crew opens Crew's own pane and asks Claude nothing.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

globalThis.h = (type, props, ...children) => {
  const kids = children.flat(Infinity).filter(c => c != null && c !== false)
  return typeof type === 'function' ? type({ ...(props || {}), children: kids }) : { type, props: { ...(props || {}), children: kids } }
}
globalThis.__store = new Map()
const el = name => props => ({ type: name, props })
const elements = { Box: el('Box'), Text: el('Text'), Button: el('Button'), Client: el('Client'), Svg: el('Svg'), Link: el('Link'), Input: el('Input') }
const { register } = await import('../.build/crew-map.mjs')
const here = fileURLToPath(new URL('.', import.meta.url))
const hooks = {}
const children = []
// (The chat had a website before: session start looks for Node for it while the clean-up does too.)
const kept = new Map([['intro', 'off'], ['webAddress', { 'chat-n': { port: 1, token: 'abc', key: 'k', at: 1 } }]])
const opened = []
const prompts = []
const tried = []
// Which Node this pretend computer has: path → version printed by `node -v` (none: it can't start).
let nodes = {}
let surfaces = ['desktop']
const ENV = { OS: 'Windows_NT', USERPROFILE: 'C:/Users/pat', ProgramFiles: 'C:\\Program Files', LOCALAPPDATA: 'C:/Users/pat/AppData/Local', APPDATA: 'C:/Users/pat/AppData/Roaming' }
const DIRS = { 'C:/Users/pat/AppData/Roaming/nvm': ['v16.20.2', 'v20.11.1', 'settings.txt', 'v18.19.0'] }
const $ = {
  command: { register: async () => {} },
  ui: { open: async o => void opened.push(o), resolve: () => elements, toast: async () => {}, invalidate: () => {} },
  clock: { every: () => ({ cancel() {} }), after: (ms, fn) => (setTimeout(fn, Math.min(ms, 50)), { cancel() {} }) },
  fs: { read: async () => '', exists: async () => false, write: async () => {}, list: async p => (DIRS[p] ?? []).map(name => ({ name, kind: 'dir', mtimeMs: 1 })) },
  model: { complete: async () => ({ isAnswered: true, text: '' }) },
  store: { get: async k => kept.get(k), set: async (k, v) => void kept.set(k, v) },
  session: { surfaces: async () => surfaces, cwd: async () => 'C:/proj', id: async () => 'chat-n' },
  env: { get: async n => ENV[n] },
  state: { get: async () => ({ value: [], version: 0 }) },
  plugin: { root: join(here, '..', '..', 'crew-map') },
  process: {
    run: async argv => {
      if (argv[1] !== '-v') throw new Error('no process here')
      tried.push(argv[0])
      // (Each try takes a moment, so two looks at once would overlap.)
      await new Promise(r => setTimeout(r, 15))
      if (!(argv[0] in nodes)) throw new Error(`spawn ${argv[0]} ENOENT`)
      return { exitCode: 0, stdout: `${nodes[argv[0]]}\n`, stderr: '' }
    },
    // (Any Node found runs as this test's own.)
    spawn: ({ argv }) => {
      const ch = spawn(process.execPath, argv.slice(1))
      children.push(ch)
      return (async function* () {
        for await (const d of ch.stdout) yield { stream: 'stdout', text: d.toString() }
      })()
    },
  },
  http: { fetch: (url, o) => fetch(url, o) },
  prompt: { submit: async p => void prompts.push(p) },
}
register((ev, m, fn) => {
  hooks[fn && m?.command && m.command !== 'crew' ? `${ev}:${m.command}` : ev] = fn ?? m
  return { catch() {} }
}, {})
let fails = 0
const check = (label, cond, extra = '') => {
  if (!cond) fails++
  console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`)
}
const wait = ms => new Promise(r => setTimeout(r, ms))
const find = (x, pred, out = []) => {
  if (!x || typeof x !== 'object') return out
  if (pred(x)) out.push(x)
  for (const c of x.props?.children ?? []) find(c, pred, out)
  return out
}
const render = (surface = 'desktop') => hooks['ui.render']($, { surface, props: { bodyColumns: 100 }, viewport: { columns: 100 } })
const texts = t => find(t, x => x.type === 'Text').map(x => x.props.children.join('')).join(' | ')
const crew = () => hooks['command.run']($, { command: 'crew', args: '' }, async () => ({}))

try {
  await hooks['session.start']($, {}, async () => ({}))
  await wait(1500)
  check('session start: the website and the clean-up both want Node, each place is tried once', tried.length > 5 && new Set(tried).size === tried.length, tried.join(', '))
  tried.length = 0

  // No Node anywhere.
  let r = await crew()
  check('no Node: /crew says the website needs Node 18+ and none was found, and the one step', /needs Node\.js 18 or newer, and none was found\. Install it from nodejs\.org, then type \/crew again\./.test(r.text), r.text)
  check('...that the pane shows the crew meanwhile, and opens it', /Claude Crew pane shows your crew as text/.test(r.text) && opened.length === 1)
  check('...it looked beyond the PATH: Program Files, Volta, scoop, nvm', ['node', 'C:/Program Files/nodejs/node.exe', 'C:/Users/pat/AppData/Local/Volta/bin/node.exe', 'C:/Users/pat/scoop/apps/nodejs/current/node.exe', 'C:/Users/pat/AppData/Roaming/nvm/v20.11.1/node.exe'].every(p => tried.includes(p)), tried.join(', '))
  check("...nvm's versions newest first, and no folder that isn't one", tried.indexOf('C:/Users/pat/AppData/Roaming/nvm/v20.11.1/node.exe') < tried.indexOf('C:/Users/pat/AppData/Roaming/nvm/v18.19.0/node.exe') && !tried.some(p => p.includes('settings.txt')))
  check('...and started no website', !children.length)
  let pane = await render()
  check("the desktop pane says why and draws the crew as text", /⚠ Claude Crew's website needs Node\.js 18 or newer, and none was found\./.test(texts(pane)) && /then type \/crew again/.test(texts(pane)), texts(pane).slice(0, 300))
  check('...nodejs.org a link', find(pane, x => x.type === 'Link' && x.props.href === 'https://nodejs.org').length === 1)
  check('...and asks Claude nothing', !prompts.length)

  // Only an old Node, on the PATH.
  nodes = { node: 'v16.20.2' }
  tried.length = 0
  r = await crew()
  check('an old Node: /crew names its version', /needs Node\.js 18 or newer, and this computer has 16\.20\.2\./.test(r.text), r.text)
  check('...and the pane too', /this computer has 16\.20\.2/.test(texts(await render())))

  // Node 20 installed, but only in nvm's folder (not on the app's PATH): found by its full path, the website starts.
  nodes = { node: 'v16.20.2', 'C:/Users/pat/AppData/Roaming/nvm/v20.11.1/node.exe': 'v20.11.1' }
  r = await crew()
  let url = ''
  for (let i = 0; i < 100 && !url; i++) {
    await wait(50)
    url = find(await render(), x => x.type === 'Link' && x.props.href.startsWith('http://127.0.0.1'))[0]?.props.href ?? ''
  }
  check('Node 20 in nvm only: the website starts with it', !!url && children.length === 1, url)
  pane = await render()
  check('...and the warning is gone', !/⚠/.test(texts(pane)), texts(pane).slice(0, 200))

  // The desktop app: Claude is asked to open it in the browser pane.
  r = await crew()
  await wait(500)
  check('desktop: /crew shows the address and asks Claude to open the browser pane', r.text.includes(url) && prompts.some(p => p.text.includes('preview_start')), r.text)

  // A terminal: no browser pane. Crew's own pane opens, the address is given, Claude is asked nothing.
  surfaces = ['terminal']
  prompts.length = 0
  opened.length = 0
  r = await crew()
  await wait(500)
  check("terminal: /crew opens Crew's own pane", opened.length === 1 && opened[0].id, JSON.stringify(opened))
  check('...says where the website is', r.text === `Claude Crew pane opened. Website: ${url}`, r.text)
  check('...and asks Claude for no browser pane', !prompts.length, JSON.stringify(prompts))
  // (VS Code, a phone: no browser pane either.)
  surfaces = ['vscode']
  r = await crew()
  await wait(300)
  check('VS Code: the same', !prompts.length && opened.length === 2)

  // The website crashes before it says where: "couldn't start", try /crew again.
  surfaces = ['desktop']
  for (const ch of children.splice(0)) ch.kill()
  await wait(600)
  const realSpawn = $.process.spawn
  $.process.spawn = () => (async function* () {})()
  opened.length = 0
  r = await crew()
  await wait(300)
  check("a crash: /crew says the website couldn't start, and to type /crew again", /couldn't start\. Type \/crew to try again\./.test(r.text), r.text)
  check('...the pane opened once', opened.length === 1, String(opened.length))
  check('...and the pane too', /⚠ Claude Crew's website couldn't start\./.test(texts(await render())) && /Type \/crew to try again/.test(texts(await render())))
  $.process.spawn = realSpawn
} catch (err) {
  check(`no crash: ${String(err?.stack ?? err).slice(0, 300)}`, false)
}
for (const ch of children) ch.kill()
console.log(`${fails} failing check(s)`)
process.exit(fails ? 1 : 0)
