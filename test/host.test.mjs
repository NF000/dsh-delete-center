import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  assertSessionDirectory,
  createHandlers,
  createOperations,
  encodeSegment,
  guard,
  isSessionLogName,
  removeSessionArtifacts,
} from '../index.js'

const testRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '.test-tmp')

async function tempBase(t) {
  await mkdir(testRoot, { recursive: true })
  const base = await mkdtemp(join(testRoot, 'case-'))
  t.after(() => rm(base, { recursive: true, force: true }))
  return base
}

async function sessionLayout(t, id, { includeNotes = false } = {}) {
  const base = await tempBase(t)
  const directory = join(base, '--project--', encodeSegment(id))
  await mkdir(directory, { recursive: true })
  const current = join(directory, 'session.v4.jsonl.zstd')
  await writeFile(current, 'current')
  await writeFile(join(directory, 'session.v3.jsonl'), 'older')
  if (includeNotes) await writeFile(join(directory, 'notes.txt'), 'keep me')
  return { base, directory, current }
}

function fakeServices(workspaceId, sessionIds, locations, { archived = [], pinned = [], live = undefined } = {}) {
  const calls = { detach: [], attach: [], archive: [], unarchive: [], pin: [], workspaceDelete: [] }
  const workspace = {
    id: workspaceId,
    sessionIds: [...sessionIds],
    async detachSession(sessionId) {
      calls.detach.push(sessionId)
      const index = workspace.sessionIds.indexOf(sessionId)
      if (index !== -1) workspace.sessionIds.splice(index, 1)
    },
    async attachSession(sessionId) {
      calls.attach.push(sessionId)
      if (!workspace.sessionIds.includes(sessionId)) workspace.sessionIds.unshift(sessionId)
    },
  }
  const workspaceRegistry = {
    archivedSessionIds: [...archived],
    pinnedSessionIds: [...pinned],
    list: () => [workspace],
    get: (id) => (id === workspaceId ? workspace : undefined),
    async unarchiveSession(sessionId) {
      calls.unarchive.push(sessionId)
      const index = workspaceRegistry.archivedSessionIds.indexOf(sessionId)
      if (index !== -1) workspaceRegistry.archivedSessionIds.splice(index, 1)
    },
    async pinSession(sessionId) {
      calls.pin.push(sessionId)
      if (!workspaceRegistry.pinnedSessionIds.includes(sessionId)) {
        workspaceRegistry.pinnedSessionIds.unshift(sessionId)
      }
    },
  }
  const workspaceController = {
    async archiveSession(request) {
      calls.archive.push(request)
      if (!workspaceRegistry.archivedSessionIds.includes(request.sessionId)) {
        workspaceRegistry.archivedSessionIds.push(request.sessionId)
      }
      const pinnedIndex = workspaceRegistry.pinnedSessionIds.indexOf(request.sessionId)
      if (pinnedIndex !== -1) workspaceRegistry.pinnedSessionIds.splice(pinnedIndex, 1)
    },
    async delete(request) {
      calls.workspaceDelete.push(request)
    },
  }
  const sessionPersistence = {
    async stat(sessionId) {
      const location = locations[sessionId]
      return location === undefined ? undefined : { location }
    },
  }
  const agents = {
    get: () => live,
  }
  return {
    calls,
    workspace,
    workspaceRegistry,
    services: { workspaceController, workspaceRegistry, sessionPersistence, agents },
  }
}

test('encodeSegment escapes path separators and special names', () => {
  assert.equal(encodeSegment('abc-123'), 'abc-123')
  assert.equal(encodeSegment('a/b'), 'a~002Fb')
  assert.equal(encodeSegment('.'), '~002E')
  assert.equal(encodeSegment('..'), '~002E~002E')
})

test('only canonical JSONL generation names count as session logs', () => {
  assert.equal(isSessionLogName('session.jsonl'), true)
  assert.equal(isSessionLogName('session.jsonl.zstd'), true)
  assert.equal(isSessionLogName('session.v4.jsonl.zstd'), true)
  assert.equal(isSessionLogName('session.v12.jsonl'), true)
  assert.equal(isSessionLogName('session.v0.jsonl'), false)
  assert.equal(isSessionLogName('session.lock'), false)
  assert.equal(isSessionLogName('notes.jsonl'), false)
  assert.equal(isSessionLogName('session.v4.jsonl.zstd.tmp'), false)
})

