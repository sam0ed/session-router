import type { EngineInterface } from 'claude-code'

import type { Question } from '../types'
import { renameLater } from './takeover'

export async function putQuestion($: EngineInterface, { text, note, title }: Question): Promise<void> {
  if (title) await renameLater($, await $.session.id(), title)
  if (note) await $.session.append({ message: { type: 'user', content: [{ type: 'text', text: note }] } })
  await $.prompt.submit({ text, asUser: true })
}
