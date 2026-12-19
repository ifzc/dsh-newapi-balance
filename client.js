 function _optionalChain(ops) { let lastAccessLHS = undefined; let value = ops[0]; let i = 1; while (i < ops.length) { const op = ops[i]; const fn = ops[i + 1]; i += 2; if ((op === 'optionalAccess' || op === 'optionalCall') && value == null) { return undefined; } if (op === 'access' || op === 'optionalAccess') { lastAccessLHS = value; value = fn(value); } else if (op === 'call' || op === 'optionalCall') { value = fn((...args) => value.call(lastAccessLHS, ...args)); lastAccessLHS = undefined; } } return value; }window.__ModuleLoader__.load({
  id: '@local/airouter-balance-left',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useRef, useState } = React
    const API = '/plugins/airouter-balance/balance?refresh=1'
    const css = `
      .airouter-balance-dock {
        order: 2;
        box-sizing: border-box;
        display: inline-flex;
        flex: none;
        align-items: center;
        padding: 1px 8px;
        border-radius: var(--dsw-radius-sm);
        color: var(--dsw-alias-label-tertiary);
        font: inherit;
        font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px);
        line-height: calc(20px + var(--dsh-content-font-delta-secondary, 0px));
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
    `
    const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })
    const yuan = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY', minimumFractionDigits: 2, maximumFractionDigits: 2 })
    function Balance({ t, useSessionStatus }) {
      const [state, setState] = useState({ status: 'loading', data: null })
      const active = useRef(true)
      const request = useRef(0)
      const abort = useRef(null)
      const lastAttempt = useRef(0)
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
        lastAttempt.current = Date.now()
        const timeout = setTimeout(() => controller.abort(), 11000)
        let next
        try {
          const response = await fetch(API, { cache: 'no-store', credentials: 'same-origin', signal: controller.signal })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          next = await response.json()
        } catch (e) {
          next = null
        } finally { clearTimeout(timeout) }
        if (!active.current || id !== request.current) return
        if (_optionalChain([next, 'optionalAccess', _4 => _4.ok]) && typeof next.currency === 'string' && Number.isFinite(next.available)) {
          setState({ status: 'ready', data: next })
        } else {
          setState(old => ({ status: 'error', data: old.data }))
        }
      }, [])

      useEffect(() => {
        active.current = true
        void refresh()
        // A low-frequency fallback for balance changes made elsewhere.
        const clock = window.setInterval(() => {
          if (document.visibilityState === 'visible') void refresh()
        }, 300000)
        const onVisible = () => {
          if (document.visibilityState === 'visible' && Date.now() - lastAttempt.current >= 60000) void refresh()
        }
        document.addEventListener('visibilitychange', onVisible)
        return () => {
          active.current = false
          request.current++
          _optionalChain([abort, 'access', _5 => _5.current, 'optionalAccess', _6 => _6.abort, 'call', _7 => _7()])
          window.clearInterval(clock)
          document.removeEventListener('visibilitychange', onVisible)
        }
      }, [refresh])

      useEffect(() => {
        const previous = previousRunning.current
        previousRunning.current = runningCount
        // A completed turn may have consumed balance. Refresh after the busy
        // count falls, not on every streamed token update.
        if (runningCount < previous) void refresh()
      }, [runningCount, refresh])

      const { status, data } = state
      const display = data
        ? (data.currency === 'CNY' ? yuan : dollars).format(data.available)
        : status === 'error' ? '—' : '…'
      return h('span', {
        className: 'airouter-balance-dock',
        'data-airouter-balance': '',
        role: 'status',
        'aria-label': `${t('balance')} ${display}`,
      }, `${t('balance')} ${display}`)
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        if (typeof document === 'undefined') return
        const style = document.createElement('style')
        style.id = 'airouter-balance-dock-style'
        style.textContent = css
        document.head.append(style)
        ctx.effect(() => () => style.remove())
        const disposeLocale = ctx.locale.register('airouterBalance', {
          en: { balance: 'Balance' },
          zh: { balance: '余额' },
        })
        ctx.effect(() => () => disposeLocale())
        const unregister = ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'airouter-balance',
          order: 2,
          locale: 'airouterBalance',
        }, Balance))
        ctx.effect(() => () => _optionalChain([unregister, 'optionalCall', _8 => _8()]))
      },
    }
  },
})
