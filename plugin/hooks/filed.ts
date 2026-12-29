import type { EngineInterface } from 'claude-code'

import type { Reviewed } from '../types'

const KEY_PREFIX = 'filed:'

const keyOf = (id: string): string => `${KEY_PREFIX}${id}`

export async function lastReviewed($: EngineInterface, id: string): Promise<Reviewed | null> {
  return ((await $.store.get(keyOf(id))) as Reviewed | undefined) ?? null
}

export async function setReviewed($: EngineInterface, id: string, reviewed: Reviewed): Promise<void> {
  await $.store.set(keyOf(id), reviewed)
}

export async function startReviewing($: EngineInterface, id: string, topic: Reviewed): Promise<void> {
  if (!(await lastReviewed($, id))) await setReviewed($, id, topic)
}

export const isSameTopic = (before: Reviewed | null, now: Reviewed): boolean =>
  !before || (before.title === now.title && before.kept.length === now.kept.length)