test('session directory validation rejects a mismatched encoded segment', async (t) => {
  const layout = await sessionLayout(t, 'session-a')
  assert.equal(assertSessionDirectory(layout.current, 'session-a'), layout.directory)
  assert.throws(
    () => assertSessionDirectory(layout.current, 'session-b'),
    (error) => error.code === 'unexpected-session-path',
  )
})

test('session artifacts remove all log generations and the empty session directory', async (t) => {
  const layout = await sessionLayout(t, 'session-a')
  assert.equal(await readFile(layout.current, 'utf8'), 'current')

  const removed = await removeSessionArtifacts(layout.current, 'session-a')
  assert.deepEqual(removed, { filesRemoved: 2, directoryRemoved: true })
  await assert.rejects(readFile(layout.current, 'utf8'), { code: 'ENOENT' })
})

test('session artifacts keep unrelated files and their directory', async (t) => {
  const layout = await sessionLayout(t, 'session-a', { includeNotes: true })

  const removed = await removeSessionArtifacts(layout.current, 'session-a')
  assert.deepEqual(removed, { filesRemoved: 2, directoryRemoved: false })
  assert.equal(await readFile(join(layout.directory, 'notes.txt'), 'utf8'), 'keep me')
  await assert.rejects(readFile(layout.current, 'utf8'), { code: 'ENOENT' })
})

test('a symlinked session directory is refused', async (t) => {
  const id = 'session-link'
  const base = await tempBase(t)
  const real = join(base, 'real-session')
  await mkdir(real, { recursive: true })
  await writeFile(join(real, 'session.v4.jsonl.zstd'), 'current')
  const project = join(base, '--project--')
  await mkdir(project, { recursive: true })
  const link = join(project, encodeSegment(id))
  try {
    await symlink(real, link, process.platform === 'win32' ? 'junction' : 'dir')
  } catch (error) {
    t.skip(`symlink creation is unavailable: ${error.code}`)
    return
  }
  await assert.rejects(
    removeSessionArtifacts(join(link, 'session.v4.jsonl.zstd'), id),
    (error) => error.code === 'unexpected-session-path',
  )
})

test('deleting a cold session archives, drains membership, removes logs, and stays hidden', async (t) => {
  const id = 'session-cold'
  const layout = await sessionLayout(t, id)
  const fake = fakeServices('ws-1', [id], { [id]: { kind: 'jsonl', path: layout.current } })
  const operations = createOperations(fake.services)

  const result = await operations.deleteSession(id)
  assert.equal(result.deleted, true)
  assert.equal(result.live, false)
  assert.equal(result.filesRemoved, 2)
  assert.equal(result.directoryRemoved, true)
  assert.deepEqual(fake.calls.archive, [{ sessionId: id, stopActivity: true }])
  assert.deepEqual(fake.calls.detach, [id])
  assert.deepEqual(fake.calls.unarchive, [])
  assert.deepEqual(fake.workspace.sessionIds, [])
  assert.deepEqual(fake.workspaceRegistry.archivedSessionIds, [id])
  await assert.rejects(readFile(layout.current, 'utf8'), { code: 'ENOENT' })
})

test('deleting a live session waits for idle and keeps its archive marker', async (t) => {
  const id = 'session-live'
  const layout = await sessionLayout(t, id)
  let idleWaited = false
  const live = {
    async whenIdle() { idleWaited = true },
  }
  const fake = fakeServices('ws-1', [id], { [id]: { kind: 'jsonl', path: layout.current } }, { live })
  const operations = createOperations(fake.services)

  const result = await operations.deleteSession(id)
  assert.equal(result.live, true)
  assert.equal(idleWaited, true)
  assert.deepEqual(fake.workspaceRegistry.archivedSessionIds, [id])
  assert.deepEqual(fake.calls.unarchive, [])
  await assert.rejects(readFile(layout.current, 'utf8'), { code: 'ENOENT' })
})

test('a failed log removal restores workspace membership and archived state', async (t) => {
  const id = 'session-failure'
  const base = await tempBase(t)
  const wrongDirectory = join(base, 'wrong-dir', 'session.v2.jsonl.zstd')
  await mkdir(dirname(wrongDirectory), { recursive: true })
  await writeFile(wrongDirectory, 'still here')

  const fake = fakeServices(
    'ws-1',
    [id],
    { [id]: { kind: 'jsonl', path: wrongDirectory } },
    { pinned: [id] },
  )
  const operations = createOperations(fake.services)

  await assert.rejects(operations.deleteSession(id), (error) => error.code === 'unexpected-session-path')
  assert.equal(await readFile(wrongDirectory, 'utf8'), 'still here')
  assert.deepEqual(fake.workspace.sessionIds, [id])
  assert.deepEqual(fake.calls.attach, [id])
  assert.deepEqual(fake.workspaceRegistry.archivedSessionIds, [])
  assert.deepEqual(fake.workspaceRegistry.pinnedSessionIds, [id])
})

