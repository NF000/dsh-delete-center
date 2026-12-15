/**
 * Host half of Delete Center for DeepSeek Harness.
 *
 * The shipped Workspace and Session surfaces intentionally keep deletion
 * non-destructive. This package adds the explicitly user-confirmed destructive
 * path:
 *
 *  - Session deletion stops/archives the session, removes its JSONL log
 *    generations from the session-owned directory, and detaches it from every
 *    workspace account.
 *  - Workspace deletion deletes every session the workspace lists, then removes
 *    the workspace registration. Project folders and files are never touched.
 *
 * Only loopback, same-origin POST requests carrying the package header reach
 * the mutations. The two routes share one serial queue so a confirmation click
 * cannot overlap another deletion.
 */
import { lstat, readdir, rmdir, unlink } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join } from 'node:path'

/** Route root owned by this package's Host half. */
export const ROUTE_ROOT = '/delete-center'

/** Header every write request must carry; the Host refuses it otherwise. */
export const WRITE_HEADER = 'x-dsh-delete-center'

/** Largest request body a write route accepts. */
const MAX_BODY_BYTES = 64 * 1024

/** How long one cancelled live session may take to become idle. */
const STOP_WAIT_MS = 10_000

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
}

/** A failure with a stable machine code the write routes can map to HTTP. */
export class DeleteCenterError extends Error {
  /**
   * @param {string} code - stable machine code.
   * @param {string} message - human-readable explanation.
   * @param {Record<string, unknown>} [details] - optional structured partial result.
   */
  constructor(code, message, details) {
    super(message)
    this.name = 'DeleteCenterError'
    this.code = code
    this.details = details
  }
}

/**
 * Read a short message from an unknown failure.
 * @param {unknown} error - the thrown value.
 * @returns {string} the message.
 */
export function messageOf(error) {
  if (error !== null && typeof error === 'object') {
    const message = /** @type {{ message?: unknown }} */ (error).message
    if (typeof message === 'string' && message !== '') return message
  }
  return String(error)
}

/**
 * Encode one Session id as the JSONL backend's safe directory segment.
 * Kept local so this package needs no runtime import from the shipped backend.
 * @param {string} raw - the session id.
 * @returns {string} the escaped single path segment.
 */
export function encodeSegment(raw) {
  if (raw.length === 0) throw new Error('cannot encode an empty path segment')
  if (raw === '.') return '~002E'
  if (raw === '..') return '~002E~002E'
  let out = ''
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i)
    const ch = String.fromCharCode(code)
    if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) {
      out += ch
    } else {
      out += `~${code.toString(16).toUpperCase().padStart(4, '0')}`
    }
  }
  return out
}

/**
 * Whether a file inside one session directory is a committed JSONL generation.
 * @param {string} name - a directory entry name.
 * @returns {boolean} true for `session.jsonl[.zstd]` and `session.vN.jsonl[.zstd]`.
 */
export function isSessionLogName(name) {
  return /^session(?:\.v[1-9]\d*)?\.jsonl(?:\.zstd)?$/.test(name)
}

/**
 * Reject a mutation request that did not come from this loopback page.
 * @param {any} request - Web-Request-shaped request.
 * @returns {string | null} a refusal reason, or null when admitted.
 */
export function guard(request) {
  const url = new URL(request.url)
  if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(url.hostname)) return 'loopback-only'
  if (request.method !== 'POST') return 'method-not-allowed'
  if (request.headers.get(WRITE_HEADER) !== '1') return 'missing-write-header'
  if (!/^application\/json/i.test(request.headers.get('content-type') ?? '')) return 'content-type'
  const origin = request.headers.get('origin')
  if (origin !== null && origin !== `${url.protocol}//${url.host}`) return 'cross-origin'
  return null
}

/**
 * Build one JSON response.
 * @param {number} status - HTTP status.
 * @param {unknown} body - JSON payload.
 * @returns {Response} the response.
 */
function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS })
}

/**
 * Parse a small JSON body without letting malformed input escape as a 500.
 * @param {any} request - Web-Request-shaped request.
 * @returns {Promise<any>} parsed value or null.
 */
async function bodyOf(request) {
  try {
    return await request.json()
  } catch {
    return null
  }
}

/**
 * Verify the session-owned directory a persistence snapshot names.
 *
 * The snapshot comes from the running backend, but deletion still checks the
 * exact encoded session segment and the JSONL project directory shape. A
 * backend that points outside its own layout is refused instead of trusted.
 * @param {string} locationPath - absolute path of a stored session generation.
 * @param {string} sessionId - the session that path must belong to.
 * @returns {string} the verified session directory.
 */
