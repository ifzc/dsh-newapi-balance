// No real network or credential: exercise the Host under a real Cordis
// Context, with only the declared services and mocked external boundaries.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import * as plugin from './index.js'

if (!process.env.DSH_INSTALL_DIR) throw new Error('Run tests with the DSH runtime environment (DSH_INSTALL_DIR is missing)')
const dsh = path.resolve(process.env.DSH_INSTALL_DIR)
const cordis = [path.join(dsh, '..', 'cordis/lib/index.js'), path.join(dsh, 'node_modules/@deepseek-ai/cordis/lib/index.js')].find(candidate => fs.existsSync(candidate))
if (!cordis) throw new Error('Cannot locate the installed Cordis runtime from DSH_INSTALL_DIR')
const { Context } = await import(pathToFileURL(cordis).href)
const modelConfig = { baseURL: 'https://airouter.ziggie.cn/v1', apiKeyEnv: 'TEST_KEY' }
const base = { baseURL: 'https://airouter.ziggie.cn/v1', apiKeyEnv: 'TEST_KEY' }
const accountConfig = { ...base, accessTokenRef: 'TEST_ACCOUNT_TOKEN', accountIdRef: 'TEST_ACCOUNT_ID' }
const secrets = new Map([['TEST_KEY', 'only-in-host'], ['TEST_ACCOUNT_TOKEN', 'account-only-in-host'], ['TEST_ACCOUNT_ID', '42']])
let paths = []
let resolveRequests = []
let respond
globalThis.fetch = async (url, init) => {
  assert.equal(url.origin, 'https://airouter.ziggie.cn')
  assert.equal(init.redirect, 'error')
  assert.ok(init.signal)
  if (url.pathname === '/api/status') assert.equal(init.headers.Authorization, undefined, 'public status endpoint gets no credential')
  const bearer = init.headers.Authorization?.replace(/^Bearer /, '')
  if (url.pathname !== '/api/status') assert.ok([...secrets.values()].includes(bearer), 'unexpected or absent bearer')
  if (url.pathname === '/api/user/self') {
    assert.equal(bearer, 'account-only-in-host', 'account API uses the access token, not the model API key')
    assert.equal(init.headers['New-Api-User'], '42')
  } else {
    assert.equal(init.headers['New-Api-User'], undefined, 'account id header is not sent to unrelated endpoints')
  }
  paths.push(url.pathname)
  await Promise.resolve()
  return respond(url)
}
const status = { ok: true, json: async () => ({ data: { quota_per_unit: 500000, quota_display_type: 'USD' } }) }
const usage = (data) => ({ ok: true, json: async () => ({ data }) })
const account = (quota) => ({ ok: true, json: async () => ({ success: true, data: { id: 42, quota } }) })

function environment() {
  let ctx = new Context()
  let route
  ctx.logger = { warn() {}, error: console.error }
  ctx.provide('webServer')
  ctx.webServer = { register(value) { route = value; return () => { route = undefined } } }
  ctx.provide('credentials')
  ctx.credentials = { resolve(name) { assert.ok(secrets.has(name), 'reads an expected credential reference'); resolveRequests.push(name); return secrets.get(name) } }
  return { ctx, route: () => route }
}
async function snapshot(route, url = '/plugins/airouter-balance/balance') {
  let body
  const response = {
    setHeader(name, value) { if (name === 'Cache-Control') assert.equal(value, 'no-store') },
    end(value) { body = value },
  }
  await route.handler({ url }, response)
  return JSON.parse(body)
}

