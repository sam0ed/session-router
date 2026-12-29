import type { EngineInterface } from 'claude-code'

import type { Drafted } from '../types'
import { callDesktop, MANAGEMENT_SERVER } from './desktop'
import { fileAtOnce } from './section'
import { OWN_SESSION } from './sidebar'
import { flat } from './text'

const KEY = 'drafted'

export async function keepDraft($: EngineInterface, drafted: Drafted): Promise<void> {
  await $.store.set(KEY, drafted)
}

export async function takeDraft($: EngineInterface, sent: string): Promise<Drafted | null> {
  const drafted = (await $.store.get(KEY)) as Drafted | undefined
  if (!drafted || !flat(sent).includes(flat(drafted.text))) return null
  await $.store.delete(KEY)
  return drafted
}

export async function settleDrafted($: EngineInterface, { title, text }: Drafted): Promise<void> {
  await callDesktop($, MANAGEMENT_SERVER, 'set_session_title', { session_id: OWN_SESSION, title })
  await fileAtOnce($, { sessionId: OWN_SESSION, title, text })
}
