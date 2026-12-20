export const name = 'newapi-balance'
export const inject = ['credentials', 'webServer']

const SITE_REF = 'NEWAPI_BALANCE_SITE_URL'
const USER_REF = 'NEWAPI_BALANCE_USER_ID'
const TOKEN_REF = 'NEWAPI_BALANCE_ACCESS_TOKEN'
const CONFIG_PATH = '/plugins/newapi-balance/config'
const BALANCE_PATH = '/plugins/newapi-balance/balance'
const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1'])

const credentialValue = (credential) => typeof credential === 'string' ? credential : credential?.value
const codedError = (code) => Object.assign(new Error(code), { code })

/** A write-only secret may be previewed only with its middle replaced by asterisks. */
function maskAccessToken(token) {
  if (!token) return ''
  if (token.length <= 8) return '*'.repeat(token.length)
  const edge = token.length >= 16 ? 4 : 2
  return token.slice(0, edge) + '*'.repeat(token.length - edge * 2) + token.slice(-edge)
}

/** Normalize a user-entered New API site root. Percent/base paths are not supported. */
function normalizeSite(input) {
  if (typeof input !== 'string' || input.length > 2048) return undefined
  let url
  try { url = new URL(input.trim()) } catch { return undefined }
  if (url.username || url.password || url.search || url.hash) return undefined
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOOPBACK.has(url.hostname.toLowerCase()))) return undefined
  const suffix = url.pathname.replace(/\/+$/, '')
  if (suffix !== '' && suffix !== '/v1' && suffix !== '/api') return undefined
  return url.origin
}

function normalizeUserId(input) {
  if (typeof input !== 'string' && typeof input !== 'number') return undefined
  const text = String(input).trim()
  if (!/^\d+$/.test(text)) return undefined
  const id = Number(text)
  return Number.isSafeInteger(id) && id > 0 ? String(id) : undefined
}

async function readJson(request) {
  if (!request || typeof request[Symbol.asyncIterator] !== 'function') throw codedError('invalid-request')
  let text = ''
  for await (const chunk of request) {
    text += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8')
    if (Buffer.byteLength(text) > 8192) throw codedError('invalid-request')
  }
  try {
    const value = JSON.parse(text)
    if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('not an object')
    return value
  } catch { throw codedError('invalid-request') }
}

/**
 * The browser only asks for a sanitized snapshot. Credentials are read and
 * written by DSH on the host; the full access token is never returned to the
 * page. Its masked preview keeps only the first and last few characters.
 */
