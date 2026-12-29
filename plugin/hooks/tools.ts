import type { EngineInterface } from 'claude-code'

import * as c from './constants'
import type { Host } from './host'
import { RECALL_DESCRIPTION, TITLE_DESCRIPTION } from './prompts'

const RECALL_INPUT = {
  type: 'object',
  additionalProperties: false,
  properties: {
    looking_for: { type: 'string', description: 'What to find, in full words: the matter and what about it you need to know' },
    words: { type: 'array', items: { type: 'string' }, description: 'Names, nouns and technical terms from that chat that set the matter apart, each in Ukrainian and in English, each as the part of the word that stays the same in all its forms. Leave out words that fit many matters' },
  },
  required: ['looking_for', 'words'],
}

const TITLE_INPUT = {
  type: 'object',
  additionalProperties: false,
  properties: { title: { type: 'string', description: 'The new title of this session' } },
  required: ['title'],
}

export type RecallInput = { looking_for: string; words: readonly string[] }
export type TitleInput = { title: string }

async function registerRecall($: EngineInterface): Promise<void> {
  await $.tool.register({
    name: c.RECALL_NAME,
    description: RECALL_DESCRIPTION,
    inputSchema: RECALL_INPUT,
    isDeferred: false,
    isReadOnly: true,
    isConcurrencySafe: true,
  })
}

async function registerTitle($: EngineInterface): Promise<void> {
  await $.tool.register({ name: c.TITLE_NAME, description: TITLE_DESCRIPTION, inputSchema: TITLE_INPUT, isDeferred: false })
}

export async function registerTools($: EngineInterface, host: Host): Promise<void> {
  await registerRecall($)
  if (host !== 'desktop') await registerTitle($)
}