test('a non-JSONL backend is refused before any workspace mutation', async (t) => {
  const id = 'session-sqlite'
  const fake = fakeServices('ws-1', [id], {
    [id]: { kind: 'sqlite', path: 'whatever' },
  })
  const operations = createOperations(fake.services)

  await assert.rejects(operations.deleteSession(id), (error) => error.code === 'unsupported-storage')
  assert.deepEqual(fake.calls.archive, [])
  assert.deepEqual(fake.calls.detach, [])
})

test('missing sessions are reported directly and can be ignored by a workspace walk', async () => {
  const fake = fakeServices('ws-1', [], {})
  const operations = createOperations(fake.services)

  await assert.rejects(operations.deleteSession('absent'), (error) => error.code === 'session-not-found')
  assert.deepEqual(await operations.deleteSession('absent', { ignoreMissing: true }), {
    deleted: false,
    missing: true,
    sessionId: 'absent',
  })
})

test('deleting a workspace deletes each listed session, then the registration', async (t) => {
  const first = 'session-one'
  const second = 'session-two'
  const firstLayout = await sessionLayout(t, first)
  const secondLayout = await sessionLayout(t, second)
  const fake = fakeServices('ws-1', [first, second], {
    [first]: { kind: 'jsonl', path: firstLayout.current },
    [second]: { kind: 'jsonl', path: secondLayout.current },
  })
  const operations = createOperations(fake.services)

  const result = await operations.deleteWorkspace('ws-1')
  assert.equal(result.deleted, true)
  assert.deepEqual(result.deletedSessionIds, [first, second])
  assert.deepEqual(result.missingSessionIds, [])
  assert.deepEqual(fake.calls.detach, [first, second])
  assert.deepEqual(fake.calls.workspaceDelete, [{ workspaceId: 'ws-1' }])
  assert.deepEqual(fake.workspace.sessionIds, [])
  assert.deepEqual(fake.workspaceRegistry.archivedSessionIds, [first, second])
  await assert.rejects(readFile(firstLayout.current, 'utf8'), { code: 'ENOENT' })
  await assert.rejects(readFile(secondLayout.current, 'utf8'), { code: 'ENOENT' })
})

test('a workspace walk skips members that are already gone', async (t) => {
  const existing = 'session-exists'
  const layout = await sessionLayout(t, existing)
  const fake = fakeServices('ws-1', [existing, 'session-gone'], {
    [existing]: { kind: 'jsonl', path: layout.current },
  })
  const operations = createOperations(fake.services)

  const result = await operations.deleteWorkspace('ws-1')
  assert.deepEqual(result.deletedSessionIds, [existing])
  assert.deepEqual(result.missingSessionIds, ['session-gone'])
  assert.deepEqual(fake.calls.workspaceDelete, [{ workspaceId: 'ws-1' }])
})

test('a failing workspace member reports the sessions already deleted', async (t) => {
  const first = 'session-first'
  const second = 'session-second'
  const firstLayout = await sessionLayout(t, first)
  const base = await tempBase(t)
  const badDirectory = join(base, 'wrong-dir')
  await mkdir(badDirectory, { recursive: true })
  const badLog = join(badDirectory, 'session.v4.jsonl.zstd')
  await writeFile(badLog, 'still here')
  const fake = fakeServices('ws-1', [first, second], {
    [first]: { kind: 'jsonl', path: firstLayout.current },
    [second]: { kind: 'jsonl', path: badLog },
  })
  const operations = createOperations(fake.services)

  await assert.rejects(operations.deleteWorkspace('ws-1'), (error) => {
    assert.equal(error.code, 'workspace-delete-partial')
    assert.deepEqual(error.details.deletedSessionIds, [first])
    assert.equal(error.details.failedSessionId, second)
    assert.equal(error.details.failedAt, undefined)
    return true
  })
  assert.deepEqual(fake.calls.workspaceDelete, [])
  assert.deepEqual(fake.workspace.sessionIds, [second])
  await assert.rejects(readFile(firstLayout.current, 'utf8'), { code: 'ENOENT' })
  assert.equal(await readFile(badLog, 'utf8'), 'still here')
})

