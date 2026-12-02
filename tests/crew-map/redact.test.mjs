// Secrets masked in what leaves Claude Crew's folder (Copy, Download, Save, the summary's input, the task
// summary's Copy, the /crew-review brief): each kind of secret, and ordinary code left alone.
// (The pretend secrets are put together here, so the file holds nothing a secret scanner takes for a real one.)
import { redact, hiddenNote, markSecrets, maskedText, OPEN, CLOSE } from '../.build/redact.mjs'

let fails = 0
const check = (label, cond, extra = '') => {
  if (!cond) fails++
  console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`)
}
const j = (...p) => p.join('')
const body = (n, s = 'a1B2c3D4e5') => s.repeat(Math.ceil(n / s.length)).slice(0, n)

// Each kind: masked, counted, and the words around it kept.
const secrets = [
  ['an Anthropic key', j('sk-', 'ant-', 'api03-', body(40)), 'sk-ant-[hidden]'],
  ['an OpenAI key', j('sk-', 'proj-', body(40)), 'sk-[hidden]'],
  ['a Stripe key', j('sk', '_live_', body(24)), 'sk_live_[hidden]'],
  ['a GitHub token', j('gh', 'p_', body(36)), 'ghp_[hidden]'],
  ['a GitHub fine-grained token', j('github', '_pat_', body(60)), 'github_pat_[hidden]'],
  ['a GitLab token', j('gl', 'pat-', body(20)), 'glpat-[hidden]'],
  ['a Slack token', j('xo', 'xb-', '1234567890-', body(24)), 'xoxb-[hidden]'],
  ['an AWS access key', j('AK', 'IA', 'Z7Q2W3E4R5T6Y7U8'), 'AKIA[hidden]'],
  ['a Google API key', j('AI', 'za', body(35)), 'AIza[hidden]'],
  ['an npm token', j('np', 'm_', body(36)), 'npm_[hidden]'],
  ['a Hugging Face token', j('h', 'f_', body(34)), 'hf_[hidden]'],
  ['a JWT', j('ey', 'J', body(20), '.', 'ey', 'J', body(24), '.', body(30)), '[hidden]'],
]
for (const [what, secret, shown] of secrets) {
  const r = redact(`curl -s https://api.example.test -d '${secret}' && echo done`)
  check(`${what} is hidden`, !r.text.includes(secret) && r.text.includes(shown) && r.text.includes('echo done') && r.hidden === 1, `${r.hidden} · ${r.text}`)
}

const cases = [
  ['a Bearer token', j('Authorization: Bearer ', body(32)), 'Authorization: Bearer [hidden]'],
  ['a lowercase bearer token', j('authorization: bearer ', body(32)), 'authorization: bearer [hidden]'],
  ['a Basic credential', j('Authorization: Basic ', 'dXNlcjpodW50ZXIy', 'Zm9vYmFy='), 'Authorization: Basic [hidden]'],
  ['a password in a URL', j('git clone https://user:', 'hunter2x', '@git.example.test/repo.git'), 'git clone https://user:[hidden]@git.example.test/repo.git'],
  ['a password in a database URL', j('DATABASE_URL=postgres://app:', 'S3cr3tPw', '@db:5432/app'), 'postgres://app:[hidden]@db:5432/app'],
  ['an .env line', j('OPENAI_API_KEY=', body(30)), 'OPENAI_API_KEY=[hidden]'],
  ['an export line', j('export GITHUB_TOKEN=', 'abc123def456'), 'export GITHUB_TOKEN=[hidden]'],
  ['a PowerShell env line', j("$env:ANTHROPIC_API_KEY = '", body(24), "'"), "$env:ANTHROPIC_API_KEY = '[hidden]'"],
  ['a short password', j('DB_PASSWORD=', 'hunter2'), 'DB_PASSWORD=[hidden]'],
  ['a password of letters only', j('SMTP_PASSWORD=', 'correcthorse'), 'SMTP_PASSWORD=[hidden]'],
  ['a quoted JSON key', j('{"apiKey": "', body(28), '"}'), '{"apiKey": "[hidden]"}'],
  ['a quoted password', j("password: '", 'pa55word', "'"), "password: '[hidden]'"],
  ['a YAML secret', j('client_secret: ', body(26)), 'client_secret: [hidden]'],
  ['a flag', j('mytool --token=', body(20)), 'mytool --token=[hidden]'],
  ['an AWS secret line', j('AWS_SECRET_ACCESS_KEY=', body(40, 'wJalrXUtnFEMI/K7MDENG/bPxRfiCY')), 'AWS_SECRET_ACCESS_KEY=[hidden]'],
]
for (const [what, input, shown] of cases) {
  const r = redact(input)
  check(`${what} is hidden`, r.text.includes(shown) && r.hidden >= 1, `${r.hidden} · ${r.text}`)
}

