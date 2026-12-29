import type { EngineInterface } from 'claude-code'

import type { PastSession, Quote } from '../types'
import * as c from './constants'
import { desktopSessions, listTranscripts } from './files'
import { findMentions } from './mentions'
import type { Mention } from './mentions'
import { askModel } from './model'
import { FIND_SYSTEM } from './prompts'
import { dayOf, flat } from './text'

type Candidate = { session: PastSession; mentions: readonly Mention[] }

const UNTITLED = 'без назви'

const FOUND_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    sessions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: { id: { type: 'string' }, quote: { type: 'string' } },
        required: ['id', 'quote'],
      },
    },
  },
  required: ['sessions'],
}

type Found = { id: string; quote: string }

async function toCandidates($: EngineInterface, mentions: readonly Mention[]): Promise<readonly Candidate[]> {
  const [transcripts, desktop, ownId] = await Promise.all([listTranscripts($), desktopSessions($), $.session.id()])
  return transcripts.filter(({ id }) => id !== ownId).flatMap(({ id, path, changedAt }) => {
    const own = mentions.filter(mention => mention.path === path)
    if (own.length === 0) return []
    const listed = desktop.get(id)
    const title = flat(listed?.title ?? UNTITLED)
    return [{ session: { transcriptId: id, path, sessionId: listed?.sessionId ?? null, title, changedAt, quote: null }, mentions: own }]
  })
}

const describe = ({ session, mentions }: Candidate): string =>
  [`## ${session.transcriptId} | ${session.title} | ${dayOf(session.changedAt)}`, ...mentions.map(({ role, at, text }) => `- [${dayOf(at)}] ${c.SPEAKERS[role]}: ${text}`)].join('\n')

function realQuote({ mentions }: Candidate, quote: string): Quote | null {
  const words = flat(quote)
  const source = words ? mentions.find(({ text }) => flat(text).includes(words)) : undefined
  return source ? { role: source.role, text: words } : null
}

export async function findSessions($: EngineInterface, wanted: string, words: readonly string[]): Promise<readonly PastSession[]> {
  if (words.length === 0) return []
  const candidates = await toCandidates($, await findMentions($, words))
  if (candidates.length === 0) return []
  const prompt = `THE PERSON IS AFTER:\n${wanted}\n\nCANDIDATES:\n${candidates.map(describe).join('\n\n')}`
  const reply = await askModel($, { model: c.CAREFUL_MODEL, system: FIND_SYSTEM, prompt, schema: FOUND_SCHEMA })
  return (reply.sessions as Found[]).flatMap(({ id, quote }) => {
    const candidate = candidates.find(({ session }) => session.transcriptId === id)
    return candidate ? [{ ...candidate.session, quote: realQuote(candidate, quote) }] : []
  })
}