export function assertSessionDirectory(locationPath, sessionId) {
  if (typeof locationPath !== 'string' || !isAbsolute(locationPath)) {
    throw new DeleteCenterError('unexpected-session-path', 'the session log path is not absolute')
  }
  const directory = dirname(locationPath)
  const expected = encodeSegment(sessionId)
  if (basename(directory) !== expected) {
    throw new DeleteCenterError(
      'unexpected-session-path',
      `the session log directory does not belong to session "${sessionId}"`,
    )
  }
  const project = basename(dirname(directory))
  if (project !== '_no-cwd' && !(project.startsWith('--') && project.endsWith('--') && project.length > 4)) {
    throw new DeleteCenterError('unexpected-session-path', 'the session directory has an unexpected parent')
  }
  return directory
}

/**
 * Remove every committed JSONL generation in one verified session directory.
 * The directory itself is removed only when it is empty; unknown session-local
 * files are left in place rather than recursively deleting the directory.
 * @param {string} locationPath - absolute path of one stored session generation.
 * @param {string} sessionId - the session that path must belong to.
 * @returns {Promise<{ filesRemoved: number, directoryRemoved: boolean }>} the outcome.
 */
export async function removeSessionArtifacts(locationPath, sessionId) {
  const directory = assertSessionDirectory(locationPath, sessionId)
  let entries = []
  try {
    const info = await lstat(directory)
    if (!info.isDirectory()) {
      throw new DeleteCenterError('unexpected-session-path', 'the session path is not a real directory')
    }
    entries = await readdir(directory, { withFileTypes: true })
  } catch (error) {
    if (error instanceof DeleteCenterError) throw error
    if (/** @type {NodeJS.ErrnoException} */ (error).code !== 'ENOENT') throw error
  }
  let filesRemoved = 0
  for (const entry of entries) {
    if (!entry.isFile() || !isSessionLogName(entry.name)) continue
    try {
      await unlink(join(directory, entry.name))
      filesRemoved += 1
    } catch (error) {
      if (/** @type {NodeJS.ErrnoException} */ (error).code !== 'ENOENT') throw error
    }
  }
  let directoryRemoved = false
  try {
    await rmdir(directory)
    directoryRemoved = true
  } catch {
    // A lock file, an open handle, or an unrelated session-local file can keep
    // the directory alive. The committed history is already gone.
  }
  return { filesRemoved, directoryRemoved }
}

/**
 * Wait for one promise with a bounded settlement time.
 * @template T
 * @param {Promise<T>} promise - operation to wait for.
 * @param {number} milliseconds - deadline.
 * @param {() => Error} failure - error to reject with on timeout.
 * @returns {Promise<T>} the operation result.
 */
async function withTimeout(promise, milliseconds, failure) {
  let timer
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(failure()), milliseconds)
        timer.unref?.()
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Create the deletion operations against the live Host services.
 * @param {any} services - workspace controller, workspace registry, persistence, agents.
 * @returns {{ deleteSession: (sessionId: string, options?: { ignoreMissing?: boolean }) => Promise<any>, deleteWorkspace: (workspaceId: string) => Promise<any> }} operations.
 */
