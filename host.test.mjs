// No real network or credential: exercise the Host under a real Cordis
// Context, with only the declared services and mocked external boundaries.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import * as plugin from './index.js'

if (!process.env.DSH_INSTALL_DIR) throw new Error('Run tests in the DSH runtime environment (DSH_INSTALL_DIR is missing)')
const dsh = path.resolve(process.env.DSH_INSTALL_DIR)
const cordis = [path.join(dsh, '..', 'cordis/lib/index.js'), path.join(dsh, 'node_modules/@deepseek-ai/cordis/lib/index.js')].find(candidate => fs.existsSync(candidate))
if (!cordis) throw new Error('Cannot locate the installed Cordis runtime from DSH_INSTALL_DIR')
const { Context } = await import(pathToFileURL(cordis).href)

const SITE = 'NEWAPI_BALANCE_SITE_URL'
const USER = 'NEWAPI_BALANCE_USER_ID'
const TOKEN = 'NEWAPI_BALANCE_ACCESS_TOKEN'
const BALANCE = '/plugins/newapi-balance/balance'
const CONFIG = '/plugins/newapi-balance/config'
const origin = 'https://newapi.example.com'
let stored = new Map()
let routes
let resolves = 0
let fetches = 0
let expectedToken = 'test-access-token'
let expectedUser = '42'
let respond

globalThis.fetch = async (url, init) => {
  fetches++
  assert.equal(url.origin, origin)
  assert.equal(init.redirect, 'error')
  assert.ok(init.signal)
  if (url.pathname === '/api/status') {
    assert.equal(init.headers.Authorization, undefined, 'public status endpoint gets no credential')
    assert.equal(init.headers['New-Api-User'], undefined)
  } else {
    assert.equal(init.headers.Authorization, `Bearer ${expectedToken}`)
    assert.equal(init.headers['New-Api-User'], expectedUser)
  }
  await Promise.resolve()
  return respond(url.pathname)
}
const status = { ok: true, status: 200, json: async () => ({ data: { quota_per_unit: 500000, quota_display_type: 'USD' } }) }
const account = (quota) => ({ ok: true, status: 200, json: async () => ({ success: true, data: { id: 42, quota } }) })
const httpError = (code) => ({ ok: false, status: code, json: async () => ({ success: false }) })

function environment() {
  const ctx = new Context()
  routes = new Map()
  ctx.logger = { warn() {}, error: console.error }
  ctx.provide('webServer')
  ctx.webServer = { register(route) { assert.equal(routes.has(route.path), false); routes.set(route.path, route); return () => { routes.delete(route.path) } } }
  ctx.provide('credentials')
  ctx.credentials = {
    async resolve(name) { resolves++; return stored.get(name) },
    async set(name, value) { stored.set(name, value) },
  }
  return ctx
}

