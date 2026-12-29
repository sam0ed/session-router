import type { EngineInterface } from 'claude-code'

import type { Waiting } from '../types'
import { QUEUE_CHECK_MS, QUEUE_TRIES } from './constants'
import { callDesktop, MANAGEMENT_SERVER } from './desktop'
import { desktopSessions } from './files'
import type { DesktopSession } from './files'
import { reviewSection } from './section'
import { putWaiting, takeWaiting, waitingIds } from './waiting'

async function rename($: EngineInterface, session: DesktopSession, { title, was }: Waiting): Promise<void> {
  const isRenamedSince = Boolean(was) && was !== session.title
  if (!title || title === session.title || isRenamedSince) return
  await callDesktop($, MANAGEMENT_SERVER, 'set_session_title', { session_id: session.sessionId, title })
}

async function settle($: EngineInterface, id: string, session: DesktopSession): Promise<void> {
  const waiting = await takeWaiting($, id)
  if (!waiting) return
  try {
    await rename($, session, waiting)
    await reviewSection($, { id, sessionId: session.sessionId })
  } catch (error) {
    await putWaiting($, id, waiting)
    throw error
  }
}

async function settleListed($: EngineInterface, ids: readonly string[]): Promise<readonly string[]> {
  if (ids.length === 0) return []
  const sessions = await desktopSessions($)
  for (const id of ids) {
    const session = sessions.get(id)
    if (session) await settle($, id, session)
  }
  return ids.filter(id => !sessions.has(id))
}

export async function catchUp($: EngineInterface): Promise<void> {
  await settleListed($, await waitingIds($))
}

function forgetSettled(misses: Map<string, number>, waiting: readonly string[]): void {
  for (const id of misses.keys()) if (!waiting.includes(id)) misses.delete(id)
}

async function checkQueue($: EngineInterface, misses: Map<string, number>): Promise<void> {
  const waiting = await waitingIds($)
  forgetSettled(misses, waiting)
  const missed = (id: string): number => misses.get(id) ?? 0
  const unlisted = await settleListed($, waiting.filter(id => missed(id) < QUEUE_TRIES))
  for (const id of unlisted) misses.set(id, missed(id) + 1)
}

export async function keepCatchingUp($: EngineInterface, onFailed: (error: unknown) => void): Promise<void> {
  const misses = new Map<string, number>()
  const stop = (error: unknown): void => {
    timer.cancel()
    onFailed(error)
  }
  const timer = $.clock.every(QUEUE_CHECK_MS, () => void checkQueue($, misses).catch(stop))
  await catchUp($).catch(stop)
}
