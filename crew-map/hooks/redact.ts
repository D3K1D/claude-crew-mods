// Masks likely secrets in text that leaves Claude Crew's own folder: Copy, Download and Save of the log,
// the summary's input (sent to Haiku), the task summary's Copy, and the /crew-review brief. The journal on
// disk keeps what happened as it was (it stays in ~/.claude/crew-map and is pruned).
//
// What counts: tokens with a known prefix (sk-, ghp_, xoxb-, AKIA, AIza, npm_, glpat-, JWTs…), Bearer and
// Basic credentials, private key blocks, a password in a URL, and a value given to a name that says it is a
// secret (API_KEY=…, "password": "…", token: …). The value has to look like one: placeholders, variables and
// ordinary code (key: 'main', TOKEN_LIMIT = 200000, apiKey = process.env.KEY) are left alone.
//
// On the website the same secrets are masked on screen too: markSecrets keeps each one, between two marks
// the page draws as a masked value (a click shows it for a few seconds).

const HIDDEN = '[hidden]'

/** Mixed letters and digits: what a generated key or token looks like, and a word or a name doesn't. */
const mixed = (s: string) => /\d/.test(s) && /[A-Za-z]/.test(s)

/** Not a real value: a variable, a template, an example or an already-masked one. */
const placeholder = (v: string) =>
  /^(?:[x*•.#_-]+|<[^>]*>|\[[^\]]*\]|\$.*|%.*|\{\{.*|null|none|nil|undefined|true|false|string|required|optional|secret|password|token|redacted|hidden)$/i.test(v) ||
  /your[_-]?|example|placeholder|changeme|redacted|dummy|process\.env|os\.environ|getenv|\$\{|\{\{/i.test(v) ||
  // A reference in code: this.token, config.apiKey, getKey(…
  /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+$/.test(v) ||
  /[()]/.test(v)

/** What a secret's value becomes: "[hidden]" in what leaves Crew, the value between marks for the page. */
type Hide = (v: string) => string
type Rule = { re: RegExp; fix: (hide: Hide, m: string, ...g: string[]) => string | undefined }

// Tokens whose prefix says what they are. (The body must mix letters and digits, so "sk-learn-tutorial" stays.)
const PREFIXED: [RegExp, number][] = [
  [/sk-ant-[A-Za-z0-9_-]{20,}/g, 7],
  [/sk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}/g, 3],
  [/[sr]k_(?:live|test)_[A-Za-z0-9]{16,}/g, 8],
  [/gh[pousr]_[A-Za-z0-9]{30,}/g, 4],
  [/github_pat_[A-Za-z0-9_]{40,}/g, 11],
  [/glpat-[A-Za-z0-9_-]{20,}/g, 6],
  [/xox[abposre]-[A-Za-z0-9-]{10,}/g, 5],
  [/xapp-[A-Za-z0-9-]{10,}/g, 5],
  [/(?:AKIA|ASIA)[0-9A-Z]{16}/g, 4],
  [/AIza[0-9A-Za-z_-]{35}/g, 4],
  [/npm_[A-Za-z0-9]{36}/g, 4],
  [/hf_[A-Za-z0-9]{30,}/g, 3],
  [/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, 0],
]
const EDGE_L = '(?<![A-Za-z0-9_-])'
const EDGE_R = '(?![A-Za-z0-9_-])'

const NAME_UPPER = '[A-Z][A-Z0-9_]*?(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|PWD|CREDENTIALS?)(?:_ID)?'
const NAME_LOWER =
  '[a-z][A-Za-z0-9]*?(?:Token|Secret|Password|Passwd)|(?:[a-z][a-z0-9]*_)*(?:api_?key|access_?key|secret_?key|private_?key|client_?secret|auth_?token|access_?token|refresh_?token|token|secret|password|passwd|pwd)|(?:api|access|secret|private|signing|encryption|master)Key'
const NAME = `(?<![A-Za-z0-9_$.])(?:${NAME_UPPER}|${NAME_LOWER})(?![A-Za-z0-9_])`

const RULES: Rule[] = [
  // A private key: the whole block, or what is left of one cut short.
  {
    re: /-----BEGIN ((?:[A-Z0-9]+ )*)PRIVATE KEY( BLOCK)?-----(?:[\s\S]{0,20000}?-----END \1PRIVATE KEY\2-----|[A-Za-z0-9+/=\s\\]*)/g,
    fix: (hide, m, kind = '', block = '') => {
      const head = `-----BEGIN ${kind}PRIVATE KEY${block}-----`
      const tail = `-----END ${kind}PRIVATE KEY${block}-----`
      const body = m.slice(head.length, m.endsWith(tail) ? m.length - tail.length : m.length).trim()
      return `${head} ${hide(body)} ${tail}`
    },
  },
  // A password in a URL: scheme://user:password@host.
  {
    re: /\b([a-z][a-z0-9+.-]*:\/\/[^\s:/@'"`]+):([^\s@/'"`]+)@/gi,
    fix: (hide, m, head, pw) => (placeholder(pw) ? undefined : `${head}:${hide(pw)}@`),
  },
  // Authorization: Bearer … / Basic …
  {
    re: /\b([Bb]earer|Basic)(\s+)([A-Za-z0-9._~+/=-]{12,})/g,
    fix: (hide, m, kind, sp, v) => (placeholder(v) || !(/\d/.test(v) || /[+/=]/.test(v)) ? undefined : `${kind}${sp}${hide(v)}`),
  },
  // NAME = "value" / NAME: 'value' (quoted: a literal).
  {
    re: new RegExp(`(${NAME})(["']?\\s*[:=]\\s*)(["'\`])([^"'\`\\s]+)\\3`, 'g'),
    fix: (hide, m, name, sep, q, v) => {
      const pw = /pass|pwd/i.test(name)
      if (placeholder(v) || v.length < (pw ? 4 : 8) || (!pw && !mixed(v) && v.length < 20)) return undefined
      return `${name}${sep}${q}${hide(v)}${q}`
    },
  },
  // NAME=value with nothing around "=" (a shell or .env line): the value as written.
  {
    re: new RegExp(`(${NAME})=([^\\s"'\`;,&|)]+)`, 'g'),
    fix: (hide, m, name, v) => {
      const pw = /pass|pwd/i.test(name)
      if (placeholder(v) || v.length < (pw ? 4 : 8) || /^\d+$/.test(v)) return undefined
      return `${name}=${hide(v)}`
    },
  },
  // NAME: value / NAME = value unquoted (YAML, a config print): only when it looks generated.
  {
    re: new RegExp(`(${NAME})(\\s*:\\s*|\\s+=\\s+)([^\\s"'\`;,)]+)`, 'g'),
    fix: (hide, m, name, sep, v) => (placeholder(v) || v.length < 8 || !mixed(v) ? undefined : `${name}${sep}${hide(v)}`),
  },
  ...PREFIXED.map(
    ([re, keep]): Rule => ({
      re: new RegExp(`${EDGE_L}${re.source}${EDGE_R}`, 'g'),
      fix: (hide, m) => (keep && !mixed(m.slice(keep)) ? undefined : `${m.slice(0, keep)}${hide(m.slice(keep))}`),
    }),
  ),
]

const apply = (text: string, hide: Hide) => {
  let hidden = 0
  let out = String(text ?? '')
  for (const { re, fix } of RULES)
    out = out.replace(re, (m: string, ...g: unknown[]) => {
      // (Not again inside one already found: a token given to API_KEY= is one secret.)
      const at = g.find(x => typeof x === 'number') as number
      const src = g[g.length - 1] as string
      if (m.includes(OPEN) || m.includes(CLOSE) || (at > 0 && src.lastIndexOf(OPEN, at - 1) > src.lastIndexOf(CLOSE, at - 1))) return m
      const r = fix(hide, m, ...(g.filter(x => typeof x === 'string' || x === undefined) as string[]).slice(0, -1))
      if (r === undefined || r === m) return m
      hidden++
      return r
    })
  return { text: out, hidden }
}

/** The text with likely secrets masked as "[hidden]", and how many were. */
export const redact = (text: string) => apply(text, () => HIDDEN)

/** The marks around a secret for the website (private-use characters, never in what people type). */
export const OPEN = '\uE002'
export const CLOSE = '\uE003'
const marked = new Map<string, string>()
/** The text with each likely secret kept between OPEN and CLOSE, for the page to draw masked. (Remembered: the view repeats.) */
export const markSecrets = (text: string): string => {
  if (text.length < 8) return text
  const was = marked.get(text)
  if (was !== undefined) return was
  const out = apply(text, v => `${OPEN}${v}${CLOSE}`).text
  if (marked.size > 5000) marked.clear()
  marked.set(text, out)
  return out
}

/** The text as the page shows it, each likely secret as dots: what search matches, so a secret's value never does. */
export const maskedText = (text: string): string => markSecrets(text).replace(/[^]*/g, '••••••')

/** "2 secrets hidden", or nothing. */
export const hiddenNote = (n: number) => (n ? `${n} secret${n === 1 ? '' : 's'} hidden` : '')