// The only mounted services are exactly the declared ones. In particular the
// query must not touch ctx.llm: getProvider is not a method of that service.
const strict = environment()
const fiber = strict.ctx.plugin(plugin, accountConfig)
await fiber
assert.deepEqual([...plugin.inject].sort(), ['credentials', 'webServer'])
assert.equal(plugin.name, 'airouter-balance')
assert.equal(strict.route().path, '/plugins/airouter-balance/balance')
assert.equal(strict.route().auth, 'required')
respond = async url => url.pathname === '/api/status' ? status : account(84939161)
paths = []
resolveRequests = []
let result = await snapshot(strict.route())
assert.deepEqual(result, { ok: true, available: 169.878322, currency: 'USD', updatedAt: result.updatedAt })
assert.ok(Number.isFinite(result.updatedAt))
assert.equal(result.available, 84939161 / 500000)
assert.deepEqual([...resolveRequests].sort(), ['TEST_ACCOUNT_ID', 'TEST_ACCOUNT_TOKEN'])
assert.deepEqual(paths.sort(), ['/api/status', '/api/user/self'])
assert.equal((await snapshot(strict.route())).available, 169.878322)
assert.deepEqual([...resolveRequests].sort(), ['TEST_ACCOUNT_ID', 'TEST_ACCOUNT_TOKEN'], 'success within the cache window is reused')
assert.equal(JSON.stringify(result).includes('account-only-in-host'), false, 'token never reaches browser response')

// The refresh query bypasses the cache. A token-account lookup is separate
// from the token-scoped model usage endpoint, whose negative number was the
// original false balance source.
respond = async url => url.pathname === '/api/status' ? status : account(925000)
result = await snapshot(strict.route(), '/plugins/airouter-balance/balance?refresh=1')
assert.equal(result.available, 1.85)
assert.equal(resolveRequests.length, 4, 'refresh resolves both account credential refs again')
await fiber.dispose()
assert.equal(strict.route(), undefined)

// Account mode returns the wallet used by the Airouter dashboard. Reject
// malformed responses and unavailable credentials without leaking their value.
const accountEnv = environment()
const accountApi = plugin.apply(accountEnv.ctx, accountConfig)
respond = async url => url.pathname === '/api/status' ? status : account(84939161)
result = await accountApi.balance()
assert.equal(result.available, 169.878322)
respond = async url => url.pathname === '/api/status' ? status : { ok: true, json: async () => ({ success: false, message: 'not shown' }) }
result = await accountApi.balance(true)
assert.deepEqual(result, { ok: false, error: 'unavailable', stale: true })
// Missing account setup falls back to model-key mode rather than breaking a
// default installation that only has the user's existing provider API key.
secrets.set('TEST_ACCOUNT_ID', undefined)
resolveRequests = []
paths = []
respond = async url => url.pathname === '/api/status' ? status : usage({ unlimited_quota: true, user_quota: { total_available: 500000 } })
result = await accountApi.balance(true)
assert.equal(result.ok, true)
assert.equal(result.available, 1)
assert.deepEqual(paths.sort(), ['/api/status', '/api/usage/token/'])
assert.ok(resolveRequests.includes('TEST_KEY'))
secrets.set('TEST_KEY', undefined)
assert.deepEqual(await accountApi.balance(true), { ok: false, error: 'not-configured' })
secrets.set('TEST_ACCOUNT_ID', '42')
secrets.set('TEST_KEY', 'only-in-host')

// Model-key mode stays available for gateways that enable the new
// user_quota field. Never call an unlimited token's own negative usage
// balance "account balance".
const env = environment()
const api = plugin.apply(env.ctx, modelConfig)
paths = []
resolveRequests = []
respond = async url => url.pathname === '/api/status' ? status : usage({ total_available: -1200000, unlimited_quota: false })
result = await api.balance()
assert.equal(result.ok, true)
assert.equal(result.available, -2.4)
assert.equal(result.currency, 'USD')
assert.deepEqual(paths.sort(), ['/api/status', '/api/usage/token/'])
assert.deepEqual(resolveRequests, ['TEST_KEY'])

respond = async url => url.pathname === '/api/status' ? status : usage({ total_available: -22900000, total_used: 22900000, unlimited_quota: true })
assert.deepEqual(await api.balance(true), { ok: false, error: 'quota-permission' })

