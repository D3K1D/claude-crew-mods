// Git and GitHub, for the Git panel: what the project's repository says (branch, worktree, ahead and behind,
// what is staged, changed, untracked or in conflict, stashes, the last commits, the latest tag and commits
// since, origin, the project's own version), and what GitHub says through the gh CLI when it is installed,
// signed in and allowed (the branch's pull request and its review, the latest CI run, the latest release,
// the fork's parent).
//
// Cheap: git runs only after something may have changed it (a turn, a tool call that ran git or edited
// files, a press), at most every 30 seconds; gh at most every 5 minutes, right after a commit or push, and on a press. Each command is time-boxed and
// runs in the background, so nothing waits on it. What one chat reads is kept per project in
// ~/.claude/crew-map/git/, so the project's other chats (nested ones too) take it rather than run it again.
import type { EngineInterface } from 'claude-code'
import { background, baseName, hash, norm, projectRoot, sessionDir } from './track'
import { homeDir, later$, readJson } from './web'

export type GitCommit = { sha: string; at: number; author: string; subject: string }
export type GitState = {
  /** When it was read (ms). */
  at: number
  /** 'missing': no git on this computer; 'none': the folder is not in a repository. */
  git: 'ok' | 'missing' | 'none'
  branch?: string
  /** No branch: a commit checked out. */
  detached?: boolean
  /** This chat works in a worktree: its folder's name, and the main checkout's folder. */
  worktree?: string
  mainCheckout?: string
  /** A merge under way: the branch being merged. */
  merging?: string
  /** The worktree's top folder (the files' paths are from it). */
  top?: string
  /** The files in each state (the first 50 of each). */
  files?: { staged: string[]; modified: string[]; untracked: string[]; conflicts: string[] }
  upstream?: string
  ahead?: number
  behind?: number
  staged?: number
  changed?: number
  untracked?: number
  conflicts?: number
  stashes?: number
  /** The last commits, newest first. */
  commits?: GitCommit[]
  tag?: string
  /** Commits since that tag. */
  sinceTag?: number
  /** origin's address (any user or token taken out), and its owner/name on GitHub. */
  origin?: string
  repo?: string
  /** The project's own version, and the file that says it. */
  version?: { file: string; value: string }
}
export type HubState = {
  at: number
  /** 'missing': no gh; 'signed-out'; 'off': switched off in Settings; 'no-remote': no GitHub origin; 'error': gh failed. */
  gh: 'ok' | 'missing' | 'signed-out' | 'off' | 'no-remote' | 'error'
  pr?: { number: number; title: string; state: string; draft: boolean; review: string; url: string }
  ci?: { name: string; status: string; conclusion: string; url: string; at: number }
  release?: { tag: string; at: number; url: string }
  /** A fork: its parent's owner/name. */
  parent?: string
  /** gh failed (offline, say): what it knew, as of `at`. */
  stale?: boolean
}

/** What the panel shows, as last read; a stamp that changes when either does. */
export let gitState: GitState | undefined
export let hubState: HubState | undefined
export let gitVer = 0
/** Refresh now: when it was pressed (until a read started after it ends), and when git was last read. */
let pressedAt = 0
let readDone = 0
let readFailed = false
/** When Refresh now was last pressed: "reading…" shows at least this long, so a press that fails at once is seen. */
let lastPress = 0
const READING_MIN_MS = 1500
/** For the Git tab after Refresh now: reading (at most 30 s after the press), when git was last read, and whether the last read failed. */
export const refreshState = (now = Date.now()) => ({ reading: (!!pressedAt && now - pressedAt < 30_000) || now - lastPress < READING_MIN_MS, at: readDone, failed: readFailed })

const GIT_GAP_MS = 30_000
const HUB_GAP_MS = 5 * 60_000
const CMD_MS = 4000
const NET_MS = 12_000

type Run = { exitCode: number; stdout: string; stderr: string }
let runner: ((argv: string[], ms: number) => Promise<Run>) | undefined
let fileText: ((path: string) => Promise<string>) | undefined
let fileWrite: ((path: string, text: string) => Promise<unknown>) | undefined
/** Whether gh may go out to GitHub: as the person set it in Settings, else on when gh is signed in. */
let hubChoice: boolean | undefined
let signedIn: boolean | undefined
/** Git may have changed since it was read (and when that was noticed); a press asks for both now. */
let gitDirty = true
let dirtyAt = 0
let gitAt = 0
let hubAt = 0
let hubAsked = false
let reading = false

