import type { EngineInterface } from 'claude-code'

import type { Said } from '../types'
import * as c from './constants'
import { homeFolder, lines, run, TYPED, WORDS } from './files'
import { linesWith, typedText } from './text'

export type Mention = Said & { path: string }

const WORD_START = '(?<!\\p{L})'
const PATTERN_SIGNS = /[.*+?^${}()|[\]\\]/g
const asPattern = (word: string): string => word.replace(PATTERN_SIGNS, '\\$&')
const TYPED_LINES = `"kind":"human"|"asUser":true|"promptSource":"sdk"|${asPattern(c.HANDED_OVER)}`
const REPLY_TEXT = '"role":"assistant"(?:,"model":"[^"]*")?,"content":\\[\\{"type":"text","text":"(?:[^"\\\\]|\\\\.)*?'
const MATCHES = `${WORDS} select(.type == "match") | .data.path.text as $path | .data.lines.text | fromjson | ${TYPED}`
const MENTIONS_FILTER = `${MATCHES} | select(.role == $role and (.text | test($pattern; "i"))) | . + {path: $path}`
const REPLY_LINES = `.text |= ([split("\\n")[] | select(test($pattern; "i"))] | join("\\n"))`
const MENTIONS_SCRIPT = `${c.RIPGREP} --json --max-depth 2 -i -g '*.jsonl' "$3" "$1" | ${c.JQ} -c --arg pattern "$2" --arg role "$4" "$5"`

const anyOf = (words: readonly string[]): string => `(?:${words.map(asPattern).join('|')})`
export const asExpression = (words: readonly string[]): string => `${WORD_START}${anyOf(words)}`

async function search($: EngineInterface, role: Said['role'], expression: string, wantedLines: string, filter: string): Promise<readonly Mention[]> {
  const folder = await homeFolder($, c.TRANSCRIPTS_FOLDER)
  const output = await run($, ['sh', '-c', MENTIONS_SCRIPT, 'sh', folder, expression, wantedLines, role, filter])
  return lines(output).map(line => JSON.parse(line) as Mention)
}

async function typedMentions($: EngineInterface, expression: string): Promise<readonly Mention[]> {
  const found = await search($, 'user', expression, TYPED_LINES, MENTIONS_FILTER)
  return found.map(mention => ({ ...mention, text: typedText(mention.text) })).filter(({ text }) => linesWith(text, expression))
}

async function replyMentions($: EngineInterface, words: readonly string[], expression: string): Promise<readonly Mention[]> {
  return search($, 'assistant', expression, `${REPLY_TEXT}${anyOf(words)}`, `${MENTIONS_FILTER} | ${REPLY_LINES}`)
}

export async function findMentions($: EngineInterface, words: readonly string[]): Promise<readonly Mention[]> {
  const expression = asExpression(words)
  const [typed, replied] = await Promise.all([typedMentions($, expression), replyMentions($, words, expression)])
  const alreadyFound = new Set(typed.map(({ path }) => path))
  return [...typed, ...replied.filter(({ path }) => !alreadyFound.has(path))]
}