respond = async url => url.pathname === '/api/status' ? status : usage({
  total_available: -22900000, total_used: 22900000, unlimited_quota: true,
  user_quota: { total_available: 1850000, total_used: 900000 },
})
result = await api.balance(true)
assert.equal(result.ok, true)
assert.equal(result.available, 3.7)
assert.equal(result.currency, 'USD')
assert.equal(Object.hasOwn(result, 'unlimited'), false)

respond = async url => url.pathname === '/api/status' ? { ok: true, json: async () => ({ data: { quota_per_unit: 500000, quota_display_type: 'CNY' } }) } : usage({ unlimited_quota: true, user_quota: { total_available: 500000 } })
result = await api.balance(true)
assert.equal(result.available, 1)
assert.equal(result.currency, 'CNY')
assert.equal(paths.length, 8)
assert.equal(resolveRequests.length, 4)

respond = async url => url.pathname === '/api/status' ? { ok: true, json: async () => ({ data: { quota_per_unit: 0, quota_display_type: 'USD' } }) } : usage({ total_available: 500000, unlimited_quota: false })
result = await api.balance(true)
assert.equal(result.ok, false)
assert.equal(result.error, 'unsupported')

// A successful value survives repeated network failures. Failed queries do
// not replace the last success, so the client can keep showing it as stale.
respond = async url => url.pathname === '/api/status' ? status : usage({ total_available: 500000, unlimited_quota: false })
result = await api.balance(true)
assert.equal(result.ok, true)
const old = result.updatedAt
const oldPaths = paths.length
respond = async () => ({ ok: false, status: 503 })
await new Promise(resolve => setTimeout(resolve, 20))
assert.deepEqual(await api.balance(true), { ok: false, error: 'unavailable', stale: true })
assert.ok(paths.length > oldPaths)
const failurePaths = paths.length
await new Promise(resolve => setTimeout(resolve, 20))
assert.deepEqual(await api.balance(true), { ok: false, error: 'unavailable', stale: true })
assert.ok(paths.length > failurePaths, 'a failed query is not cached')
assert.equal((await api.balance()).updatedAt, old, 'the last success remains available in the cache')

// Concurrent callers coalesce into one pair of gateway requests.
let release
const hold = new Promise(resolve => { release = resolve })
respond = async url => {
  if (url.pathname === '/api/usage/token/') await hold
  return url.pathname === '/api/status' ? status : usage({ total_available: 250000, unlimited_quota: false })
}
paths = []
const first = api.balance(true)
const second = api.balance(true)
const third = api.balance(true)
await new Promise(resolve => setTimeout(resolve, 15))
assert.equal(paths.length, 2)
release()
const together = await Promise.all([first, second, third])
assert.equal(together[0], together[1])
assert.equal(together[1], together[2])
assert.equal(together[0].available, 0.5)

secrets.set('TEST_KEY', undefined)
assert.deepEqual(await api.balance(true), { ok: false, error: 'not-configured' })
secrets.set('TEST_KEY', 'only-in-host')
const good = modelConfig.baseURL
modelConfig.baseURL = 'https://example.org/v1'
assert.deepEqual(await api.balance(true), { ok: false, error: 'not-configured' })
modelConfig.baseURL = good

for (const [language, file] of [['en', 'locale/en.json'], ['zh', 'locale/zh.json']]) {
  const locale = JSON.parse(fs.readFileSync(new URL('./' + file, import.meta.url), 'utf8'))
  assert.ok(locale.meta.title, language)
}
const bundle = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
for (const file of bundle.files.filter(x => !x.includes('*')).concat(['client.js'])) assert.ok(fs.statSync(new URL('./' + file, import.meta.url)).isFile(), file)
assert.ok(fs.readFileSync(new URL('./icon.svg', import.meta.url), 'utf8').startsWith('<svg '))
console.log('PASS: strict Host dependencies, account wallet, token fallback, currencies, errors, credential isolation, cache, coalescing, metadata')
