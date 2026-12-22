// Models: list prices by family and version (newest first, a newer version takes its family's newest row, an
// unknown model the newest Opus), each model's context window (1M for the newer ones), and the main model's
// measured window kept to the model it was measured for (a /model switch drops it).
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { build } from 'esbuild'

const here = fileURLToPath(new URL('.', import.meta.url))
const out = join(here, '..', '.build', 'models-unit.mjs')
await build({ stdin: { contents: "export { priceOf, modelOf, costOf, cacheCost, windowOf, setMainModel, setMainWindow } from './track'\n", resolveDir: join(here, '..', '..', 'crew-map', 'hooks'), loader: 'ts' }, outfile: out, bundle: true, format: 'esm', platform: 'node', alias: { 'claude-code': join(here, '..', 'stub.mjs') }, tsconfigRaw: {}, logLevel: 'warning' })
const T = await import(`file://${out.replace(/\\/g, '/')}`)

let fails = 0
const check = (label, cond, extra = '') => {
  if (!cond) fails++
  console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`)
}
const is = (model, want, prompt) => {
  const got = T.priceOf(model, prompt)
  check(`${model}${prompt ? ` (${prompt / 1000}k prompt)` : ''}: ${want.join(' / ')}`, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got))
}

// Each row of the price list ([input, output, cache read, 5-minute cache write] per million tokens).
is('claude-fable-5-2', [8, 40, 0.2, 10])
is('claude-mythos-5-2', [8, 40, 0.2, 10])
is('claude-fable-5-1', [10, 50, 0.25, 12.5])
is('claude-fable-5', [10, 50, 1, 12.5])
is('claude-opus-5-6', [4, 20, 0.2, 5])
is('claude-opus-5-5', [4, 20, 0.2, 5])
for (const v of ['5', '4-8', '4-7', '4-6', '4-5']) is(`claude-opus-${v}`, [5, 25, 0.5, 6.25])
is('claude-opus-4-1', [15, 75, 1.5, 18.75])
is('claude-opus-4', [15, 75, 1.5, 18.75])
is('claude-sonnet-5-6', [2, 10, 0.1, 2.5])
is('claude-sonnet-5-5', [2, 10, 0.1, 2.5])
is('claude-sonnet-5', [2, 10, 0.2, 2.5])
for (const v of ['4-6', '4-5', '4']) is(`claude-sonnet-${v}`, [3, 15, 0.3, 3.75])
is('claude-haiku-5-5', [0.1, 0.5, 0.01, 0.125])
is('claude-haiku-5-5', [0.1, 0.5, 0.01, 0.125], 100_000)
is('claude-haiku-5-5', [0.5, 2.5, 0.05, 0.625], 100_001)
is('claude-haiku-4-5', [1, 5, 0.1, 1.25])
is('claude-haiku-4-5', [1, 5, 0.1, 1.25], 500_000)
// Ids as they come: a date after the version (or after the major alone), [1m], the old order, a newer version.
is('claude-opus-5-20260115', [5, 25, 0.5, 6.25])
is('claude-sonnet-4-5-20250929', [3, 15, 0.3, 3.75])
is('claude-opus-4-1-20250805', [15, 75, 1.5, 18.75])
is('claude-opus-5-6[1m]', [4, 20, 0.2, 5])
is('claude-3-5-sonnet-20241022', [3, 15, 0.3, 3.75])
is('claude-opus-5-7', [4, 20, 0.2, 5])
is('claude-sonnet-6', [2, 10, 0.1, 2.5])
is('claude-fable-5-3', [8, 40, 0.2, 10])
is('opus', [4, 20, 0.2, 5])
is('some-other-model', [4, 20, 0.2, 5])
is('', [4, 20, 0.2, 5])
check('a dated id is no minor version', JSON.stringify(T.modelOf('claude-opus-5-20260115')) === '{"fam":"opus","ver":500,"name":"opus"}', JSON.stringify(T.modelOf('claude-opus-5-20260115')))

// Costs: a turn's summed usage (Haiku 5.5 at its lower tier), and the next request's (its prompt picks the tier).
const near = (a, b) => Math.abs(a - b) < 1e-9
check('a turn of Opus 5.6: 1M in, 100k out, 2M read, 100k written = $4 + $2 + $0.40 + $0.50', near(T.costOf({ model: 'claude-opus-5-6', input_tokens: 1e6, output_tokens: 1e5, cache_read_input_tokens: 2e6, cache_creation_input_tokens: 1e5 }), 6.9))
check('a turn of Haiku 5.5, summed past 100k: still the lower tier', near(T.costOf({ model: 'claude-haiku-5-5', input_tokens: 300_000, output_tokens: 0 }), 0.03))
const c1 = T.cacheCost('claude-haiku-5-5', 200_000, '5m')
check('the next Haiku 5.5 request with a 200k context: the upper tier (cold $0.125, warm $0.01)', near(c1.cold, 0.125) && near(c1.warm, 0.01), JSON.stringify(c1))
const c2 = T.cacheCost('claude-opus-5-6', 400_000, '1h')
check('the next Opus 5.6 request with 400k, 1 h TTL: cold $3.20, warm $0.08', near(c2.cold, 3.2) && near(c2.warm, 0.08), JSON.stringify(c2))
check('an unknown model costs as costOf prices it (one fallback)', near(T.cacheCost('mystery', 1e6, '5m').warm, T.priceOf('mystery')[2]))

// Context windows.
const win = (m, want) => check(`${m || '(none)'}: ${want === 1e6 ? '1M' : '200k'}`, T.windowOf(m) === want, String(T.windowOf(m)))
for (const m of ['claude-fable-5', 'claude-mythos-5-2', 'claude-opus-4-6', 'claude-opus-5-6', 'claude-sonnet-4-6', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-7', 'claude-sonnet-4-5[1m]', 'claude-opus-5-20260115']) win(m, 1e6)
for (const m of ['claude-opus-4-5', 'claude-opus-4-1-20250805', 'claude-sonnet-4-5-20250929', 'claude-haiku-4-5', 'claude-3-5-sonnet-20241022', 'mystery-model', '']) win(m, 200_000)
// The main model's window as the engine measured it; a helper on another model goes by its own.
T.setMainModel('claude-opus-5-6')
T.setMainWindow(1_000_000)
check('the main model: the engine\'s measure', T.windowOf('claude-opus-5-6') === 1_000_000)
T.setMainWindow(500_000)
check('...whatever it says (measured first)', T.windowOf('claude-opus-5-6') === 500_000)
check('a Haiku 5.5 helper under an Opus main: its own 1M, not the main\'s measure', T.windowOf('claude-haiku-5-5') === 1_000_000)
check('a Haiku 4.5 helper: 200k', T.windowOf('claude-haiku-4-5') === 200_000)
// /model mid-chat: the old model's measure is not the new one's.
T.setMainModel('claude-sonnet-4-5')
check('switched to Sonnet 4.5: 200k, not the Opus measure', T.windowOf('claude-sonnet-4-5') === 200_000)
check('...and the Opus model (now a helper\'s, say) goes by its own window too', T.windowOf('claude-opus-5-6') === 1_000_000)
T.setMainWindow(180_000)
check('the engine measures the new model: that', T.windowOf('claude-sonnet-4-5') === 180_000)
T.setMainModel('claude-sonnet-4-5')
check('the same model again: its measure kept', T.windowOf('claude-sonnet-4-5') === 180_000)

console.log(`${fails} failing check(s)`)
process.exit(fails ? 1 : 0)
