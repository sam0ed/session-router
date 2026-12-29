import type { EngineInterface } from 'claude-code'

import { OPEN, TAKE_OVER_LINK } from './constants'
import { desktopSessions, run } from './files'
import { putWaiting, waitingFor } from './waiting'

const offered = new Set<string>()

export async function reportToDesktop($: EngineInterface): Promise<void> {
  const id = await $.session.id()
  await putWaiting($, id, {})
  if (offered.has(id) || (await desktopSessions($)).has(id)) return
  offered.add(id)
  await run($, [OPEN, '-g', `${TAKE_OVER_LINK}${id}`])
}

export async function renameLater($: EngineInterface, id: string, title: string): Promise<void> {
  const waiting = await waitingFor($, id)
  const was = waiting?.title ? waiting.was : (await desktopSessions($)).get(id)?.title
  await putWaiting($, id, { title, was: was ?? null })
}
