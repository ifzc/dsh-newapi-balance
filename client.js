 function _nullishCoalesce(lhs, rhsFn) { if (lhs != null) { return lhs; } else { return rhsFn(); } } function _optionalChain(ops) { let lastAccessLHS = undefined; let value = ops[0]; let i = 1; while (i < ops.length) { const op = ops[i]; const fn = ops[i + 1]; i += 2; if ((op === 'optionalAccess' || op === 'optionalCall') && value == null) { return undefined; } if (op === 'access' || op === 'optionalAccess') { lastAccessLHS = value; value = fn(value); } else if (op === 'call' || op === 'optionalCall') { value = fn((...args) => value.call(lastAccessLHS, ...args)); lastAccessLHS = undefined; } } return value; }window.__ModuleLoader__.load({
  id: 'dsh-newapi-balance',
  factory(require) {
    const React = require('react')
    const { createPortal } = require('react-dom')
    const h = React.createElement
    const { useCallback, useEffect, useId, useRef, useState } = React
    const API = '/plugins/newapi-balance/balance?refresh=1'
    const CONFIG = '/plugins/newapi-balance/config'
    const CHANGED = 'newapi-balance:config-changed'
    const css = `
      .newapi-balance-dock {
        order: 2;
        box-sizing: border-box;
        display: inline-flex;
        flex: none;
        align-items: center;
        gap: 5px;
        appearance: none;
        margin: 0;
        border: 0;
        background: transparent;
        padding: 1px 8px;
        border-radius: var(--dsw-radius-sm);
        color: var(--dsw-alias-label-tertiary);
        font: inherit;
        font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px);
        line-height: calc(20px + var(--dsh-content-font-delta-secondary, 0px));
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        cursor: pointer;
      }
      .newapi-balance-dock:hover, .newapi-balance-dock[aria-expanded="true"] { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); }
      .newapi-balance-dock:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); }
      .newapi-balance-icon { display: block; flex: none; width: 14px; height: 14px; }
      .newapi-popover { position: fixed; z-index: 10000; box-sizing: border-box; overflow: auto; padding: 14px 16px 16px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-lg, 12px); background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-primary); box-shadow: 0 12px 32px rgba(0, 0, 0, .2), 0 2px 8px rgba(0, 0, 0, .08); font: inherit; }
      .newapi-popover-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
      .newapi-popover-title { margin: 0; font-size: 14px; font-weight: 600; line-height: 22px; color: var(--dsw-alias-label-primary); }
      .newapi-popover-balance { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; margin-top: 2px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; font-variant-numeric: tabular-nums; }
      .newapi-popover-balance-error { flex-basis: 100%; margin: 2px 0 0; color: var(--dsw-alias-state-error-primary, #cf5348); font-size: 12px; line-height: 18px; }
      .newapi-popover-actions { display: flex; flex: none; align-items: center; gap: 2px; }
      .newapi-icon-button { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: var(--dsw-radius-sm); background: transparent; color: var(--dsw-alias-label-tertiary); cursor: pointer; }
      .newapi-icon-button:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
      .newapi-icon-button:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); }
      .newapi-icon-button:disabled { cursor: default; opacity: .55; }
      .newapi-icon-button svg { display: block; width: 16px; height: 16px; }
      .newapi-icon-button[data-spinning="true"] svg { animation: newapi-balance-spin .8s linear infinite; }
      @keyframes newapi-balance-spin { to { transform: rotate(360deg); } }
      @media (prefers-reduced-motion: reduce) { .newapi-icon-button[data-spinning="true"] svg { animation: none; } }
      .newapi-popover .newapi-settings { max-width: none; padding: 0; gap: 12px; }
      .newapi-popover .newapi-settings-lead { font-size: 12px; line-height: 18px; }
      .newapi-token-mask { display: flex; align-items: baseline; gap: 6px; margin: -2px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
      .newapi-token-mask code { min-width: 0; color: var(--dsw-alias-label-secondary); font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 12px; letter-spacing: .02em; overflow-wrap: anywhere; }
      .newapi-settings { display: flex; flex-direction: column; gap: 15px; box-sizing: border-box; max-width: 640px; padding: 4px 0; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; }
      .newapi-settings-lead { margin: 0; color: var(--dsw-alias-label-secondary); }
      .newapi-settings-field { display: flex; flex-direction: column; gap: 5px; }
      .newapi-settings-field label { width: fit-content; font-weight: 500; color: var(--dsw-alias-label-primary); }
      .newapi-settings-field input { box-sizing: border-box; width: 100%; min-width: 0; height: 34px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md); outline: none; background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-primary); font: inherit; }
      .newapi-settings-field input::placeholder { color: var(--dsw-alias-label-caption); opacity: 1; }
      .newapi-settings-field input:focus-visible { border-color: var(--dsw-alias-label-secondary); box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); }
      .newapi-settings-field input[aria-invalid="true"] { border-color: var(--dsw-alias-state-error-primary, #cf5348); }
      .newapi-settings-hint { margin: 0; color: var(--dsw-alias-label-caption); font-size: 12px; line-height: 18px; }
      .newapi-settings-error { margin: 0; color: var(--dsw-alias-state-error-primary, #cf5348); font-size: 12px; line-height: 18px; }
      .newapi-settings-footer { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
      .newapi-settings-save { height: 30px; padding: 0 14px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); font: inherit; font-weight: 500; cursor: pointer; }
      .newapi-settings-save:hover:not(:disabled) { border-color: var(--dsw-alias-label-tertiary); }
      .newapi-settings-save:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); }
      .newapi-settings-save:disabled { opacity: .55; cursor: default; }
      .newapi-settings-notice { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
      .newapi-settings-notice[data-tone="error"] { color: var(--dsw-alias-state-error-primary, #cf5348); }
    `
    const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })
    const yuan = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY', minimumFractionDigits: 2, maximumFractionDigits: 2 })
    const formatMoney = (data) => (data.currency === 'CNY' ? yuan : dollars).format(data.available)
    const ERROR_KEYS = {
      'invalid-site': 'siteInvalid', 'invalid-user-id': 'userIdInvalid', 'missing-token': 'tokenRequired', 'invalid-token': 'tokenInvalid',
      'auth-failed': 'authFailed', 'wrong-site': 'wrongSite', unsupported: 'unsupported', unavailable: 'networkFailed',
    }

    function validateSite(raw) {
      if (typeof raw !== 'string' || raw.length > 2048) return ''
      let url
      try { url = new URL(raw.trim()) } catch (e) { return '' }
      if (url.username || url.password || url.search || url.hash) return ''
      if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '::1'].includes(url.hostname.toLowerCase()))) return ''
      const suffix = url.pathname.replace(/\/+$/, '')
      if (suffix !== '' && suffix !== '/v1' && suffix !== '/api') return ''
      return url.origin
    }
    function validateUserId(raw) {
      const text = String(raw).trim()
      if (!/^\d+$/.test(text)) return ''
      const id = Number(text)
      return Number.isSafeInteger(id) && id > 0 ? String(id) : ''
    }
    function BalanceIcon() {
      return h('svg', { className: 'newapi-balance-icon', viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M21 12a2.25 2.25 0 0 0-2.25-2.25H15a3 3 0 1 1-6 0H5.25A2.25 2.25 0 0 0 3 12m18 0v6a2.25 2.25 0 0 1-2.25 2.25H5.25A2.25 2.25 0 0 1 3 18v-6m18 0V9M3 12V9m18 0a2.25 2.25 0 0 0-2.25-2.25H5.25A2.25 2.25 0 0 0 3 9m18 0V6a2.25 2.25 0 0 0-2.25-2.25H5.25A2.25 2.25 0 0 0 3 6v3',
          stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
        }),
      )
    }
    function RefreshIcon() {
      return h('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      )
    }
    function CloseIcon() {
      return h('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M6 6l12 12M18 6L6 18', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }),
      )
    }
    function popoverPosition(rect) {
      const margin = 8
      const gap = 8
      const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 380
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 600
      const width = Math.min(380, Math.max(0, viewportWidth - margin * 2))
      const left = Math.max(margin, Math.min(rect.right - width, viewportWidth - width - margin))
      const spaceAbove = rect.top - gap - margin
      const spaceBelow = viewportHeight - rect.bottom - gap - margin
      if (spaceAbove >= 240 || spaceAbove >= spaceBelow) {
        const bottom = Math.max(margin, viewportHeight - rect.top + gap)
        return { left, bottom, width, maxHeight: Math.max(120, viewportHeight - bottom - margin) }
      }
      const top = Math.max(margin, rect.bottom + gap)
      return { left, top, width, maxHeight: Math.max(120, viewportHeight - top - margin) }
    }

    function Balance({ t, useSessionStatus }) {
      const [state, setState] = useState({ status: 'loading', data: null, error: null })
      const [busy, setBusy] = useState(false)
      const [open, setOpen] = useState(false)
      const [position, setPosition] = useState(null)
      const active = useRef(true)
      const request = useRef(0)
      const abort = useRef(null)
      const trigger = useRef(null)
      const panel = useRef(null)
      const runningCount = useSessionStatus(snapshot => {
        let running = 0
        for (const status of snapshot.values()) if (status.running === true) running++
        return running
      })
      const previousRunning = useRef(runningCount)

      const refresh = useCallback(async () => {
        const id = ++request.current
        _optionalChain([abort, 'access', _ => _.current, 'optionalAccess', _2 => _2.abort, 'call', _3 => _3()])
        const controller = new AbortController()
        abort.current = controller
        setBusy(true)
        const timeout = setTimeout(() => controller.abort(), 11000)
        let next
        try {
          const response = await fetch(API, { cache: 'no-store', credentials: 'same-origin', signal: controller.signal })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          next = await response.json()
        } catch (e2) {
          next = null
        } finally { clearTimeout(timeout) }
        if (!active.current || id !== request.current) return
        if (_optionalChain([next, 'optionalAccess', _4 => _4.ok]) && typeof next.currency === 'string' && Number.isFinite(next.available)) {
          setState({ status: 'ready', data: next, error: null })
        } else {
          setState(old => ({ status: 'error', data: old.data, error: _nullishCoalesce(_optionalChain([next, 'optionalAccess', _5 => _5.error]), () => ( 'unavailable')) }))
        }
        setBusy(false)
      }, [])

      useEffect(() => {
        active.current = true
        // Read once when the reading first mounts; this is not a recurring timer.
        void refresh()
        window.addEventListener(CHANGED, refresh)
        return () => {
          active.current = false
          request.current++
          _optionalChain([abort, 'access', _6 => _6.current, 'optionalAccess', _7 => _7.abort, 'call', _8 => _8()])
          window.removeEventListener(CHANGED, refresh)
        }
      }, [refresh])

      useEffect(() => {
        const previous = previousRunning.current
        previousRunning.current = runningCount
        // A completed turn may have consumed balance. Refresh after the busy
        // count falls, not on every streamed token update.
        if (runningCount < previous) void refresh()
      }, [runningCount, refresh])

      const placePopover = useCallback(() => {
        if (trigger.current) setPosition(popoverPosition(trigger.current.getBoundingClientRect()))
      }, [])
      useEffect(() => {
        if (!open) return undefined
        placePopover()
        window.addEventListener('resize', placePopover)
        window.addEventListener('scroll', placePopover, true)
        return () => {
          window.removeEventListener('resize', placePopover)
          window.removeEventListener('scroll', placePopover, true)
        }
      }, [open, placePopover])
      useEffect(() => {
        if (!open) return undefined
        const onPointerDown = (event) => {
          if (_optionalChain([trigger, 'access', _9 => _9.current, 'optionalAccess', _10 => _10.contains, 'call', _11 => _11(event.target)]) || _optionalChain([panel, 'access', _12 => _12.current, 'optionalAccess', _13 => _13.contains, 'call', _14 => _14(event.target)])) return
          setOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          setOpen(false)
          _optionalChain([trigger, 'access', _15 => _15.current, 'optionalAccess', _16 => _16.focus, 'call', _17 => _17()])
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [open])
      const closePopover = useCallback(() => {
        setOpen(false)
        _optionalChain([trigger, 'access', _18 => _18.current, 'optionalAccess', _19 => _19.focus, 'call', _20 => _20()])
      }, [])
      const togglePopover = useCallback(() => {
        if (open) {
          setOpen(false)
          return
        }
        placePopover()
        setOpen(true)
      }, [open, placePopover])

      const { status, data, error } = state
      const display = data ? formatMoney(data) : status === 'error' ? '—' : '…'
      const label = `${t('balance')} ${display}`
      const errorText = status === 'error' && error && error !== 'not-configured' ? t(_nullishCoalesce(ERROR_KEYS[error], () => ( 'networkFailed'))) : ''
      const triggerButton = h('button', {
        ref: trigger,
        type: 'button',
        className: 'newapi-balance-dock',
        'data-newapi-balance': '',
        'aria-label': label,
        'aria-haspopup': 'dialog',
        'aria-expanded': open ? 'true' : 'false',
        onClick: togglePopover,
      }, h(BalanceIcon), h('span', { className: 'newapi-balance-value', 'aria-live': 'polite' }, display))
      const popover = open && position ? createPortal(h('div', {
        ref: panel,
        className: 'newapi-popover',
        role: 'dialog',
        'aria-label': t('configTitle'),
        'data-newapi-config': '',
        style: { left: position.left, top: position.top, bottom: position.bottom, width: position.width, maxHeight: position.maxHeight },
      },
      h('div', { className: 'newapi-popover-header' },
        h('div', null,
          h('p', { className: 'newapi-popover-title' }, t('configTitle')),
          h('div', { className: 'newapi-popover-balance' },
            h(BalanceIcon),
            h('span', null, display),
            errorText ? h('p', { className: 'newapi-popover-balance-error', role: 'status' }, errorText) : null,
          ),
        ),
        h('div', { className: 'newapi-popover-actions' },
          h('button', {
            type: 'button', className: 'newapi-icon-button', 'data-newapi-refresh': '',
            'data-spinning': busy ? 'true' : undefined, disabled: busy,
            'aria-label': t('refreshBalance'), onClick: () => { void refresh() },
          }, h(RefreshIcon)),
          h('button', {
            type: 'button', className: 'newapi-icon-button', 'data-newapi-close': '',
            'aria-label': t('closeConfig'), onClick: closePopover,
          }, h(CloseIcon)),
        ),
      ),
      h(SettingsForm, { t, embedded: true }),
      ), document.body) : null
      return h(React.Fragment, null, triggerButton, popover)
    }

    function SettingsForm({ t, embedded = false }) {
      const [values, setValues] = useState({ siteUrl: '', userId: '', accessToken: '' })
      const [hasSavedToken, setHasSavedToken] = useState(false)
      const [maskedToken, setMaskedToken] = useState('')
      const [load, setLoad] = useState('loading')
      const [errors, setErrors] = useState({})
      const [notice, setNotice] = useState({ text: '', error: false })
      const [saving, setSaving] = useState(false)
      const alive = useRef(true)
      const siteId = useId()
      const userIdInputId = useId()
      const tokenId = useId()

      useEffect(() => {
        alive.current = true
        const controller = new AbortController()
        fetch(CONFIG, { cache: 'no-store', credentials: 'same-origin', headers: { Accept: 'application/json' }, signal: controller.signal })
          .then(response => { if (!response.ok) throw new Error(`HTTP ${response.status}`); return response.json() })
          .then(result => {
            if (!alive.current) return
            if (!_optionalChain([result, 'optionalAccess', _21 => _21.ok])) throw new Error('configuration unavailable')
            setValues({ siteUrl: _nullishCoalesce(result.siteUrl, () => ( '')), userId: _nullishCoalesce(result.userId, () => ( '')), accessToken: '' })
            setHasSavedToken(result.hasAccessToken === true)
            setMaskedToken(typeof result.maskedAccessToken === 'string' ? result.maskedAccessToken : '')
            setLoad('ready')
          })
          .catch(() => { if (alive.current) setLoad('failed') })
        return () => { alive.current = false; controller.abort() }
      }, [])

      const update = (field) => (event) => {
        const value = event.target.value
        setValues(old => ({ ...old, [field]: value }))
        setErrors(old => {
          if (!old[field]) return old
          const next = { ...old }
          delete next[field]
          return next
        })
        if (notice.text) setNotice({ text: '', error: false })
      }

      async function submit(event) {
        event.preventDefault()
        if (saving) return
        const site = validateSite(values.siteUrl)
        const userId = validateUserId(values.userId)
        const accessToken = values.accessToken.trim()
        const nextErrors = {}
        if (!site) nextErrors.siteUrl = t('siteInvalid')
        if (!userId) nextErrors.userId = t('userIdInvalid')
        if (!accessToken && !hasSavedToken) nextErrors.accessToken = t('tokenRequired')
        else if (accessToken && /\s/.test(accessToken)) nextErrors.accessToken = t('tokenInvalid')
        setErrors(nextErrors)
        if (Object.keys(nextErrors).length > 0) return
        setSaving(true)
        setNotice({ text: '', error: false })
        const controller = new AbortController()
        const timeout = setTimeout(() => controller.abort(), 12000)
        try {
          const response = await fetch(CONFIG, {
            method: 'POST',
            cache: 'no-store',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ siteUrl: site, userId, accessToken }),
            signal: controller.signal,
          })
          let result = null
          try { result = await response.json() } catch (e3) {}
          if (!response.ok || !_optionalChain([result, 'optionalAccess', _22 => _22.ok])) {
            const key = _nullishCoalesce(ERROR_KEYS[_optionalChain([result, 'optionalAccess', _23 => _23.error])], () => ( 'saveFailed'))
            if (_optionalChain([result, 'optionalAccess', _24 => _24.error]) === 'invalid-site') setErrors({ siteUrl: t(key) })
            else if (_optionalChain([result, 'optionalAccess', _25 => _25.error]) === 'invalid-user-id') setErrors({ userId: t(key) })
            else if (_optionalChain([result, 'optionalAccess', _26 => _26.error]) === 'missing-token' || _optionalChain([result, 'optionalAccess', _27 => _27.error]) === 'invalid-token') setErrors({ accessToken: t(key) })
            else setNotice({ text: t(key), error: true })
            return
          }
          if (!alive.current) return
          setHasSavedToken(result.hasAccessToken === true)
          setMaskedToken(typeof result.maskedAccessToken === 'string' ? result.maskedAccessToken : '')
          setValues({ siteUrl: result.siteUrl, userId: result.userId, accessToken: '' })
          setNotice({ text: t('saved'), error: false })
          window.dispatchEvent(new Event(CHANGED))
          // Check the entered credentials once, giving field-specific feedback.
          try {
            const probe = await fetch(API, { cache: 'no-store', credentials: 'same-origin', signal: controller.signal })
            const reading = await probe.json()
            if (!alive.current) return
            if (_optionalChain([reading, 'optionalAccess', _28 => _28.ok])) setNotice({ text: embedded ? t('saved') : `${t('saved')} ${t('currentBalance')}${formatMoney(reading)}`, error: false })
            else setNotice({ text: `${t('saved')} ${t(_nullishCoalesce(ERROR_KEYS[_optionalChain([reading, 'optionalAccess', _29 => _29.error])], () => ( 'networkFailed')))}`, error: true })
          } catch (e4) {
            if (alive.current) setNotice({ text: t('savedUnverified'), error: true })
          }
        } catch (e5) {
          if (alive.current) setNotice({ text: t('saveFailed'), error: true })
        } finally {
          clearTimeout(timeout)
          if (alive.current) setSaving(false)
        }
      }

      if (load === 'loading') return h('p', { className: 'newapi-settings-lead' }, t('loadingSettings'))
      if (load === 'failed') return h('p', { className: 'newapi-settings-error', role: 'alert' }, t('loadFailed'))

      const field = (id, fieldName, label, hint, props = {}, extra = null) => {
        const error = errors[fieldName]
        return h('div', { className: 'newapi-settings-field', key: fieldName },
          h('label', { htmlFor: id }, label),
          h('input', {
            id, name: fieldName, value: values[fieldName], disabled: saving, spellCheck: false,
            'aria-invalid': error ? 'true' : undefined,
            'aria-describedby': `${id}-hint${error ? ` ${id}-error` : ''}`,
            onChange: update(fieldName), ...props,
          }),
          extra,
          h('p', { className: 'newapi-settings-hint', id: `${id}-hint` }, hint),
          error ? h('p', { className: 'newapi-settings-error', id: `${id}-error`, role: 'alert' }, error) : null,
        )
      }

      return h('form', { className: 'newapi-settings', onSubmit: submit, noValidate: true },
        h('p', { className: 'newapi-settings-lead' }, t('settingsIntro')),
        field(siteId, 'siteUrl', t('siteUrl'), t('siteUrlHint'), { type: 'url', inputMode: 'url', placeholder: 'https://newapi.example.com', autoComplete: 'url' }),
        field(userIdInputId, 'userId', t('userId'), t('userIdHint'), { type: 'text', inputMode: 'numeric', placeholder: '12345', autoComplete: 'off' }),
        field(tokenId, 'accessToken', t('accessToken'), t('accessTokenHint'), { type: 'password', placeholder: hasSavedToken ? t('tokenSavedPlaceholder') : t('tokenPlaceholder'), autoComplete: 'new-password' },
          maskedToken ? h('p', { className: 'newapi-token-mask', 'data-newapi-masked-token': '' },
            h('span', null, t('savedTokenLabel')),
            h('code', null, maskedToken),
          ) : null),
        h('div', { className: 'newapi-settings-footer' },
          h('button', { className: 'newapi-settings-save', type: 'submit', disabled: saving }, saving ? t('saving') : t('save')),
          notice.text ? h('p', { className: 'newapi-settings-notice', role: 'status', 'data-tone': notice.error ? 'error' : 'ok' }, notice.text) : null,
        ),
      )
    }

    function SettingsPanel({ view, t }) {
      if (view === 'summary') return t('settingsSummary')
      return h(SettingsForm, { t })
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        if (typeof document === 'undefined') return
        const style = document.createElement('style')
        style.id = 'newapi-balance-style'
        style.textContent = css
        document.head.append(style)
        ctx.effect(() => () => style.remove())
        const disposeLocale = ctx.locale.register('newapiBalance', {
          en: {
            balance: 'New API balance',
            configTitle: 'New API settings',
            refreshBalance: 'Refresh balance',
            closeConfig: 'Close settings',
            savedTokenLabel: 'Saved token:',
            settingsSummary: 'New API site, user ID, and access token',
            settingsIntro: 'Enter your New API account details. The full access token is sent only to this local DSH host; after saving, only its masked preview is shown.',
            siteUrl: 'Site URL',
            siteUrlHint: 'Root address of your New API site, for example https://newapi.example.com. Use HTTPS for remote sites.',
            siteInvalid: 'Enter a valid New API site address. Use HTTPS unless the site is localhost.',
            userId: 'Numeric user ID',
            userIdHint: 'Your New-Api-User number from New API account details. This is not your login name, email, or model API key.',
            userIdInvalid: 'Enter the numeric New API user ID (a positive whole number), not your login name or email.',
            accessToken: 'Access token',
            accessTokenHint: 'A personal Access Token from New API settings, not a sk- model API key. Leave blank to keep the saved token, or enter a new one to replace it.',
            tokenPlaceholder: 'Paste your New API access token',
            tokenSavedPlaceholder: 'Leave blank to keep it, or enter a new token',
            tokenRequired: 'Enter your New API access token.',
            tokenInvalid: 'The access token must not contain whitespace.',
            save: 'Save',
            saving: 'Saving…',
            saved: 'Saved.',
            savedUnverified: 'Saved, but the balance could not be checked yet. Check the site address and network.',
            loadingSettings: 'Loading New API settings…',
            loadFailed: 'Could not load New API settings. Refresh the page and try again.',
            saveFailed: 'Could not save New API settings. Try again.',
            authFailed: 'The site rejected the user ID or access token. Check that both belong to the same account.',
            wrongSite: 'The site did not return the New API account endpoint. Check the site URL.',
            unsupported: 'The site responded, but not with a supported New API balance format.',
            networkFailed: 'Could not read the balance. Check the site URL and network.',
            currentBalance: 'Current balance: ',
          },
          zh: {
            balance: 'New API 余额',
            configTitle: 'New API 设置',
            refreshBalance: '刷新余额',
            closeConfig: '关闭设置',
            savedTokenLabel: '已保存：',
            settingsSummary: 'New API 站点、用户 ID 与访问令牌',
            settingsIntro: '填写你的 New API 账户信息。完整访问令牌只提交给本机 DSH，保存后只显示中间用星号遮挡的预览。',
            siteUrl: '站点地址',
            siteUrlHint: 'New API 站点根地址，例如 https://newapi.example.com。非本机地址必须使用 HTTPS。',
            siteInvalid: '请输入有效的 New API 站点地址。非 localhost 地址必须使用 HTTPS。',
            userId: '数字用户 ID',
            userIdHint: 'New API 账户信息中的 New-Api-User 数字编号。不是登录用户名、邮箱或模型 API Key。',
            userIdInvalid: '请输入纯数字的 New API 用户 ID，不是登录用户名或邮箱。',
            accessToken: '访问令牌（Access Token）',
            accessTokenHint: '在 New API 个人设置中生成的访问令牌，不是 sk- 开头的模型 API Key。留空表示保留已保存的令牌；输入新令牌可替换。',
            tokenPlaceholder: '粘贴 New API 访问令牌',
            tokenSavedPlaceholder: '留空保持不变，或输入新令牌替换',
            tokenRequired: '请填写 New API 访问令牌。',
            tokenInvalid: '访问令牌不能包含空白字符。',
            save: '保存并验证',
            saving: '正在保存…',
            saved: '已保存。',
            savedUnverified: '已保存，但暂时无法验证余额。请检查站点地址或网络。',
            loadingSettings: '正在读取 New API 设置…',
            loadFailed: '无法读取 New API 设置。请刷新页面后重试。',
            saveFailed: '保存 New API 设置失败，请重试。',
            authFailed: '站点拒绝了该用户 ID 或访问令牌，请检查两者是否属于同一账户。',
            wrongSite: '该站点没有返回 New API 的账户接口，请检查站点地址。',
            unsupported: '站点已响应，但不是受支持的 New API 余额格式。',
            networkFailed: '无法读取余额，请检查站点地址和网络。',
            currentBalance: '当前余额：',
          },
        })
        ctx.effect(() => () => disposeLocale())
        const unregisterBalance = ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'newapi-balance',
          order: 2,
          locale: 'newapiBalance',
        }, Balance))
        ctx.effect(() => () => _optionalChain([unregisterBalance, 'optionalCall', _30 => _30()]))
        const unregisterSettings = ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
          name: 'plugins.row.config',
          key: 'dsh-newapi-balance#newapi-balance',
          locale: 'newapiBalance',
        }, SettingsPanel))
        ctx.effect(() => () => _optionalChain([unregisterSettings, 'optionalCall', _31 => _31()]))
      },
    }
  },
})
