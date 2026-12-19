export const name = 'airouter-balance'
export const inject = ['credentials', 'webServer']

const credentialValue = (credential) => typeof credential === 'string' ? credential : credential?.value

/**
 * The browser only asks for a sanitized snapshot. Credentials are resolved by
 * DSH on the host and used only for the two HTTPS requests needed for a reading.
 */
export function apply(ctx, config) {
  let pending
  let last
  let epoch = 0

  async function resolveAccount() {
    const tokenRef = config.accessTokenRef
    const idRef = config.accountIdRef
    if (typeof tokenRef !== 'string' || !tokenRef || typeof idRef !== 'string' || !idRef) return undefined
    const [tokenHit, idHit] = await Promise.all([ctx.credentials.resolve(tokenRef), ctx.credentials.resolve(idRef)])
    const token = credentialValue(tokenHit)
    const accountId = Number(credentialValue(idHit))
    if (typeof token !== 'string' || !token || !Number.isSafeInteger(accountId) || accountId <= 0) return undefined
    return { token, accountId }
  }

  async function query() {
    const base = config.baseURL
    let url
    try { url = typeof base === 'string' ? new URL(base) : undefined } catch { return { ok: false, error: 'not-configured' } }
    if (!url || url.protocol !== 'https:' || url.hostname !== 'airouter.ziggie.cn') {
      return { ok: false, error: 'not-configured' }
    }

    // Optional account-wallet mode uses a separate Airouter access token and
    // numeric account id, both kept as DSH credential refs. If either is not
    // configured, fall back to the model key already used by the provider.
    const account = await resolveAccount()
    const accountMode = account !== undefined
    let key = account?.token
    if (!accountMode) {
      const keyRef = config.apiKeyEnv
      if (typeof keyRef !== 'string' || !keyRef) return { ok: false, error: 'not-configured' }
      key = credentialValue(await ctx.credentials.resolve(keyRef))
      if (!key) return { ok: false, error: 'not-configured' }
    }

    async function get(path, authorization, wallet = false) {
      const response = await fetch(new URL(path, url.origin), {
        headers: {
          Accept: 'application/json',
          ...(authorization ? { Authorization: `Bearer ${authorization}` } : {}),
          ...(wallet ? { 'New-Api-User': String(account.accountId) } : {}),
        },
        redirect: 'error',
        signal: AbortSignal.timeout(9000),
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return response.json()
    }

    const [usage, status] = await Promise.all([
      accountMode ? get('/api/user/self', key, true) : get('/api/usage/token/', key),
      get('/api/status'),
    ])
    const accountData = usage?.data
    const quota = status?.data?.quota_per_unit
    const currency = status?.data?.quota_display_type === 'USD' ? 'USD' : status?.data?.quota_display_type === 'CNY' ? 'CNY' : undefined
    if (typeof quota !== 'number' || !Number.isFinite(quota) || quota <= 0 || !currency) {
      return { ok: false, error: 'unsupported' }
    }
    if (accountMode) {
      // The account endpoint returns the wallet balance in raw gateway units.
      if (usage?.success !== true || typeof accountData?.quota !== 'number' || !Number.isFinite(accountData.quota)) {
        throw new Error('Account API rejected the balance request')
      }
      return { ok: true, available: accountData.quota / quota, currency, updatedAt: Date.now() }
    }
    // New API's token-scoped quota is not the account balance when the token
    // is unlimited. Recent gateways optionally include the account wallet as
    // user_quota when the token allows querying user quota.
    if (Number.isFinite(accountData?.user_quota?.total_available)) {
      return { ok: true, available: accountData.user_quota.total_available / quota, currency, updatedAt: Date.now() }
    }
    if (accountData?.unlimited_quota === true) {
      return { ok: false, error: 'quota-permission' }
    }
    if (!Number.isFinite(accountData?.total_available) || typeof accountData?.unlimited_quota !== 'boolean') {
      return { ok: false, error: 'unsupported' }
    }
    return { ok: true, available: accountData.total_available / quota, currency, updatedAt: Date.now() }
  }

  async function balance(force = false) {
    if (!force && last?.ok && Date.now() - last.updatedAt < 15_000) return last
    if (!pending) {
      const generation = ++epoch
      pending = query().catch((error) => {
        ctx.logger?.warn?.('Airouter balance unavailable: %s', error instanceof Error ? error.message : 'network error')
        return { ok: false, error: 'unavailable', stale: last?.ok === true }
      }).then((value) => {
        if (generation === epoch && value.ok) last = value
        return value
      }).finally(() => { if (pending === task) pending = undefined })
    }
    const task = pending
    return task
  }

  ctx.effect(() => () => {
    epoch++
    pending = undefined
    last = undefined
  })
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/plugins/airouter-balance/balance',
    auth: 'required',
    handler: async (request, response) => {
      try {
        response.setHeader('Content-Type', 'application/json; charset=utf-8')
        response.setHeader('Cache-Control', 'no-store')
        const url = typeof request?.url === 'string' ? new URL(request.url, 'http://localhost') : undefined
        response.end(JSON.stringify(await balance(url?.searchParams.get('refresh') === '1')))
      } catch {
        if (response.writableEnded) return
        response.end(JSON.stringify({ ok: false, error: 'unavailable' }))
      }
    },
  }))
  return { balance }
}
