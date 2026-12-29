import type { EngineInterface } from 'claude-code'

const KEY_PREFIX = 'kept:'

const keyOf = (id: string): string => `${KEY_PREFIX}${id}`

export async function keptIn($: EngineInterface, id: string): Promise<readonly string[]> {
  return ((await $.store.get(keyOf(id))) as readonly string[] | undefined) ?? []
}

export async function keepIn($: EngineInterface, id: string, name: string): Promise<void> {
  await $.store.set(keyOf(id), [...(await keptIn($, id)), name])
}
