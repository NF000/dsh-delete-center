import { test } from 'node:test'
import assert from 'node:assert/strict'

test('the Client half registers localized menus, an icon, and a confirmation overlay', async () => {
  let loaded
  globalThis.window = {
    __ModuleLoader__: {
      load(module) {
        loaded = module
      },
    },
    location: {
      hostname: '127.0.0.1',
    },
  }
  await import('../client.js')
  assert.equal(loaded.id, 'dsh-delete-center')

  const React = {
    createElement: () => null,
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

  assert.equal(menuContributions.length, 2)
  const byTarget = Object.fromEntries(menuContributions.map((contribution) => [contribution.target, contribution]))
  assert.equal(byTarget.session.id, 'delete-center.session.delete')
  assert.equal(byTarget.workspace.id, 'delete-center.workspace.delete')
  assert.equal(byTarget.session.order, 650)
  assert.equal(byTarget.workspace.order, 350)
  assert.deepEqual(byTarget.session.observe(), [locale])
  assert.deepEqual(byTarget.workspace.observe(), [locale])

  const overlay = slotRegistrations.find((entry) => entry.options.name === 'shell.overlay')
  const icon = slotRegistrations.find((entry) => entry.options.name === 'contextMenu.icon')
  assert.equal(overlay.options.id, 'delete-center.dialog')
  assert.equal(overlay.options.order, 1000)
  assert.equal(overlay.options.locale, 'dsh-delete-center')
  assert.equal(typeof overlay.component, 'function')
  assert.equal(icon.options.key, 'delete-center.trash')
  assert.equal(typeof icon.component, 'function')

  const injected = overlay.options.inject()
  assert.equal(typeof injected.t, 'function')
  assert.equal(typeof injected.store.get, 'function')
  assert.equal(injected.store.get(), null)

  const signal = new AbortController().signal
  const sessionActions = await byTarget.session.resolve({
    sessionId: 'session-1',
    displayTitle: '',
  }, signal)
  assert.equal(sessionActions.length, 1)
  assert.equal(sessionActions[0].label, '永久删除会话…')
  assert.equal(sessionActions[0].danger, true)
  assert.equal(sessionActions[0].icon.key, 'delete-center.trash')
  assert.equal(sessionActions[0].afterContent, true)
  sessionActions[0].run()
  assert.deepEqual(injected.store.get(), {
    kind: 'session',
    id: 'session-1',
    title: '',
    token: 1,
  })
  injected.store.close()
  assert.equal(injected.store.get(), null)

  language = 'en'
  const sessionEnglish = await byTarget.session.resolve({
    sessionId: 'session-1',
    displayTitle: 'Example',
  }, signal)
  assert.equal(sessionEnglish[0].label, 'Delete session permanently…')

  const workspaceActions = await byTarget.workspace.resolve({
    workspaceId: 'workspace-1',
    path: 'D:\\project\\example',
    displayTitle: 'Example',
  }, signal)
  assert.equal(workspaceActions.length, 1)
  assert.equal(workspaceActions[0].label, 'Delete workspace and sessions permanently…')
  assert.equal(workspaceActions[0].danger, true)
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

  globalThis.window.location.hostname = 'example.com'
  assert.deepEqual(await byTarget.session.resolve({
    sessionId: 'session-1',
    displayTitle: 'Example',
  }, signal), [])
  assert.deepEqual(await byTarget.workspace.resolve({
    workspaceId: 'workspace-1',
    path: 'D:\\project\\example',
    displayTitle: 'Example',
  }, signal), [])
})
