window.__ModuleLoader__.load({
  id: 'dsh-delete-center',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Locale namespace owned by this package. */
    const NS = 'dsh-delete-center'
    /** Host route root registered by the Host half. */
    const API = '/delete-center'
    /** Header every write request must carry; the Host refuses it otherwise. */
    const WRITE_HEADER = 'x-dsh-delete-center'
    /** Context-menu icon key registered by this package. */
    const ICON_KEY = 'delete-center.trash'

    const zh = {
      'menu.session.delete': '永久删除会话…',
      'menu.workspace.delete': '永久删除工作区及会话…',
      'dialog.title.session': '永久删除会话',
      'dialog.title.workspace': '永久删除工作区及会话',
      'dialog.desc': '此操作不可恢复，请确认目标后继续。',
      untitled: '未命名会话',
      currentSession: '当前会话',
      'confirm.session': '永久删除会话',
      'confirm.workspace': '永久删除工作区及会话',
      cancel: '取消',
      close: '关闭',
      working: '处理中…',
      'busy.session': '正在停止并删除会话…',
      'busy.workspace': '正在删除工作区及其会话…',
      'body.session': '停止该会话正在运行的工作，并删除它的历史记录。',
      'body.sessionScope': '只删除这一个会话，不会删除它的分支或子会话。',
      'body.sessionLive': '若会话正在运行，会先停止当前回合以及关联的后台任务；当前应用重启后才能完全清除它的内存状态。',
      'body.workspace': '删除工作区登记，以及它名下的全部会话历史记录。',
      'body.workspaceScope': '工作区文件夹和项目文件不会被删除；需要清理文件夹时请手动处理。',
      'body.workspaceFolder': '运行中的会话会先被停止；当前应用重启后才能完全清除已删除会话的内存状态。',
      error: '删除失败：{message}',
      'error.sessionNotFound': '会话已不存在，可能已被删除。',
      'error.workspaceNotFound': '工作区已不存在，可能已被删除。',
      'error.sessionStillActive': '会话没有在等待时间内停止，请稍后重试。',
      'error.unsupportedStorage': '当前会话存储后端不支持文件删除（只支持 JSONL 会话存储）。',
      'error.unexpectedSessionPath': '会话日志目录校验失败，没有删除文件。',
      'error.badRequest': '请求参数不完整。',
      'error.workspacePartial': '已永久删除 {count} 个会话，但删除会话 {sessionId} 时失败：{message}。工作区登记仍保留，可以重试。',
      'error.workspaceRemovalPartial': '已永久删除全部 {count} 个会话，但移除工作区登记失败：{message}。',
      'error.localOnly': '删除只能从本机页面发起。',
      'toast.sessionDeleted': '已删除会话记录',
      'toast.workspaceDeleted': '已删除工作区及 {count} 个会话记录',
    }

    const en = {
      'menu.session.delete': 'Delete session permanently…',
      'menu.workspace.delete': 'Delete workspace and sessions permanently…',
      'dialog.title.session': 'Delete session permanently',
      'dialog.title.workspace': 'Delete workspace and sessions permanently',
      'dialog.desc': 'This cannot be undone. Confirm the target to continue.',
      untitled: 'Untitled session',
      currentSession: 'Current session',
      'confirm.session': 'Delete session permanently',
      'confirm.workspace': 'Delete workspace and sessions permanently',
      cancel: 'Cancel',
      close: 'Close',
      working: 'Working…',
      'busy.session': 'Stopping and deleting the session…',
      'busy.workspace': 'Deleting the workspace and its sessions…',
      'body.session': 'Stops any work running in the session and deletes its history.',
      'body.sessionScope': 'Deletes only this session, not its forks or child sessions.',
      'body.sessionLive': 'If the session is running, its current turn and related background work are stopped first; its in-memory state is fully cleared only after the app restarts.',
      'body.workspace': 'Removes the workspace registration and deletes the history of every session it lists.',
      'body.workspaceScope': 'The workspace folder and project files are kept. Delete the folder yourself if you need to.',
      'body.workspaceFolder': 'Running sessions are stopped first; their in-memory state is fully cleared only after the app restarts.',
      error: 'Deletion failed: {message}',
      'error.sessionNotFound': 'The session no longer exists. It may already have been deleted.',
      'error.workspaceNotFound': 'The workspace no longer exists. It may already have been deleted.',
      'error.sessionStillActive': 'The session did not stop in time. Try again in a moment.',
      'error.unsupportedStorage': 'This session storage backend cannot be deleted here; only JSONL session storage is supported.',
      'error.unexpectedSessionPath': 'The session log directory failed its ownership check, so no files were deleted.',
      'error.badRequest': 'The request is incomplete.',
      'error.workspacePartial': '{count} session histories were permanently deleted, but deleting session {sessionId} failed: {message}. The workspace remains and you can retry.',
      'error.workspaceRemovalPartial': 'All {count} session histories were permanently deleted, but removing the workspace registration failed: {message}.',
      'error.localOnly': 'Deletion is available only from the local page.',
      'toast.sessionDeleted': 'Session history deleted',
      'toast.workspaceDeleted': 'Workspace and {count} session histories deleted',
    }

    const ERROR_KEYS = {
      'session-not-found': 'error.sessionNotFound',
      'workspace-not-found': 'error.workspaceNotFound',
      'session-still-active': 'error.sessionStillActive',
      'unsupported-storage': 'error.unsupportedStorage',
      'unexpected-session-path': 'error.unexpectedSessionPath',
      'bad-request': 'error.badRequest',
      'loopback-only': 'error.localOnly',
      'missing-write-header': 'error.localOnly',
      'cross-origin': 'error.localOnly',
      'content-type': 'error.localOnly',
    }

    /** The write routes accept loopback pages only; hide the actions elsewhere. */
    function isLocalPage() {
      try {
        const hostname = window.location?.hostname
        return hostname === '127.0.0.1' || hostname === 'localhost'
          || hostname === '::1' || hostname === '[::1]'
      } catch {
        return false
      }
    }

    /**
     * Turn an error response into one localized message without losing the
     * partial-delete counts the Host reports.
     * @param {any} payload - parsed JSON body, or null.
     * @param {number} status - HTTP status for the generic fallback.
     * @param {(key: string, params?: Record<string, string>) => string} t - locale lookup.
     * @returns {string} localized error text.
     */
    function errorText(payload, status, t) {
      const body = payload !== null && typeof payload === 'object' ? payload : {}
      const code = typeof body.error === 'string' ? body.error : ''
      const details = body.details !== null && typeof body.details === 'object' ? body.details : {}
      if (code === 'workspace-delete-partial') {
        const count = Array.isArray(details.deletedSessionIds) ? details.deletedSessionIds.length : 0
        const detail = typeof details.detail === 'string' && details.detail !== ''
          ? details.detail
          : (typeof body.message === 'string' && body.message !== '' ? body.message : `HTTP ${status}`)
        const key = details.failedAt === 'workspace-removal'
          ? 'error.workspaceRemovalPartial'
          : 'error.workspacePartial'
        const sessionId = typeof details.failedSessionId === 'string' ? details.failedSessionId : ''
        return t(key, { count: String(count), message: detail, sessionId })
      }
      const key = ERROR_KEYS[code]
      if (key !== undefined) return t(key)
      const message = typeof body.message === 'string' && body.message !== ''
        ? body.message
        : `HTTP ${status}`
      return t('error', { message })
    }

    const CSS = `
      .dsc-root {
        position: fixed;
        inset: 0;
        z-index: 1000;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: max(24px, var(--dsh-frame-overlay-top, 24px)) 24px;
        pointer-events: auto;
        color: var(--dsw-alias-label-primary);
      }
      .dsc-mask {
        position: absolute;
        inset: var(--dsh-frame-chrome-top, 0px) 0 0;
        background: var(--dsw-alias-bg-mask-1, color-mix(in srgb, var(--dsw-alias-label-primary) 35%, transparent));
        backdrop-filter: var(--dsw-mask-blur, blur(4px));
      }
      .dsc-dialog {
        box-sizing: border-box;
        position: relative;
        z-index: 1;
        display: flex;
        flex-direction: column;
        gap: 14px;
        width: min(420px, 100%);
        max-height: 100%;
        overflow: auto;
        padding: 22px 24px 20px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: var(--dsw-radius-panel, 14px);
        background: var(--dsw-alias-bg-layer-2);
        box-shadow: var(--dsw-elevation-prominent, 0 24px 64px color-mix(in srgb, var(--dsw-alias-label-primary) 24%, transparent));
        outline: none;
      }
      .dsc-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
      }
      .dsc-title {
        margin: 0;
        font-size: 16px;
        line-height: 24px;
        font-weight: 500;
        color: var(--dsw-alias-label-primary);
      }
      .dsc-close {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        padding: 0;
        border: none;
        border-radius: 8px;
        background: transparent;
        color: var(--dsw-alias-label-secondary);
        cursor: pointer;
      }
      .dsc-close:hover {
        background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
      }
      .dsc-desc {
        margin: 0;
        font-size: 14px;
        line-height: 22px;
        color: var(--dsw-alias-label-secondary);
      }
      .dsc-target {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
        padding: 10px 12px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 10px;
        background: var(--dsw-alias-bg-layer-1);
      }
      .dsc-targetTitle {
        font-size: 14px;
        line-height: 20px;
        font-weight: 500;
        color: var(--dsw-alias-label-primary);
        overflow-wrap: anywhere;
      }
      .dsc-targetMeta {
        font-size: 12px;
        line-height: 18px;
        color: var(--dsw-alias-label-secondary);
        overflow-wrap: anywhere;
      }
      .dsc-points {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin: 0;
        padding-left: 18px;
        font-size: 13px;
        line-height: 20px;
        color: var(--dsw-alias-label-secondary);
      }
      .dsc-status {
        font-size: 13px;
        line-height: 20px;
        color: var(--dsw-alias-brand-primary);
      }
      .dsc-error {
        padding: 8px 10px;
        border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent);
        border-radius: 8px;
        font-size: 13px;
        line-height: 20px;
        color: var(--dsw-alias-state-error-primary);
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
        overflow-wrap: anywhere;
      }
      .dsc-footer {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 8px;
        margin-top: 4px;
      }
      .dsc-btn {
        box-sizing: border-box;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 34px;
        padding: 0 14px;
        border-radius: 8px;
        font: inherit;
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
        background: transparent;
        white-space: nowrap;
      }
      .dsc-btnSecondary {
        border: 1px solid var(--dsw-alias-border-l2);
        color: var(--dsw-alias-label-primary);
      }
      .dsc-btnSecondary:hover {
        background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
      }
      .dsc-btnDanger {
        border: 1px solid var(--dsw-alias-state-error-primary);
        color: var(--dsw-alias-state-error-primary);
      }
      .dsc-btnDanger:hover {
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
      }
      .dsc-close:disabled,
      .dsc-btn:disabled {
        opacity: 0.55;
        cursor: default;
      }
      .dsc-close:focus-visible,
      .dsc-btn:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: 2px;
      }
    `

    const ROW_CSS = `
      .dsc-rowBtn {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        margin: -4px;
        border: none;
        border-radius: var(--dsw-radius-xs, 4px);
        padding: 0;
        background: transparent;
        cursor: pointer;
        color: var(--dsw-alias-label-secondary);
      }
      .dsc-rowBtn > svg {
        width: 14px;
        height: 14px;
      }
      .dsc-rowBtn:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: -2px;
      }
      @media (hover: hover) {
        .dsc-rowBtn:hover {
          color: var(--dsw-alias-state-error-primary);
        }
      }
    `

    /** Small panel state; the overlay, menus, and row button share it. */
    function createDialogStore() {
      let current = null
      let sequence = 0
      const listeners = new Set()
      const emit = () => {
        for (const listener of [...listeners]) listener()
      }
      return {
        get: () => current,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        open: (target) => {
          current = { ...target, token: ++sequence }
          emit()
        },
        close: () => {
          if (current === null) return
          current = null
          emit()
        },
      }
    }

    function TrashIcon(props) {
      const size = props !== null && typeof props === 'object' && typeof props.size === 'number' ? props.size : 16
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': true,
        focusable: 'false',
      },
      h('path', { d: 'M4 7h16', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }),
      h('path', {
        d: 'M9 7V4.8c0-.99.8-1.8 1.8-1.8h2.4c1 0 1.8.81 1.8 1.8V7',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      }),
      h('path', {
        d: 'M6.5 7l.9 12.2c.08 1.03.93 1.8 1.96 1.8h5.28c1.03 0 1.88-.77 1.96-1.8L17.5 7',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      }),
      h('path', { d: 'M10 11v6M14 11v6', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }))
    }

    function CloseIcon() {
      return h('svg', {
        width: 14,
        height: 14,
        viewBox: '0 0 14 14',
        fill: 'none',
        'aria-hidden': true,
        focusable: 'false',
      },
      h('path', {
        d: 'M3 3l8 8M11 3l-8 8',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
      }))
    }

    function SessionDeleteRowButton({ sessionId, displayTitle, t, store }) {
      if (!isLocalPage()) return null
      return h('button', {
        type: 'button',
        className: 'dsc-rowBtn',
        title: t('dialog.title.session'),
        'aria-label': t('dialog.title.session'),
        onClick: (event) => {
          event.stopPropagation()
          store.open({
            kind: 'session',
            id: String(sessionId),
            title: typeof displayTitle === 'string' ? displayTitle : '',
          })
        },
      }, h(TrashIcon, { size: 14 }))
    }

    function DeleteDialog({ target, t, notify, onClose }) {
      const isSession = target.kind === 'session'
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState(null)
      const busyRef = React.useRef(false)
      const dialogRef = React.useRef(null)
      const cancelRef = React.useRef(null)
      const displayName = isSession
        ? (target.title && target.title.trim() !== ''
            ? target.title
            : (target.fromHeader === true ? t('currentSession') : t('untitled')))
        : (target.title && target.title.trim() !== '' ? target.title : target.path)
      const title = t(isSession ? 'dialog.title.session' : 'dialog.title.workspace')
      const confirmLabel = t(isSession ? 'confirm.session' : 'confirm.workspace')
      const busyLabel = t(isSession ? 'busy.session' : 'busy.workspace')

      React.useEffect(() => {
        const previous = document.activeElement
        cancelRef.current?.focus()
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            if (!busyRef.current) onClose()
            return
          }
          if (event.key !== 'Tab') return
          const container = dialogRef.current
          if (container === null) return
          const nodes = container.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          )
          event.stopPropagation()
          if (nodes.length === 0) {
            event.preventDefault()
            container.focus()
            return
          }
          const first = nodes[0]
          const last = nodes[nodes.length - 1]
          const active = document.activeElement
          const inside = active !== null && active !== container && container.contains(active)
          if (!inside) {
            event.preventDefault()
            ;(event.shiftKey ? last : first).focus()
          } else if (event.shiftKey && active === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && active === last) {
            event.preventDefault()
            first.focus()
          }
        }
        const onFocusIn = (event) => {
          const container = dialogRef.current
          if (container === null || container.contains(event.target)) return
          if (cancelRef.current !== null && !cancelRef.current.disabled) {
            cancelRef.current.focus()
          } else {
            container.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        document.addEventListener('focusin', onFocusIn, true)
        return () => {
          document.removeEventListener('keydown', onKeyDown, true)
          document.removeEventListener('focusin', onFocusIn, true)
          if (previous !== null && previous !== undefined && typeof previous.focus === 'function') {
            try { previous.focus() } catch {}
          }
        }
      }, [onClose])

      const confirm = async () => {
        if (busyRef.current) return
        busyRef.current = true
        setBusy(true)
        setError(null)
        try {
          const response = await fetch(`${API}/${isSession ? 'session' : 'workspace'}`, {
            method: 'POST',
            headers: {
              accept: 'application/json',
              'content-type': 'application/json',
              [WRITE_HEADER]: '1',
            },
            body: JSON.stringify(isSession ? { sessionId: target.id } : { workspaceId: target.id }),
          })
          let payload = null
          try { payload = await response.json() } catch {}
          if (!response.ok) {
            busyRef.current = false
            setBusy(false)
            setError(errorText(payload, response.status, t))
            return
          }
          const count = payload !== null && typeof payload === 'object'
            && Array.isArray(payload.deletedSessionIds)
            ? payload.deletedSessionIds.length
            : 0
          try {
            notify(isSession ? t('toast.sessionDeleted') : t('toast.workspaceDeleted', { count: String(count) }), true)
          } catch {
            // A toast failure must not turn a completed deletion into an error.
          }
          onClose()
        } catch (reason) {
          busyRef.current = false
          setBusy(false)
          const message = reason instanceof Error ? reason.message : String(reason)
          setError(t('error', { message }))
        }
      }

      return h('div', { className: 'dsc-root', role: 'presentation' },
      h('style', null, CSS),
      h('div', {
        className: 'dsc-mask',
        'aria-hidden': true,
        onClick: () => { if (!busyRef.current) onClose() },
      }),
      h('div', {
        ref: dialogRef,
        className: 'dsc-dialog',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'dsc-title',
        'aria-describedby': 'dsc-desc dsc-target dsc-points',
        'aria-busy': busy ? 'true' : undefined,
        tabIndex: -1,
      },
      h('div', { className: 'dsc-header' },
        h('h2', { id: 'dsc-title', className: 'dsc-title' }, title),
        h('button', {
          type: 'button',
          className: 'dsc-close',
          'aria-label': t('close'),
          disabled: busy,
          onClick: () => { if (!busyRef.current) onClose() },
      }, h(CloseIcon))),
      h('p', { id: 'dsc-desc', className: 'dsc-desc' }, t('dialog.desc')),
      h('div', { id: 'dsc-target', className: 'dsc-target' },
        h('div', { className: 'dsc-targetTitle' }, displayName),
        h('div', { className: 'dsc-targetMeta' }, isSession ? target.id : target.path)),
      h('ul', { id: 'dsc-points', className: 'dsc-points' },
        h('li', null, t(isSession ? 'body.session' : 'body.workspace')),
        h('li', null, t(isSession ? 'body.sessionScope' : 'body.workspaceScope')),
        h('li', null, t(isSession ? 'body.sessionLive' : 'body.workspaceFolder'))),
      busy ? h('div', { className: 'dsc-status', role: 'status' }, busyLabel) : null,
      error === null ? null : h('div', { className: 'dsc-error', role: 'alert' }, error),
      h('div', { className: 'dsc-footer' },
        h('button', {
          ref: cancelRef,
          type: 'button',
          className: 'dsc-btn dsc-btnSecondary',
          disabled: busy,
          onClick: () => { if (!busyRef.current) onClose() },
        }, t('cancel')),
        h('button', {
          type: 'button',
          className: 'dsc-btn dsc-btnDanger',
          disabled: busy,
          onClick: confirm,
        }, busy ? t('working') : confirmLabel))))
    }

    function DialogHost(props) {
      const target = React.useSyncExternalStore(props.store.subscribe, props.store.get, props.store.get)
      return h(React.Fragment, null,
        h('style', null, ROW_CSS),
        target === null ? null : h(DeleteDialog, {
          key: target.token,
          target,
          t: props.t,
          notify: props.notify,
          onClose: props.store.close,
        }))
    }

    return {
      inject: ['slots', 'locale', 'contextMenus'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'delete center: dictionaries')
        const t = ctx.locale.bind(NS)
        const store = createDialogStore()

        const offIcon = ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({
          name: 'contextMenu.icon',
          key: ICON_KEY,
        }, TrashIcon))

        const offOverlay = ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'delete-center.dialog',
          order: 1000,
          locale: NS,
          inject: () => ({
            t,
            store,
            notify: (text, success) => { ctx.contextMenus.notify(text, success) },
          }),
        }, DialogHost))

        const offRow = ctx.slots.inject('sidebar.workspaces.session.row.action', () => ctx.slots.register({
          name: 'sidebar.workspaces.session.row.action',
          id: 'delete-center.delete',
          order: 300,
          locale: NS,
          inject: () => ({ t, store }),
        }, SessionDeleteRowButton))

        ctx.effect(() => () => {
          for (const off of [offRow, offOverlay, offIcon]) {
            if (typeof off !== 'function') continue
            try {
              off()
            } catch {
              // A collapsed slot declaration has already released its row.
            }
          }
        }, 'delete center: release the dialog, icon, and row action')

        ctx.effect(() => ctx.contextMenus.register({
          id: 'delete-center.workspace.delete',
          target: 'workspace',
          order: 350,
          observe: () => [ctx.locale],
          resolve: (target) => {
            if (!isLocalPage()) return []
            return [{
              id: 'delete',
              label: t('menu.workspace.delete'),
              icon: { key: ICON_KEY },
              danger: true,
              separatorBefore: true,
              run: () => {
                store.open({
                  kind: 'workspace',
                  id: String(target.workspaceId),
                  title: typeof target.displayTitle === 'string' ? target.displayTitle : '',
                  path: typeof target.path === 'string' ? target.path : '',
                })
              },
            }]
          },
        }), 'delete center: workspace menu')

        ctx.effect(() => ctx.contextMenus.register({
          id: 'delete-center.session.delete',
          target: 'session',
          order: 650,
          observe: () => [ctx.locale],
          resolve: (target) => {
            if (!isLocalPage()) return []
            return [{
              id: 'delete',
              label: t('menu.session.delete'),
              icon: { key: ICON_KEY },
              danger: true,
              separatorBefore: true,
              afterContent: true,
              run: () => {
                store.open({
                  kind: 'session',
                  id: String(target.sessionId),
                  title: typeof target.displayTitle === 'string' ? target.displayTitle : '',
                })
              },
            }]
          },
        }), 'delete center: session menu')

        ctx.effect(() => ctx.contextMenus.register({
          id: 'delete-center.sessionHeader.delete',
          target: 'sessionHeader',
          order: 300,
          observe: () => [ctx.locale],
          resolve: (target) => {
            if (!isLocalPage()) return []
            return [{
              id: 'delete',
              label: t('menu.session.delete'),
              icon: { key: ICON_KEY },
              danger: true,
              separatorBefore: true,
              run: () => {
                store.open({
                  kind: 'session',
                  id: String(target.sessionId),
                  title: '',
                  fromHeader: true,
                })
              },
            }]
          },
        }), 'delete center: session header menu')
      },
    }
  },
})