async function call(route, { method = 'GET', url = route.path, body } = {}) {
  let text
  const response = {
    statusCode: 200,
    headers: {},
    setHeader(key, value) { this.headers[key.toLowerCase()] = value },
    end(value) { text = value },
  }
  const request = {
    method, url, headers: { 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { if (body !== undefined) yield Buffer.from(JSON.stringify(body)) },
  }
  await route.handler(request, response)
  return { status: response.statusCode, headers: response.headers, body: JSON.parse(text) }
}

const ctx = environment()
const fiber = ctx.plugin(plugin)
await fiber
assert.deepEqual([...plugin.inject].sort(), ['credentials', 'webServer'])
assert.equal(plugin.name, 'newapi-balance')
assert.deepEqual([...routes.keys()].sort(), [BALANCE, CONFIG])
for (const route of routes.values()) {
  assert.equal(route.kind, 'exact')
  assert.equal(route.auth, 'required')
}
const balanceRoute = routes.get(BALANCE)
const configRoute = routes.get(CONFIG)

// Configuration API is authenticated by the route policy, never returns the
// full token, validates each field, and saves to credential storage. The only
// token preview has its middle replaced by asterisks.
let response = await call(configRoute)
assert.equal(response.status, 200)
assert.deepEqual(response.body, { ok: true, siteUrl: '', userId: '', hasAccessToken: false, maskedAccessToken: '' })
for (const [input, code] of [
  [{ siteUrl: 'http://example.org', userId: '42', accessToken: 'test-access-token' }, 'invalid-site'],
  [{ siteUrl: 'https://example.org/v2', userId: '42', accessToken: 'test-access-token' }, 'invalid-site'],
  [{ siteUrl: 'https://user:pass@newapi.example.com', userId: '42', accessToken: 'test-access-token' }, 'invalid-site'],
  [{ siteUrl: 'file:///etc/passwd', userId: '42', accessToken: 'test-access-token' }, 'invalid-site'],
]) {
  response = await call(configRoute, { method: 'POST', body: input })
  assert.deepEqual(response.body, { ok: false, error: code })
  assert.equal(response.status, 400)
}
for (const userId of ['alice', 'alice@example.com', '0', '-1', '1.5', '1e3', '']) {
  response = await call(configRoute, { method: 'POST', body: { siteUrl: origin, userId, accessToken: 'test-access-token' } })
  assert.deepEqual(response.body, { ok: false, error: 'invalid-user-id' })
}
response = await call(configRoute, { method: 'POST', body: { siteUrl: origin, userId: '42', accessToken: 'has space' } })
assert.deepEqual(response.body, { ok: false, error: 'invalid-token' })
response = await call(configRoute, { method: 'POST', body: { siteUrl: origin, userId: '42' } })
assert.deepEqual(response.body, { ok: false, error: 'missing-token' })
assert.equal(stored.size, 0, 'invalid input does not write credentials')
response = await call(configRoute, { method: 'POST', body: { siteUrl: 'https://newapi.example.com/v1/', userId: ' 0042 ', accessToken: ' test-access-token ' } })
assert.equal(response.status, 200)
assert.deepEqual(response.body, { ok: true, siteUrl: origin, userId: '42', hasAccessToken: true, maskedAccessToken: 'test*********oken' })
assert.equal(JSON.stringify(response.body).includes('test-access-token'), false)
assert.equal(stored.get(SITE), origin)
assert.equal(stored.get(USER), '42')
assert.equal(stored.get(TOKEN), 'test-access-token')
response = await call(configRoute)
assert.deepEqual(response.body, { ok: true, siteUrl: origin, userId: '42', hasAccessToken: true, maskedAccessToken: 'test*********oken' })
assert.equal(JSON.stringify(response.body).includes('test-access-token'), false)

// Saving without retyping the token preserves it. Localhost HTTP is allowed
// for development; remote sites must use HTTPS.
response = await call(configRoute, { method: 'POST', body: { siteUrl: 'https://newapi.example.com/', userId: '42', accessToken: '' } })
assert.equal(response.status, 200)
assert.equal(stored.get(TOKEN), 'test-access-token')
response = await call(configRoute, { method: 'POST', body: { siteUrl: 'http://localhost:3000', userId: '42' } })
assert.equal(response.status, 200)
assert.equal(stored.get(SITE), 'http://localhost:3000')
response = await call(configRoute, { method: 'POST', body: { siteUrl: origin, userId: '42' } })
assert.equal(response.status, 200)
response = await call(configRoute, { method: 'PATCH' })
assert.equal(response.status, 405)

// Account wallet lookup uses the numeric New-Api-User id and personal access
// token; integer account units convert through /api/status.
respond = async (path) => path === '/api/status' ? status : account(925000)
fetches = 0
resolves = 0
response = await call(balanceRoute)
assert.equal(response.status, 200)
assert.deepEqual(response.body, { ok: true, available: 1.85, currency: 'USD', updatedAt: response.body.updatedAt })
assert.ok(Number.isFinite(response.body.updatedAt))
assert.equal(fetches, 2)
assert.equal(resolves, 3)
response = await call(balanceRoute)
assert.equal(response.body.available, 1.85)
assert.equal(resolves, 3, 'success in the cache window does not reread credentials')
respond = async (path) => path === '/api/status' ? status : account(1850000)
response = await call(balanceRoute, { url: BALANCE + '?refresh=1' })
assert.equal(response.body.available, 3.7)
assert.equal(resolves, 6, 'refresh re-resolves the current credential refs')

respond = async (path) => path === '/api/status' ? { ok: true, status: 200, json: async () => ({ data: { quota_per_unit: 500000, quota_display_type: 'CNY' } }) } : account(925000)
response = await call(balanceRoute, { url: BALANCE + '?refresh=1' })
assert.equal(response.body.available, 1.85)
assert.equal(response.body.currency, 'CNY')

// Actionable sanitized errors: bad id/token, wrong site, and unsupported data.
respond = async (path) => path === '/api/status' ? status : httpError(401)
response = await call(balanceRoute, { url: BALANCE + '?refresh=1' })
assert.deepEqual(response.body, { ok: false, error: 'auth-failed', stale: true })
respond = async (path) => path === '/api/status' ? status : { ok: true, status: 200, json: async () => ({ success: false, message: 'invalid token' }) }
response = await call(balanceRoute, { url: BALANCE + '?refresh=1' })
assert.deepEqual(response.body, { ok: false, error: 'auth-failed', stale: true })
respond = async (path) => path === '/api/status' ? status : httpError(404)
response = await call(balanceRoute, { url: BALANCE + '?refresh=1' })
assert.deepEqual(response.body, { ok: false, error: 'wrong-site', stale: true })
respond = async (path) => path === '/api/status' ? { ok: true, status: 200, json: async () => ({ data: { quota_per_unit: 0, quota_display_type: 'USD' } }) } : account(925000)
response = await call(balanceRoute, { url: BALANCE + '?refresh=1' })
assert.deepEqual(response.body, { ok: false, error: 'unsupported' })
respond = async (path) => path === '/api/status' ? status : account(1850000)
response = await call(balanceRoute, { url: BALANCE + '?refresh=1' })
assert.equal(response.body.ok, true)
const lastUpdated = response.body.updatedAt
respond = async () => { throw new Error('connect failed') }
response = await call(balanceRoute, { url: BALANCE + '?refresh=1' })
assert.deepEqual(response.body, { ok: false, error: 'unavailable', stale: true })
response = await call(balanceRoute)
assert.equal(response.body.updatedAt, lastUpdated, 'the last successful reading is kept')

// Saving settings invalidates the old cache. A new token is used on next read.
respond = async (path) => path === '/api/status' ? status : account(250000)
response = await call(configRoute, { method: 'POST', body: { siteUrl: origin, userId: '42', accessToken: 'rotated-access-token' } })
assert.equal(response.status, 200)
assert.equal(response.body.maskedAccessToken, 'rota************oken')
assert.equal(JSON.stringify(response.body).includes('rotated-access-token'), false)
expectedToken = 'rotated-access-token'
response = await call(balanceRoute)
assert.equal(response.body.available, 0.5)

// Concurrent callers coalesce into one pair of requests.
let release
const hold = new Promise(resolve => { release = resolve })
respond = async (path) => {
  if (path === '/api/user/self') await hold
  return path === '/api/status' ? status : account(750000)
}
fetches = 0
const first = call(balanceRoute, { url: BALANCE + '?refresh=1' })
const second = call(balanceRoute, { url: BALANCE + '?refresh=1' })
const third = call(balanceRoute, { url: BALANCE + '?refresh=1' })
await new Promise(resolve => setTimeout(resolve, 15))
assert.equal(fetches, 2)
release()
const together = await Promise.all([first, second, third])
for (const item of together) assert.equal(item.body.available, 1.5)

// An incomplete configuration is reported as such, not as a zero balance.
stored.delete(USER)
response = await call(balanceRoute, { url: BALANCE + '?refresh=1' })
assert.deepEqual(response.body, { ok: false, error: 'not-configured' })

await fiber.dispose()
assert.equal(routes.size, 0)
for (const [language, file] of [['en', 'locale/en.json'], ['zh', 'locale/zh.json']]) {
  const locale = JSON.parse(fs.readFileSync(new URL('./' + file, import.meta.url), 'utf8'))
  assert.ok(locale.meta.title, language)
}
const bundle = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
assert.equal(bundle.name, 'dsh-newapi-balance')
for (const file of bundle.files.filter(x => !x.includes('*')).concat(['client.js'])) assert.ok(fs.statSync(new URL('./' + file, import.meta.url)).isFile(), file)
assert.ok(fs.readFileSync(new URL('./icon.svg', import.meta.url), 'utf8').startsWith('<svg '))
console.log('PASS: New API config validation, masked token preview, credential isolation, wallet/currency conversion, stale success, cache invalidation, coalescing, metadata')
