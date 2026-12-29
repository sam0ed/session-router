import type { ApiMessage, EngineInterface } from 'claude-code'

import { LONGEST_REPLY_TOKENS } from './constants'
import { recordUsage } from './journal'
import { parseObject } from './text'

export type Question = {
  model: string
  system: string
  prompt: string | readonly ApiMessage[]
  schema: Record<string, unknown>
}

export async function askModel($: EngineInterface, question: Question): Promise<Record<string, unknown>> {
  const reply = await $.model.complete({
    ...question,
    system: [{ text: question.system, cache: true }],
    maxTokens: LONGEST_REPLY_TOKENS,
  })
  if (!reply.isAnswered) throw new Error(`${question.model} did not answer: ${reply.reason}`)
  await recordUsage($, question.model, reply.usage)
  return parseObject(reply.text)
}