/** At session start: the engine's commands, files and store. */
export function bindGit($: EngineInterface, choice: unknown) {
  runner = (argv, ms) => later$(() => $.process.run(argv, { timeoutMs: ms })).then(
    r => ({ exitCode: r?.exitCode ?? -1, stdout: String(r?.stdout ?? ''), stderr: String(r?.stderr ?? '') }),
    err => ({ exitCode: -1, stdout: '', stderr: String(err) }),
  )
  fileText = p => later$(() => $.fs.read(p)).then(t => String(t ?? ''))
  fileWrite = (p, t) => later$(() => $.fs.write(p, t))
  hubChoice = typeof choice === 'boolean' ? choice : undefined
  gitState = undefined
  hubState = undefined
  gitDirty = true
  dirtyAt = Date.now()
  gitAt = hubAt = 0
}
/** Settings' GitHub switch. */
export const setHub = (on: boolean) => {
  hubChoice = on
  hubAt = 0
  hubAsked = true
}
export const hubOn = () => hubChoice ?? signedIn === true
/** A tool call that may have changed the repository: git or gh run, a file written. */
export const gitTouched = (tool: string, input: Record<string, unknown>) => {
  const cmd = typeof input.command === 'string' ? input.command : ''
  if (/^(Edit|MultiEdit|Write|NotebookEdit)$/.test(tool) || ((tool === 'Bash' || tool === 'PowerShell') && /(^|[\s;&|(])(git|gh)\s/.test(cmd))) {
    gitDirty = true
    dirtyAt = Date.now()
  }
  // A commit, a push, a pull request or release made: what GitHub says next.
  if (/(^|[\s;&|(])(git\s+(commit|push|merge|tag)|gh\s+(pr|release|run))\b/.test(cmd)) hubAsked = true
}
/** A turn ended: git may have changed (read when due). */
export const gitTurn = () => {
  gitDirty = true
  dirtyAt = Date.now()
}
/** A press on the panel: read both again now. */
export const gitRefresh = () => {
  pressedAt = lastPress = Date.now()
  gitDirty = true
  dirtyAt = Date.now()
  gitAt = 0
  hubAsked = true
}

// ── Reading git ──
/** `git status --porcelain=v2 --branch`: the branch, its upstream, ahead and behind, and what is in each state. */
export const parseStatus = (out: string) => {
  const s = { branch: '', detached: false, upstream: '', ahead: 0, behind: 0, staged: 0, changed: 0, untracked: 0, conflicts: 0, files: { staged: [] as string[], modified: [] as string[], untracked: [] as string[], conflicts: [] as string[] } }
  const add = (list: string[], p: string) => void (p && list.length < 50 && list.push(p))
  for (const line of out.split(/\r?\n/)) {
    if (line.startsWith('# branch.head ')) {
      s.branch = line.slice(14).trim()
      s.detached = s.branch === '(detached)'
    } else if (line.startsWith('# branch.upstream ')) s.upstream = line.slice(18).trim()
    else if (line.startsWith('# branch.ab ')) {
      const m = line.match(/\+(\d+) -(\d+)/)
      if (m) [s.ahead, s.behind] = [Number(m[1]), Number(m[2])]
    } else if (/^[12] /.test(line)) {
      const xy = line.slice(2, 4)
      // (A rename's line ends with its new path, a tab, and the old one.)
      const path = line.split(' ').slice(line[0] === '1' ? 8 : 9).join(' ').split('\t')[0] ?? ''
      if (xy[0] !== '.') s.staged++, add(s.files.staged, path)
      if (xy[1] !== '.') s.changed++, add(s.files.modified, path)
    } else if (line.startsWith('u ')) s.conflicts++, add(s.files.conflicts, line.split(' ').slice(10).join(' '))
    else if (line.startsWith('? ')) s.untracked++, add(s.files.untracked, line.slice(2))
  }
  return s
}
/** origin's address with any user or token taken out, and its owner/name when it is on GitHub. */
export const originOf = (url: string) => {
  const clean = url.trim().replace(/^(https?:\/\/)[^@/]+@/i, '$1')
  const gh = clean.match(/github\.com[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i)
  return { origin: clean, repo: gh ? `${gh[1]}/${gh[2]}` : '' }
}
/** The project's own version: package.json, Cargo.toml, pyproject.toml, or a VERSION file. */
const versionOf = async (root: string): Promise<GitState['version']> => {
  const read = async (f: string) => fileText?.(`${root}/${f}`).catch(() => '') ?? ''
  const pkg = await read('package.json')
  const v1 = pkg ? (() => { try { return String(JSON.parse(pkg).version ?? '') } catch { return '' } })() : ''
  if (v1) return { file: 'package.json', value: v1 }
  const plug = await read('.claude-plugin/plugin.json')
  const v2 = plug ? (() => { try { return String(JSON.parse(plug).version ?? '') } catch { return '' } })() : ''
  if (v2) return { file: '.claude-plugin/plugin.json', value: v2 }
  for (const f of ['Cargo.toml', 'pyproject.toml']) {
    const v = (await read(f)).match(/^\s*version\s*=\s*"([^"]+)"/m)?.[1]
    if (v) return { file: f, value: v }
  }
  const v = (await read('VERSION')).trim().split(/\s/)[0]
  return v && /^v?\d/.test(v) ? { file: 'VERSION', value: v } : undefined
}
const readGit = async (): Promise<GitState> => {
  const dir = sessionDir
  const git = (...args: string[]) => runner?.(['git', '-C', dir, ...args], CMD_MS) ?? Promise.resolve({ exitCode: -1, stdout: '', stderr: 'no engine' })
  const st = await git('status', '--porcelain=v2', '--branch')
  const now = Date.now()
  if (st.exitCode !== 0) return { at: now, git: /not a git repository/i.test(st.stderr) || st.exitCode === 128 ? 'none' : 'missing' }
  const s = parseStatus(st.stdout)
  const [dirs, stash, logOut, tagOut, originOut] = await Promise.all([
    git('rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir', '--show-toplevel'),
    git('stash', 'list'),
    git('log', '-n', '5', '--format=%h%x09%ct%x09%an%x09%s'),
    git('describe', '--tags', '--abbrev=0'),
    git('remote', 'get-url', 'origin'),
  ])
  const [gitDir = '', common = '', top = ''] = dirs.stdout.trim().split(/\r?\n/).map(x => norm(x.trim()))
  const tag = tagOut.exitCode === 0 ? tagOut.stdout.trim() : ''
  // A merge under way: MERGE_HEAD, and the branch MERGE_MSG names.
  const mergeHead = gitDir ? ((await fileText?.(`${gitDir}/MERGE_HEAD`).catch(() => '')) ?? '').trim() : ''
  const merging = mergeHead ? (((await fileText?.(`${gitDir}/MERGE_MSG`).catch(() => '')) ?? '').match(/Merge (?:remote-tracking )?branch '([^']+)'/)?.[1] ?? 'a branch') : ''
  const since = tag ? await git('rev-list', '--count', `${tag}..HEAD`) : undefined
  const o = originOut.exitCode === 0 ? originOf(originOut.stdout) : undefined
  return {
    at: now,
    git: 'ok',
    ...(s.detached ? { detached: true } : { branch: s.branch }),
    ...(dirs.exitCode === 0 && gitDir && common && gitDir !== common ? { worktree: baseName(dir), mainCheckout: common.replace(/\/\.git$/i, '') } : {}),
    ...(merging ? { merging } : {}),
    files: s.files,
    ...(top ? { top } : {}),
    ...(s.upstream ? { upstream: s.upstream, ahead: s.ahead, behind: s.behind } : {}),
    staged: s.staged,
    changed: s.changed,
    untracked: s.untracked,
    conflicts: s.conflicts,
    stashes: stash.exitCode === 0 ? stash.stdout.split(/\r?\n/).filter(Boolean).length : 0,
    commits: logOut.exitCode === 0
      ? logOut.stdout.split(/\r?\n/).filter(Boolean).map(l => l.split('\t')).map(([sha = '', at = '', author = '', ...rest]) => ({ sha, at: Number(at) * 1000, author, subject: rest.join('\t') }))
      : [],
    ...(tag ? { tag, sinceTag: Number(since?.stdout.trim()) || 0 } : {}),
    ...(o ? { origin: o.origin, ...(o.repo ? { repo: o.repo } : {}) } : {}),
    ...(await versionOf(projectRoot || dir).then(v => (v ? { version: v } : {}))),
  }
}

// ── Reading GitHub (gh) ──
const json = (s: string) => {
  try {
    return JSON.parse(s) as Record<string, unknown>
  } catch {
    return undefined
  }
}
const readHub = async (g: GitState): Promise<HubState> => {
  const now = Date.now()
  const gh = (args: string[], ms = NET_MS) => runner?.(['gh', ...args], ms) ?? Promise.resolve({ exitCode: -1, stdout: '', stderr: '' })
  // Installed, and signed in (gh auth token reads the local login only: no network).
  const ver = await gh(['--version'], CMD_MS)
  if (ver.exitCode !== 0) return { at: now, gh: 'missing' }
  signedIn = (await gh(['auth', 'token'], CMD_MS)).exitCode === 0
  if (!signedIn) return { at: now, gh: 'signed-out' }
  if (!hubOn()) return { at: now, gh: 'off' }
  if (!g.repo) return { at: now, gh: 'no-remote' }
  const R = ['-R', g.repo]
  const [pr, run, rel, repo] = await Promise.all([
    g.branch ? gh(['pr', 'view', g.branch, ...R, '--json', 'number,title,state,isDraft,reviewDecision,url']) : undefined,
    gh(['run', 'list', ...R, ...(g.branch ? ['--branch', g.branch] : []), '-L', '1', '--json', 'workflowName,status,conclusion,url,createdAt']),
    gh(['release', 'view', ...R, '--json', 'tagName,publishedAt,url']),
    gh(['repo', 'view', g.repo, '--json', 'isFork,parent']),
  ])
  if (run.exitCode !== 0 && rel.exitCode !== 0 && repo.exitCode !== 0) return hubState?.gh === 'ok' ? { ...hubState, stale: true } : { at: now, gh: 'error' }
  const p = pr?.exitCode === 0 ? json(pr.stdout) : undefined
  const runs = run.exitCode === 0 ? (json(`{"r":${run.stdout.trim() || '[]'}}`)?.r as Record<string, unknown>[] | undefined) : undefined
  const r0 = Array.isArray(runs) ? runs[0] : undefined
  const r = rel.exitCode === 0 ? json(rel.stdout) : undefined
  const f = repo.exitCode === 0 ? json(repo.stdout) : undefined
  const parent = f?.isFork && f.parent && typeof f.parent === 'object' ? (f.parent as { name?: string; owner?: { login?: string } }) : undefined
  const str = (o: Record<string, unknown> | undefined, k: string) => (o && typeof o[k] === 'string' ? (o[k] as string) : '')
  return {
    at: now,
    gh: 'ok',
    ...(p ? { pr: { number: Number(p.number) || 0, title: str(p, 'title'), state: str(p, 'state'), draft: p.isDraft === true, review: str(p, 'reviewDecision'), url: str(p, 'url') } } : {}),
    ...(r0 ? { ci: { name: str(r0, 'workflowName'), status: str(r0, 'status'), conclusion: str(r0, 'conclusion'), url: str(r0, 'url'), at: Date.parse(str(r0, 'createdAt')) || 0 } } : {}),
    ...(r ? { release: { tag: str(r, 'tagName'), at: Date.parse(str(r, 'publishedAt')) || 0, url: str(r, 'url') } } : {}),
    ...(parent?.name && parent.owner?.login ? { parent: `${parent.owner.login}/${parent.name}` } : {}),
  }
}

// ── When to read, and sharing it per project ──
const sharedPath = () => (homeDir && (projectRoot || sessionDir) ? `${homeDir}/.claude/crew-map/git/${(hash((projectRoot || sessionDir).toLowerCase()) >>> 0).toString(36)}.json` : '')
type Shared = { root: string; git?: GitState; hub?: HubState }
/** Every few seconds (the caller's timer): reads what is due, never two at once. */
export const tickGit = () => {
  if (reading || !runner || !sessionDir) return
  const now = Date.now()
  const gitDue = (gitDirty && now - gitAt >= GIT_GAP_MS) || !gitState
  const hubDue = hubAsked || (gitState?.git === 'ok' && now - hubAt >= HUB_GAP_MS)
  if (!gitDue && !hubDue) return
  reading = true
  const startedAt = now
  background(
    'git',
    (async () => {
      const path = sharedPath()
      const shared = path ? ((await readJson(path)) as Shared | undefined) : undefined
      const mine = shared && norm(shared.root).toLowerCase() === (projectRoot || sessionDir).toLowerCase() ? shared : undefined
      let changed = false
      if (gitDue) {
        // Another chat of this project read it after the last change seen here: take that.
        const theirs = mine?.git && mine.git.at >= dirtyAt && now - mine.git.at < GIT_GAP_MS ? mine.git : undefined
        const got = theirs ?? (await readGit().catch(() => undefined))
        gitAt = now
        // A read that failed (it threw, or git went missing between two reads, as when it timed out): what
        // was known stays, as of then, and it is read again when due.
        if (!got || (got.git === 'missing' && gitState?.git === 'ok')) readFailed = true
        else {
          gitState = got
          gitDirty = false
          readFailed = false
          readDone = Date.now()
          changed = true
        }
      }
      // (Due once git is known: the first read does both.)
      if ((hubDue || (gitState?.git === 'ok' && now - hubAt >= HUB_GAP_MS)) && gitState) {
        const theirs = !hubAsked && mine?.hub && now - mine.hub.at < HUB_GAP_MS && mine.hub.gh !== 'off' ? mine.hub : undefined
        hubState = theirs ?? (await readHub(gitState))
        hubAt = now
        hubAsked = false
        changed = true
      }
      if (changed) {
        gitVer++
        if (path) await fileWrite?.(path, JSON.stringify({ root: projectRoot || sessionDir, git: gitState, hub: hubState?.gh === 'off' ? undefined : hubState } satisfies Shared)).catch(() => undefined)
      }
    })().finally(() => {
      reading = false
      if (pressedAt && pressedAt <= startedAt) pressedAt = 0
    }),
  )
}
