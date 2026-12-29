import type { ApiMessage } from 'claude-code'

import type { Said, Topic } from '../types'
import type { Attached } from './attachments'

export type Asked = { text: string; attached: readonly Attached[] }

const NOTHING = '(none)'
const EMPTY_SESSION = '(the session is empty)'
const SEPARATOR = '\n\n'
const HISTORY_TITLE = 'EVERYTHING THE PERSON WROTE IN THIS SESSION:'

const typedBy = (dialog: readonly Said[]): readonly Said[] => dialog.filter(({ role }) => role === 'user')

function latestReply(dialog: readonly Said[]): string {
  const lastTyped = dialog.findLastIndex(({ role }) => role === 'user')
  return dialog.slice(lastTyped + 1).map(({ text }) => text).join(SEPARATOR)
}

const textBlock = (text: string) => ({ type: 'text', text })

const imageBlocks = (attached: readonly Attached[]) =>
  attached.filter(({ isImage }) => isImage).map(({ mediaType, base64 }) => ({
    type: 'image',
    source: { type: 'base64', media_type: mediaType, data: base64 },
  }))

const attachedNames = (attached: readonly Attached[]): string =>
  attached.length > 0 ? `${SEPARATOR}ATTACHED TO IT: ${attached.map(({ name }) => name).join(', ')}` : ''

function topicText({ title }: Topic, dialog: readonly Said[]): string {
  const [opening] = typedBy(dialog)
  if (!opening) return `SESSION TOPIC\n${EMPTY_SESSION}`
  return `SESSION TOPIC\ntitle: ${title ?? NOTHING}\nopened with: ${opening.text}`
}

const typedLine = ({ text, stays }: Said): string => (stays ? `- ${text}\n  [STAYS HERE: ${stays}]` : `- ${text}`)

function historyBlocks(dialog: readonly Said[]) {
  const typed = typedBy(dialog).map(said => textBlock(typedLine(said)))
  const blocks = [textBlock(HISTORY_TITLE), ...(typed.length > 0 ? typed : [textBlock(NOTHING)])]
  return blocks.map((block, index) => (index === blocks.length - 1 ? { ...block, cache_control: { type: 'ephemeral' } } : block))
}

export function checkPrompt(topic: Topic, dialog: readonly Said[], asked: Asked): readonly ApiMessage[] {
  const content = [
    textBlock(topicText(topic, dialog)),
    ...historyBlocks(dialog),
    textBlock(`THE ASSISTANT'S LATEST REPLY:\n${latestReply(dialog) || NOTHING}`),
    ...imageBlocks(asked.attached),
    textBlock(`NEW MESSAGE:\n${asked.text}${attachedNames(asked.attached)}`),
  ]
  return [{ role: 'user', content }] as readonly ApiMessage[]
}
