import type { EngineInterface } from 'claude-code'

import type { PastSession, Said } from '../types'
import { FAST_MODEL, MARKER, RECALL_TOOL, SPEAKERS } from './constants'
import { readDialog } from './files'
import { asExpression } from './mentions'
import { askModel } from './model'
import { PICK_SYSTEM } from './prompts'
import { findSessions } from './search'
import { dayOf, linesWith } from './text'

const PARAGRAPH = '\n\n'
const NOTHING_FOUND = 'No other session was found by these words. Other words may still find it.'

const NUMBERS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: { numbers: { type: 'array', items: { type: 'integer' } } },
  required: ['numbers'],
}

type Exchange = readonly Said[]

function toExchanges(dialog: readonly Said[]): readonly Exchange[] {
  const starts = dialog.flatMap(({ role }, index) => (role === 'user' ? [index] : []))
  return starts.map((start, order) => dialog.slice(start, starts[order + 1]))
}

function outline([typed, ...replies]: Exchange, index: number, expression: string): string {
  const named = replies.map(({ text }) => linesWith(text, expression)).filter(Boolean)
  return [`${index + 1}. ${typed?.text}`, ...named.map(text => `${SPEAKERS.assistant}: ${text}`)].join('\n')
}

async function pickExchanges($: EngineInterface, exchanges: readonly Exchange[], question: string, expression: string): Promise<readonly Exchange[]> {
  const numbered = exchanges.map((exchange, index) => outline(exchange, index, expression)).join('\n')
  const prompt = `MESSAGES:\n${numbered}\n\nLOOKING FOR:\n${question}`
  const reply = await askModel($, { model: FAST_MODEL, system: PICK_SYSTEM, prompt, schema: NUMBERS_SCHEMA })
  const chosen = new Set(reply.numbers as number[])
  return exchanges.filter((_, index) => chosen.has(index + 1))
}

const reference = ({ sessionId, title }: PastSession): string =>
  sessionId ? `[${title}](#${sessionId})` : `"${title}" (not in the desktop list)`

const quote = ({ role, at, text }: Said): string => `[${dayOf(at)}, ${role}]\n${text}`

async function quoteSession($: EngineInterface, session: PastSession, question: string, expression: string): Promise<string | null> {
  const chosen = await pickExchanges($, toExchanges(await readDialog($, session.path)), question, expression)
  return chosen.length > 0 ? [`# ${reference(session)}`, ...chosen.flat().map(quote)].join(PARAGRAPH) : null
}

export async function recall($: EngineInterface, question: string, words: readonly string[]): Promise<string> {
  const sessions = await findSessions($, question, words)
  const quoted = await Promise.all(sessions.map(session => quoteSession($, session, question, asExpression(words))))
  return quoted.filter(text => text !== null).join(PARAGRAPH) || NOTHING_FOUND
}

export function relatedNote(sessions: readonly PastSession[]): string | null {
  if (sessions.length === 0) return null
  return [
    `${MARKER} Earlier sessions already discussed this matter:`,
    ...sessions.map(session => `- ${reference(session)}, last active ${dayOf(session.changedAt)}`),
    `When their facts or decisions can change your answer, get them with the ${RECALL_TOOL} tool, and say in one short line where that conversation stopped.`,
  ].join('\n')
}
