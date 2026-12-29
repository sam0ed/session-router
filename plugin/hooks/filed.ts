import type { EngineInterface } from 'claude-code'

import type { Topic } from '../types'

const KEY_PREFIX = 'filed:'

const keyOf = (id: string): string => `${KEY_PREFIX}${id}`

export async function lastReviewed($: EngineInterface, id: string): Promise<Topic | null> {
  return ((await $.store.get(keyOf(id))) as Topic | undefined) ?? null
}

export async function setReviewed($: EngineInterface, id: string, reviewed: Topic): Promise<void> {
  await $.store.set(keyOf(id), reviewed)
}

export async function startReviewing($: EngineInterface, id: string, topic: Topic): Promise<void> {
  if (!(await lastReviewed($, id))) await setReviewed($, id, topic)
}

export const isSameTopic = (before: Topic | null, now: Topic): boolean => !before || before.title === now.title