// A private key: the whole block, and one cut short (the rest of the text kept).
const block = j('-----BEGIN ', 'RSA PRIVATE KEY-----\n', body(64), '\n', body(64), '\n-----END RSA PRIVATE KEY-----')
const rk = redact(`before\n${block}\nafter`)
check('a private key block is hidden', rk.text === 'before\n-----BEGIN RSA PRIVATE KEY----- [hidden] -----END RSA PRIVATE KEY-----\nafter' && rk.hidden === 1, rk.text)
const cut = redact(j('cat id: -----BEGIN ', 'OPENSSH PRIVATE KEY----- ', body(70), ' (then the next line of the log)'))
check('a private key cut short is hidden, and the words after it kept', !cut.text.includes(body(70)) && cut.text.includes('(then the next line of the log)') && cut.hidden === 1, cut.text)

// Several in one text: each counted; the note says how many.
const many = redact(j('GITHUB_TOKEN=', body(20), ' then ', 'gh', 'p_', body(36), ' and https://u:', 'pw123456', '@h.test'))
check('several secrets are each counted', many.hidden === 3, `${many.hidden} · ${many.text}`)
check('the note says how many', hiddenNote(2) === '2 secrets hidden' && hiddenNote(1) === '1 secret hidden' && hiddenNote(0) === '')
check('masking twice changes nothing more', redact(many.text).text === many.text && redact(many.text).hidden === 0, redact(many.text).text)

// Ordinary code and prose: nothing hidden.
const ordinary = [
  "const key = trunc(a, 20)",
  "{ key: 'main', t: 'Claude', role: 'dim' }",
  "const cacheKey = 'crew.asked.main'",
  "localStorage.setItem(`crew.asked.${key}`, 'open')",
  "export const TOKEN_LIMIT = 200000",
  "const MAX_TOKENS = 1500",
  "maxTokens: 1500, timeoutMs: 120_000",
  "const apiKey = process.env.ANTHROPIC_API_KEY",
  "const token = this.token ?? config.token",
  "API_KEY=$API_KEY npm test",
  "API_KEY=${{ secrets.API_KEY }}",
  "OPENAI_API_KEY=your-api-key-here",
  "password: string; token?: string",
  "if (password === undefined) throw new Error('no password')",
  "const secret = await readSecret(name)",
  "headers: { Authorization: `Bearer ${token}` }",
  "Bearer tokens go in the Authorization header",
  "the basic idea is to keep the cache warm",
  "git clone git@github.com:acme/adapter-demo.git",
  "https://github.com/acme/adapter-demo/pull/42",
  "http://127.0.0.1:5173/x/ and http://localhost:3000/api",
  "npm install sk-learn-tutorial task-runner ask-question-later-please",
  "pip install scikit-learn; import sklearn",
  "Step 3 of 5 · Make the adapter read fixtures",
  "src/adapters/fixture.js reads tests/fixtures/<name>.json",
  "sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=",
  "commit 030796f4b2c1e9a8d7f6e5d4c3b2a1908f7e6d5c",
  "uuid 3f1b2c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
  "-----BEGIN PUBLIC KEY----- MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA -----END PUBLIC KEY-----",
  "const sortKey = (a, b) => a.at - b.at",
  "primaryKey: 'id', foreignKey: 'user_id'",
  "nextPageToken: 'CAEQAA'",
  "for (const token of tokens) count += token.length",
  "password = input('Password: ')",
  "KEY=1 node run.mjs",
  "set PASSWORD=",
]
for (const line of ordinary) {
  const r = redact(line)
  check(`left alone: ${line.slice(0, 60)}`, r.text === line && r.hidden === 0, r.text)
}

// On the website: each secret kept between two marks (the page draws it masked), nothing else changed.
const gh = j('gh', 'p_', body(36))
const ant = j('sk-', 'ant-', 'api03-', body(40))
const m1 = markSecrets(`export GITHUB_TOKEN=${gh} && curl -H "Authorization: Bearer ${ant}" https://x.test`)
check('marked for the page: each value between the marks, the words around it as they were', m1 === `export GITHUB_TOKEN=${OPEN}${gh}${CLOSE} && curl -H "Authorization: Bearer ${OPEN}${ant}${CLOSE}" https://x.test`, JSON.stringify(m1))
check('...the marks taken out, the text is the same', m1.split(OPEN).join('').split(CLOSE).join('') === `export GITHUB_TOKEN=${gh} && curl -H "Authorization: Bearer ${ant}" https://x.test`)
const m2 = markSecrets(`API_KEY=${ant}`)
check('...a prefixed token given to a KEY name: marked once, not twice', m2 === `API_KEY=${OPEN}${ant}${CLOSE}` && m2.split(OPEN).length === 2, JSON.stringify(m2))
const m3 = markSecrets(`token: ${gh}`)
check('...a known prefix stays visible outside the marks only where the export keeps it', m3.includes(`${OPEN}`) && !m3.includes(`${OPEN}${OPEN}`), JSON.stringify(m3))
const mt = maskedText(`export GITHUB_TOKEN=${gh} && npm run deploy`)
check('what search matches: the text as shown, the secret as dots, never its value', mt === 'export GITHUB_TOKEN=•••••• && npm run deploy' && !mt.toLowerCase().includes(gh.slice(4, 12).toLowerCase()), mt)
check('...ordinary text unchanged', markSecrets('const sortKey = (a, b) => a.at - b.at') === 'const sortKey = (a, b) => a.at - b.at')

console.log(`${fails} failing check(s)`)
process.exit(fails ? 1 : 0)