export function createOperations(services) {
  const { workspaceController, workspaceRegistry, sessionPersistence } = services
  const agents = services.agents
  const agentOf = (/** @type {string} */ sessionId) =>
    agents !== undefined && typeof agents.get === 'function' ? agents.get(sessionId) : undefined

  /**
   * Delete one session's stored history and workspace membership.
   * @param {string} sessionId - the session to delete.
   * @param {{ ignoreMissing?: boolean }} [options] - workspace loops treat an
   * already-gone member as done; a direct request reports it as not found.
   * @returns {Promise<any>} deletion outcome.
   */
  async function deleteSession(sessionId, options = {}) {
    if (typeof sessionId !== 'string' || sessionId.trim() === '') {
      throw new DeleteCenterError('bad-request', 'sessionId is required')
    }
    const initialAgent = agentOf(sessionId)
    let snapshot = await sessionPersistence.stat(sessionId)
    if (snapshot === undefined && initialAgent === undefined) {
      if (options.ignoreMissing === true) return { deleted: false, missing: true, sessionId }
      throw new DeleteCenterError('session-not-found', `Session "${sessionId}" was not found`)
    }
    if (snapshot?.location !== undefined && snapshot.location.kind !== 'jsonl') {
      throw new DeleteCenterError(
        'unsupported-storage',
        `Session "${sessionId}" uses the unsupported "${snapshot.location.kind}" storage backend`,
      )
    }

    const wasArchived = workspaceRegistry.archivedSessionIds.includes(sessionId)
    const wasPinned = workspaceRegistry.pinnedSessionIds.includes(sessionId)
    const memberships = workspaceRegistry.list()
      .filter((/** @type {any} */ workspace) => workspace.sessionIds.includes(sessionId))
      .map((/** @type {any} */ workspace) => workspace.id)

    try {
      // The archive is both the activity gate and the immediate visual hide.
      // stopActivity cancels the session's own turn and asks job, subagent, and
      // reminder providers to stop work owned by it.
      await workspaceController.archiveSession({ sessionId, stopActivity: true })
      const liveAgent = agentOf(sessionId)
      if (liveAgent !== undefined && typeof liveAgent.whenIdle === 'function') {
        await withTimeout(
          liveAgent.whenIdle(),
          STOP_WAIT_MS,
          () => new DeleteCenterError('session-still-active', `Session "${sessionId}" did not stop within ${STOP_WAIT_MS} ms`),
        )
      }

      for (const workspaceId of memberships) {
        const workspace = workspaceRegistry.get(workspaceId)
        if (workspace !== undefined) await workspace.detachSession(sessionId)
      }

      snapshot = await sessionPersistence.stat(sessionId)
      let filesRemoved = 0
      let directoryRemoved = false
      if (snapshot?.location !== undefined) {
        if (snapshot.location.kind !== 'jsonl') {
          throw new DeleteCenterError(
            'unsupported-storage',
            `Session "${sessionId}" uses the unsupported "${snapshot.location.kind}" storage backend`,
          )
        }
        const removed = await removeSessionArtifacts(snapshot.location.path, sessionId)
        filesRemoved = removed.filesRemoved
        directoryRemoved = removed.directoryRemoved
      }

      const live = agentOf(sessionId) !== undefined
      // Keep the archive marker for both live and cold sessions. It is what
      // hides the row from the sidebar immediately; the marker is harmless once
      // the log is gone. A running Agent's in-memory state still needs a DSH
      // restart to clear fully.
      return { deleted: true, sessionId, live, filesRemoved, directoryRemoved }
    } catch (error) {
      // A failed confirmation must not leave the session hidden or detached when
      // the log survived. Restoring is best-effort because the original failure
      // is the useful one.
      for (const workspaceId of memberships) {
        const workspace = workspaceRegistry.get(workspaceId)
        if (workspace !== undefined && !workspace.sessionIds.includes(sessionId)) {
          await workspace.attachSession(sessionId).catch(() => undefined)
        }
      }
      if (!wasArchived) await workspaceRegistry.unarchiveSession(sessionId).catch(() => undefined)
      if (wasPinned) await workspaceRegistry.pinSession(sessionId).catch(() => undefined)
      throw error
    }
  }

  /**
   * Delete a workspace registration and every session it currently lists.
   * The directory and project files are never touched.
   * @param {string} workspaceId - the workspace to delete.
   * @returns {Promise<any>} deletion outcome.
   */
  async function deleteWorkspace(workspaceId) {
    if (typeof workspaceId !== 'string' || workspaceId.trim() === '') {
      throw new DeleteCenterError('bad-request', 'workspaceId is required')
    }
    const workspace = workspaceRegistry.get(workspaceId)
    if (workspace === undefined) {
      throw new DeleteCenterError('workspace-not-found', `Workspace "${workspaceId}" was not found`)
    }
    const sessionIds = [...workspace.sessionIds]
    const deletedSessionIds = []
    const missingSessionIds = []
    let currentSessionId
    try {
      for (const sessionId of sessionIds) {
        currentSessionId = sessionId
        const result = await deleteSession(sessionId, { ignoreMissing: true })
        if (result.missing === true) missingSessionIds.push(sessionId)
        else deletedSessionIds.push(sessionId)
      }
      currentSessionId = undefined
      await workspaceController.delete({ workspaceId })
    } catch (error) {
      const detail = messageOf(error)
      throw new DeleteCenterError(
        'workspace-delete-partial',
        `Workspace "${workspaceId}" deletion stopped: ${detail}`,
        {
          deletedSessionIds,
          missingSessionIds,
          failedSessionId: currentSessionId ?? null,
          ...(currentSessionId === undefined ? { failedAt: 'workspace-removal' } : {}),
          detail,
        },
      )
    }
    return { deleted: true, workspaceId, deletedSessionIds, missingSessionIds }
  }

  return { deleteSession, deleteWorkspace }
}

/**
 * Map one failure to an HTTP response.
 * @param {unknown} error - the thrown failure.
 * @returns {Response} JSON error response.
 */
