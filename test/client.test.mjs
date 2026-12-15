import { test } from 'node:test'
import assert from 'node:assert/strict'

function findByType(node, type, predicate = () => true) {
  if (node === null || node === undefined || typeof node === 'string') return undefined
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findByType(child, type, predicate)
      if (found !== undefined) return found
    }
    return undefined
  }
  if (node.type === type && predicate(node)) return node
  return findByType(node.children, type, predicate)
}

function textOf(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  return textOf(node.children)
}

test('the Client half registers a right-click session row, a workspace menu, an icon, and a dialog', async () => {
  let loaded
  globalThis.window = {
    __ModuleLoader__: {
      load(module) {
        loaded = module
      },
    },
  }
  await import('../client.js')
  assert.equal(loaded.id, 'dsh-delete-center')

  const React = {
    Fragment: 'Fragment',
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState: (initial) => [initial, () => {}],
    useEffect: () => {},
    useRef: (initial) => ({ current: initial }),
    useSyncExternalStore: () => null,
  }
  const plugin = loaded.factory((name) => {
    if (name === 'react') return React
    throw new Error(`unexpected require: ${name}`)
  })

  const dictionaries = {}
  let language = 'zh'
  const locale = {
    register(namespace, dictionary) {
      dictionaries[namespace] = dictionary
      return () => {}
    },
    bind(namespace) {
      return (key, params) => {
        const template = dictionaries[namespace]?.[language]?.[key] ?? key
        if (params === undefined) return template
        return template.replace(/\{(\w+)\}/g, (_, name) => (params[name] ?? `{${name}}`))
      }
    },
    subscribe: () => () => {},
    getSnapshot: () => language,
  }
  const slotRegistrations = []
  const slots = {
    inject(_name, callback) {
      return callback()
    },
    register(options, component) {
      slotRegistrations.push({ options, component })
      return () => {}
    },
  }
  const menuContributions = []
  const notifications = []
  const contextMenus = {
    register(contribution) {
      menuContributions.push(contribution)
      return () => {}
    },
    notify(text, success) {
      notifications.push({ text, success })
    },
  }
  const effects = []
  const ctx = {
    slots,
    locale,
    contextMenus,
    effect(callback, label) {
      const disposer = callback()
      effects.push({ label, disposer })
      return disposer
    },
  }

  assert.deepEqual(plugin.inject, ['slots', 'locale', 'contextMenus'])
  plugin.apply(ctx)

  assert.deepEqual(Object.keys(dictionaries['dsh-delete-center']).sort(), ['en', 'zh'])
  const dictionary = dictionaries['dsh-delete-center']
  assert.deepEqual(Object.keys(dictionary.zh).sort(), Object.keys(dictionary.en).sort())

  assert.equal(menuContributions.length, 1)
  const workspace = menuContributions[0]
  assert.equal(workspace.id, 'delete-center.workspace.delete')
  assert.equal(workspace.target, 'workspace')
  assert.equal(workspace.order, 350)
  assert.deepEqual(workspace.observe(), [locale])

  const overlay = slotRegistrations.find((entry) => entry.options.name === 'shell.overlay')
  const icon = slotRegistrations.find((entry) => entry.options.name === 'contextMenu.icon')
  const sessionMenu = slotRegistrations.find((entry) => entry.options.name === 'sidebar.workspaces.session.menu.item')
  assert.equal(overlay.options.id, 'delete-center.dialog')
  assert.equal(overlay.options.order, 1000)
  assert.equal(overlay.options.locale, 'dsh-delete-center')
  assert.equal(typeof overlay.component, 'function')
  assert.equal(icon.options.key, 'delete-center.trash')
  assert.equal(typeof icon.component, 'function')
  assert.equal(sessionMenu.options.id, 'delete-center.session-menu.delete')
  assert.equal(sessionMenu.options.order, 500)
  assert.equal(sessionMenu.options.locale, 'dsh-delete-center')
  assert.equal(typeof sessionMenu.component, 'function')

  const injected = overlay.options.inject()
  assert.equal(typeof injected.t, 'function')
  assert.equal(typeof injected.store.get, 'function')
  assert.equal(injected.store.get(), null)

  const sessionInjected = sessionMenu.options.inject()
  assert.equal(typeof sessionInjected.t, 'function')
  assert.equal(sessionInjected.store, injected.store)

  let menuOpen = true
  const menuWrites = []
  const rowElement = sessionMenu.component({
    sessionId: 'session-1',
    displayTitle: 'Example session',
    useMenuOpenState: () => [menuOpen, (open) => {
      menuOpen = open
      menuWrites.push(open)
    }],
    t: sessionInjected.t,
    store: sessionInjected.store,
  })
  const rowButton = findByType(rowElement, 'button', (node) => node.props.role === 'menuitem')
  assert.ok(rowButton, 'the session menu row is a menuitem button')
  assert.match(textOf(rowElement), /永久删除会话…/)
  rowButton.props.onClick()
  assert.equal(menuOpen, false)
  assert.deepEqual(menuWrites, [false])
  assert.deepEqual(injected.store.get(), {
    kind: 'session',
    id: 'session-1',
    title: 'Example session',
    token: 1,
  })
  injected.store.close()
  assert.equal(injected.store.get(), null)

  language = 'en'
  const workspaceActions = await workspace.resolve({
    workspaceId: 'workspace-1',
    path: 'D:\\project\\example',
    displayTitle: 'Example',
  }, new AbortController().signal)
  assert.equal(workspaceActions.length, 1)
  assert.equal(workspaceActions[0].label, 'Delete workspace and sessions permanently…')
  assert.equal(workspaceActions[0].danger, true)
  assert.equal(workspaceActions[0].icon.key, 'delete-center.trash')
  workspaceActions[0].run()
  assert.deepEqual(injected.store.get(), {
    kind: 'workspace',
    id: 'workspace-1',
    title: 'Example',
    path: 'D:\\project\\example',
    token: 2,
  })

  assert.equal(injected.t('toast.workspaceDeleted', { count: '2' }), 'Workspace and 2 session histories deleted')
  injected.notify('deleted', true)
  assert.deepEqual(notifications, [{ text: 'deleted', success: true }])
})
