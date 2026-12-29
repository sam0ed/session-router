import type { EngineInterface } from 'claude-code'

import type { PastSession } from '../types'
import * as c from './constants'
import { continuedText, showSession } from './desktop'
import { isOpenIn, listTranscripts, run } from './files'
import { leaveFor, takeMine } from './handed'
import type { Host } from './host'
import { putQuestion } from './question'

export type ListedPastSession = PastSession & { sessionId: string }

const LAST_PART = /\/[^/]+$/

const folderOf = (path: string): string => path.replace(LAST_PART, '')

export async function isInThisFolder($: EngineInterface, target: PastSession): Promise<boolean> {
  const ownId = await $.session.id()
  const own = (await listTranscripts($)).find(({ id }) => id === ownId)
  return own !== undefined && folderOf(own.path) === folderOf(target.path)
}

async function reveal($: EngineInterface, target: ListedPastSession, host: Host): Promise<void> {
  if (host === 'desktop') return showSession($, target.sessionId)
  await run($, [c.OPEN, `${c.VSCODE_LINK}?session=${target.transcriptId}`])
}

async function isSentToOpen($: EngineInterface, sessionId: string, host: Host, text: string): Promise<boolean> {
  if (!(await isOpenIn($, sessionId, host))) return false
  return (await $.session.send({ to: { sessionId }, text: continuedText(text) })).isDelivered
}

export async function continueIn($: EngineInterface, target: ListedPastSession, text: string): Promise<string> {
  const host = (await isInThisFolder($, target)) ? 'vscode' : 'desktop'
  const isSent = await isSentToOpen($, target.transcriptId, host, text)
  if (!isSent) await leaveFor($, { to: target.transcriptId, folder: await $.session.cwd(), text, note: null, title: null })
  await reveal($, target, host)
  return `Питання передано в «${target.title}»`
}

export async function startHere($: EngineInterface, title: string, text: string, note: string | null): Promise<string> {
  await leaveFor($, { to: null, folder: await $.session.cwd(), text, note, title })
  await run($, [c.OPEN, c.VSCODE_LINK])
  return `Питання передано в «${title}»`
}

export async function askHanded($: EngineInterface): Promise<void> {
  const handed = await takeMine($)
  if (handed) await putQuestion($, handed)
}
