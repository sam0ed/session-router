import type { EngineInterface } from 'claude-code'

import type { Checked, Place, Said, Topic } from '../types'
import { CAREFUL_MODEL } from './constants'
import { checkPrompt } from './dialog'
import type { Asked } from './dialog'
import { askModel } from './model'
import { CHECK_SYSTEM } from './prompts'
import { flat } from './text'

const PLACES: readonly Place[] = ['topic', 'small', 'matter']

const CHECK_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: { place: { type: 'string', enum: [...PLACES] }, name: { type: 'string' }, words: { type: 'array', items: { type: 'string' } } },
  required: ['place', 'name', 'words'],
}

export async function checkMessage($: EngineInterface, topic: Topic, dialog: readonly Said[], asked: Asked): Promise<Checked> {
  const prompt = checkPrompt(topic, dialog, asked)
  const reply = await askModel($, { model: CAREFUL_MODEL, system: CHECK_SYSTEM, prompt, schema: CHECK_SCHEMA })
  const place = PLACES.find(known => known === reply.place)
  if (!place) throw new Error(`Unknown place: ${String(reply.place)}`)
  return { place, name: flat(String(reply.name)), words: reply.words as string[] }
}
