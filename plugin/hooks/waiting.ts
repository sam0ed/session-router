import type { EngineInterface } from 'claude-code'

import type { Waiting } from '../types'

const KEY_PREFIX = 'waiting:'

const keyOf = (id: string): string => `${KEY_PREFIX}${id}`

export async function waitingFor($: EngineInterface, id: string): Promise<Waiting | null> {
  return ((await $.store.get(keyOf(id))) as Waiting | undefined) ?? null
}

export async function putWaiting($: EngineInterface, id: string, waiting: Waiting): Promise<void> {
  await $.store.set(keyOf(id), { ...(await waitingFor($, id)), ...waiting })
}

export async function takeWaiting($: EngineInterface, id: string): Promise<Waiting | null> {
  const { value, version } = await $.store.get(keyOf(id), { isVersioned: true })
  if (value === undefined) return null
  const { isDeleted } = await $.store.delete(keyOf(id), { ifVersion: version })
  return isDeleted ? (value as Waiting) : null
}

export async function waitingIds($: EngineInterface): Promise<readonly string[]> {
  const keys = await $.store.keys()
  return keys.filter(key => key.startsWith(KEY_PREFIX)).map(key => key.slice(KEY_PREFIX.length))
}
