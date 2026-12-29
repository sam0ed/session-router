import type { EngineInterface } from 'claude-code'

import type { Handed } from '../types'
import { dialogOf } from './files'

const KEY = 'handed'

async function isMine($: EngineInterface, handed: Handed): Promise<boolean> {
  const [id, cwd] = await Promise.all([$.session.id(), $.session.cwd()])
  if (handed.to) return handed.to === id
  return handed.folder === cwd && (await dialogOf($, id)).length === 0
}

export async function leaveFor($: EngineInterface, handed: Handed): Promise<void> {
  await $.store.set(KEY, handed)
}

export async function takeMine($: EngineInterface): Promise<Handed | null> {
  const handed = (await $.store.get(KEY)) as Handed | undefined
  if (!handed || !(await isMine($, handed))) return null
  await $.store.delete(KEY)
  return handed
}