function failureResponse(error) {
  if (error instanceof DeleteCenterError) {
    const status = error.code === 'session-not-found' || error.code === 'workspace-not-found'
      ? 404
      : error.code === 'session-still-active'
        ? 409
        : error.code === 'bad-request'
          ? 400
          : error.code === 'workspace-delete-partial'
            ? 500
            : 422
    const body = { error: error.code, message: error.message }
    if (error.details !== undefined) body.details = error.details
    return json(status, body)
  }
  return json(500, { error: 'delete-failed', message: messageOf(error) })
}

/**
 * Build the two write handlers over shared operations. The serialized queue
 * makes a workspace deletion and a direct session deletion mutually exclusive.
 * @param {{ deleteSession: Function, deleteWorkspace: Function }} operations - deletion operations.
 * @returns {{ session: (request: any) => Promise<Response>, workspace: (request: any) => Promise<Response> }} route handlers.
 */
export function createHandlers(operations) {
  let tail = Promise.resolve()
  const enqueue = (/** @type {() => Promise<any>} */ operation) => {
    const result = tail.then(operation)
    tail = result.then(() => undefined, () => undefined)
    return result
  }

  /**
   * @param {any} request - Web-Request-shaped request.
   * @param {string} field - expected body field.
   * @returns {Promise<Response>} response.
   */
  const write = (request, field) => (async () => {
    const refusal = guard(request)
    if (refusal !== null) return json(refusal === 'method-not-allowed' ? 405 : 403, { error: refusal })
    const body = await bodyOf(request)
    if (body === null || typeof body !== 'object' || Array.isArray(body)
      || typeof (/** @type {any} */ (body)[field]) !== 'string'
      || (/** @type {any} */ (body)[field]).trim() === '') {
      return json(400, { error: `missing-${field}`, message: `${field} is required` })
    }
    const value = /** @type {string} */ (/** @type {any} */ (body)[field])
    try {
      const outcome = field === 'sessionId'
        ? await enqueue(() => operations.deleteSession(value))
        : await enqueue(() => operations.deleteWorkspace(value))
      return json(200, outcome)
    } catch (error) {
      return failureResponse(error)
    }
  })()

  return {
    session: (request) => write(request, 'sessionId'),
    workspace: (request) => write(request, 'workspaceId'),
  }
}

/**
 * Build the Web-Request-shaped object route handlers read from a Node request.
 * @param {any} req - IncomingMessage.
 * @param {string} bodyText - collected body.
 * @returns {any} request-like object.
 */
function requestShim(req, bodyText) {
  return {
    method: req.method,
    url: `http://${req.headers.host ?? '127.0.0.1'}${req.url ?? '/'}`,
    headers: {
      get(name) {
        const value = req.headers[String(name).toLowerCase()]
        if (value === undefined) return null
        return Array.isArray(value) ? value.join(', ') : String(value)
      },
    },
    signal: undefined,
    json: async () => (bodyText === '' ? null : JSON.parse(bodyText)),
  }
}

/**
 * Mount the Delete Center routes.
 * @param {any} ctx - plugin context.
 * @returns {void}
 */
export function apply(ctx) {
  ctx.inject(['webServer', 'workspaceController', 'workspaceRegistry', 'sessionPersistence'], (scoped) => {
    const operations = createOperations({
      workspaceController: scoped.workspaceController,
      workspaceRegistry: scoped.workspaceRegistry,
      sessionPersistence: scoped.sessionPersistence,
      agents: scoped.get('agents'),
    })
    const handlers = createHandlers(operations)

    /**
     * Mount one write route as a full Node handler.
     * @param {string} path - exact route path.
     * @param {(request: any) => Promise<Response>} handle - route handler.
     * @returns {void}
     */
    const mountWrite = (path, handle) => {
      scoped.effect(() => {
        try {
          return scoped.webServer.register({
            kind: 'exact',
            path,
            handler: async (req, res) => {
              const chunks = []
              let size = 0
              let tooLarge = false
              for await (const chunk of req) {
                size += chunk.length
                if (size > MAX_BODY_BYTES) {
                  tooLarge = true
                  break
                }
                chunks.push(chunk)
              }
              let response
              if (tooLarge) {
                response = json(413, { error: 'body-too-large' })
              } else {
                try {
                  response = await handle(requestShim(req, Buffer.concat(chunks).toString('utf8')))
                } catch (error) {
                  response = json(400, { error: 'bad-request', message: messageOf(error) })
                }
              }
              res.writeHead(response.status, Object.fromEntries(response.headers))
              res.end(await response.text())
            },
          })
        } catch (error) {
          ctx.logger?.warn?.(`delete-center: route "${path}" was not registered: ${messageOf(error)}`)
          return () => {}
        }
      }, `delete-center: ${path}`)
    }

    mountWrite(`${ROUTE_ROOT}/session`, handlers.session)
    mountWrite(`${ROUTE_ROOT}/workspace`, handlers.workspace)
  })
}