test('a failed workspace registration removal reports that all sessions were deleted', async (t) => {
  const id = 'session-only'
  const layout = await sessionLayout(t, id)
  const fake = fakeServices('ws-1', [id], { [id]: { kind: 'jsonl', path: layout.current } })
  fake.services.workspaceController.delete = async () => {
    throw new Error('registration removal denied')
  }
  const operations = createOperations(fake.services)

  await assert.rejects(operations.deleteWorkspace('ws-1'), (error) => {
    assert.equal(error.code, 'workspace-delete-partial')
    assert.deepEqual(error.details.deletedSessionIds, [id])
    assert.equal(error.details.failedSessionId, null)
    assert.equal(error.details.failedAt, 'workspace-removal')
    assert.match(error.details.detail, /registration removal denied/)
    return true
  })
  await assert.rejects(readFile(layout.current, 'utf8'), { code: 'ENOENT' })
  assert.deepEqual(fake.workspaceRegistry.archivedSessionIds, [id])
})

test('the request guard requires loopback, POST, the package header, JSON, and same origin', () => {
  const url = 'http://127.0.0.1:9310/delete-center/session'
  const headers = {
    'content-type': 'application/json',
    origin: 'http://127.0.0.1:9310',
    'x-dsh-delete-center': '1',
  }
  assert.equal(guard(new Request(url, { method: 'POST', headers })), null)
  assert.equal(guard(new Request('http://example.com/delete-center/session', { method: 'POST', headers })), 'loopback-only')
  assert.equal(guard(new Request(url, { method: 'GET', headers })), 'method-not-allowed')
  assert.equal(guard(new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-dsh-delete-center': '0' },
  })), 'missing-write-header')
  assert.equal(guard(new Request(url, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'text/plain' },
  })), 'content-type')
  assert.equal(guard(new Request(url, {
    method: 'POST',
    headers: { ...headers, origin: 'http://localhost:9310' },
  })), 'cross-origin')
})

test('write handlers serialize operations and map input and guard failures', async () => {
  const events = []
  let releaseFirst
  const firstGate = new Promise((resolve) => { releaseFirst = resolve })
  const operations = {
    async deleteSession(sessionId) {
      events.push(`start:${sessionId}`)
      await firstGate
      events.push(`end:${sessionId}`)
      return { deleted: true, sessionId }
    },
    async deleteWorkspace(workspaceId) {
      events.push(`workspace:${workspaceId}`)
      return { deleted: true, workspaceId, deletedSessionIds: [] }
    },
  }
  const handlers = createHandlers(operations)
  const headers = {
    'content-type': 'application/json',
    origin: 'http://127.0.0.1:9310',
    'x-dsh-delete-center': '1',
  }

  const first = handlers.session(new Request('http://127.0.0.1:9310/delete-center/session', {
    method: 'POST',
    headers,
    body: JSON.stringify({ sessionId: 'first' }),
  }))
  const second = handlers.session(new Request('http://127.0.0.1:9310/delete-center/session', {
    method: 'POST',
    headers,
    body: JSON.stringify({ sessionId: 'second' }),
  }))
  await new Promise((resolve) => setTimeout(resolve, 10))
  releaseFirst()
  const [firstResponse, secondResponse] = await Promise.all([first, second])
  assert.equal(firstResponse.status, 200)
  assert.equal(secondResponse.status, 200)
  assert.deepEqual(events, ['start:first', 'end:first', 'start:second', 'end:second'])

  const missing = await handlers.session(new Request('http://127.0.0.1:9310/delete-center/session', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  }))
  assert.equal(missing.status, 400)
  const missingBody = await missing.json()
  assert.equal(missingBody.error, 'missing-sessionId')

  const refused = await handlers.session(new Request('http://example.com/delete-center/session', {
    method: 'POST',
    headers,
    body: JSON.stringify({ sessionId: 'nope' }),
  }))
  assert.equal(refused.status, 403)
  assert.equal((await refused.json()).error, 'loopback-only')
  assert.deepEqual(events, ['start:first', 'end:first', 'start:second', 'end:second'])

  const workspace = await handlers.workspace(new Request('http://127.0.0.1:9310/delete-center/workspace', {
    method: 'POST',
    headers,
    body: JSON.stringify({ workspaceId: 'ws-1' }),
  }))
  assert.equal(workspace.status, 200)
  assert.deepEqual(events.at(-1), 'workspace:ws-1')
})