export function apply(ctx) {
  let pending
  let last
  let epoch = 0

  function invalidate() {
    epoch++
    pending = undefined
    last = undefined
  }

  async function readSettings() {
    const [siteHit, userHit, tokenHit] = await Promise.all([
      ctx.credentials.resolve(SITE_REF), ctx.credentials.resolve(USER_REF), ctx.credentials.resolve(TOKEN_REF),
    ])
    const siteUrl = credentialValue(siteHit) ?? ''
    const userId = credentialValue(userHit) ?? ''
    const token = credentialValue(tokenHit) ?? ''
    return { siteUrl, userId, accessToken: token, hasAccessToken: token.length > 0, maskedAccessToken: maskAccessToken(token) }
  }

  async function saveSettings(input) {
    const siteUrl = normalizeSite(input.siteUrl)
    if (!siteUrl) throw codedError('invalid-site')
    const userId = normalizeUserId(input.userId)
    if (!userId) throw codedError('invalid-user-id')
    let accessToken
    if (input.accessToken === undefined || input.accessToken === '') {
      accessToken = credentialValue(await ctx.credentials.resolve(TOKEN_REF)) ?? ''
      if (!accessToken) throw codedError('missing-token')
    } else {
      if (typeof input.accessToken !== 'string') throw codedError('invalid-token')
      accessToken = input.accessToken.trim()
      if (!accessToken) throw codedError('missing-token')
      if (/\s/.test(accessToken)) throw codedError('invalid-token')
    }
    await ctx.credentials.set(SITE_REF, siteUrl)
    await ctx.credentials.set(USER_REF, userId)
    await ctx.credentials.set(TOKEN_REF, accessToken)
    invalidate()
    return { siteUrl, userId, hasAccessToken: true, maskedAccessToken: maskAccessToken(accessToken) }
  }

  async function query() {
    const settings = await readSettings()
    const site = normalizeSite(settings.siteUrl)
    if (!site || !normalizeUserId(settings.userId) || !settings.accessToken) return { ok: false, error: 'not-configured' }
    const userId = normalizeUserId(settings.userId)

    async function get(path, authorization) {
      const response = await fetch(new URL(path, site), {
        headers: {
          Accept: 'application/json',
          ...(authorization ? { Authorization: `Bearer ${authorization}`, 'New-Api-User': userId } : {}),
        },
        redirect: 'error',
        signal: AbortSignal.timeout(9000),
      })
      if (response.status === 401 || response.status === 403) throw codedError('auth-failed')
      if (response.status === 404) throw codedError('wrong-site')
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return response.json()
    }

    const [account, status] = await Promise.all([
      get('/api/user/self', settings.accessToken),
      get('/api/status'),
    ])
    const quota = status?.data?.quota_per_unit
    const currency = status?.data?.quota_display_type === 'USD' ? 'USD' : status?.data?.quota_display_type === 'CNY' ? 'CNY' : undefined
    if (typeof quota !== 'number' || !Number.isFinite(quota) || quota <= 0 || !currency) {
      return { ok: false, error: 'unsupported' }
    }
    // Some New API versions return HTTP 200 with success:false when a
    // personal access token is invalid. Do not display that as a balance.
    if (account?.success !== true || typeof account?.data?.quota !== 'number' || !Number.isFinite(account.data.quota)) {
      throw codedError('auth-failed')
    }
    return { ok: true, available: account.data.quota / quota, currency, updatedAt: Date.now() }
  }

  async function balance(force = false) {
    if (!force && last?.ok && Date.now() - last.updatedAt < 15_000) return last
    if (!pending) {
      const generation = ++epoch
      pending = query().catch((error) => {
        ctx.logger?.warn?.('New API balance unavailable: %s', error instanceof Error ? error.message : 'network error')
        const errorCode = error?.code === 'auth-failed' || error?.code === 'wrong-site' ? error.code : 'unavailable'
        return { ok: false, error: errorCode, stale: last?.ok === true }
      }).then((value) => {
        if (generation === epoch && value.ok) last = value
        return value
      }).finally(() => { if (pending === task) pending = undefined })
    }
    const task = pending
    return task
  }

  function send(response, status, value) {
    response.statusCode = status
    response.setHeader('Content-Type', 'application/json; charset=utf-8')
    response.setHeader('Cache-Control', 'no-store')
    response.end(JSON.stringify(value))
  }

  ctx.effect(() => () => invalidate())
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: BALANCE_PATH,
    auth: 'required',
    handler: async (request, response) => {
      try {
        const url = typeof request?.url === 'string' ? new URL(request.url, 'http://localhost') : undefined
        send(response, 200, await balance(url?.searchParams.get('refresh') === '1'))
      } catch {
        if (!response.writableEnded) send(response, 500, { ok: false, error: 'unavailable' })
      }
    },
  }))
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: CONFIG_PATH,
    auth: 'required',
    handler: async (request, response) => {
      const method = request?.method ?? 'GET'
      if (method === 'GET') {
        try {
          const settings = await readSettings()
          send(response, 200, { ok: true, siteUrl: settings.siteUrl, userId: settings.userId, hasAccessToken: settings.hasAccessToken, maskedAccessToken: settings.maskedAccessToken })
        } catch {
          send(response, 500, { ok: false, error: 'save-failed' })
        }
        return
      }
      if (method !== 'POST') {
        response.setHeader('Allow', 'GET, POST')
        send(response, 405, { ok: false, error: 'method-not-allowed' })
        return
      }
      try {
        send(response, 200, { ok: true, ...(await saveSettings(await readJson(request))) })
      } catch (error) {
        const allowed = new Set(['invalid-request', 'invalid-site', 'invalid-user-id', 'missing-token', 'invalid-token'])
        if (allowed.has(error?.code)) send(response, 400, { ok: false, error: error.code })
        else {
          ctx.logger?.warn?.('New API balance settings could not be saved')
          send(response, 500, { ok: false, error: 'save-failed' })
        }
      }
    },
  }))
  return { balance }
}
