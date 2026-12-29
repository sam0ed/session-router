import { MARKER } from './constants'

const NOTICE = /<(?!pasted_content)([a-z]+(?:[-_][a-z]+)+)(?:\s[^>]*)?>[\s\S]*?<\/\1>/g
const COMMENT = /<!--[\s\S]*?-->/g
const JSON_OBJECT = /\{[\s\S]*\}/
const TASK_START = '\nTask:\n'
const NOTES_START = '\n\nShared notes folder for this group of sessions'
const PARAGRAPH = '\n\n'
const DATE_END = 'T'

export const flat = (text: string): string => text.replace(/\s+/g, ' ').trim()

export function linesWith(text: string, expression: string): string {
  const wanted = new RegExp(expression, 'iu')
  return text.split('\n').filter(line => wanted.test(line)).join('\n')
}

function afterFirst(text: string, separator: string): string {
  const at = text.indexOf(separator)
  return at < 0 ? text : text.slice(at + separator.length)
}

function handedOver(text: string): string {
  const at = text.indexOf(MARKER)
  if (at < 0) return text
  const separator = text.includes(TASK_START) ? TASK_START : PARAGRAPH
  return afterFirst(text.slice(at), separator).split(NOTES_START)[0] ?? ''
}

export const typedText = (text: string): string =>
  handedOver(text.replace(COMMENT, '')).replace(NOTICE, '').trim()

export function parseObject(text: string): Record<string, unknown> {
  const found = text.match(JSON_OBJECT)
  if (!found) throw new Error('The model returned no JSON object')
  return JSON.parse(found[0]) as Record<string, unknown>
}

export const dayOf = (moment: number | string): string => new Date(moment).toISOString().split(DATE_END)[0] ?? ''
