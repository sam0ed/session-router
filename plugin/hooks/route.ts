import type { EngineInterface } from 'claude-code'

import type { Checked, Choice, Said } from '../types'
import { checkMessage } from './check'
import type { Asked } from './dialog'
import { settleDrafted, takeDraft } from './draft'
import { startReviewing } from './filed'
import { dialogOf, titleOf } from './files'
import { record } from './journal'
import { STAYS_HERE } from './constants'
import { ask, giveBack, isWorthAsking, moveOut } from './offer'
import type { Offer } from './offer'
import { relatedNote } from './recall'
import { findSessions } from './search'

export type Outcome = { drop: string } | { context: string } | null

type Timed<T> = { value: T; ms: number }
type Decided = { choice: Choice | null; outcome: Outcome; moveMs: number }

const UNTITLED = 'another matter'

async function timed<T>($: EngineInterface, work: () => Promise<T>): Promise<Timed<T>> {
  const startedAt = await $.clock.now()
  const value = await work()
  return { value, ms: (await $.clock.now()) - startedAt }
}

const withRelated = ({ found }: Offer): Outcome => {
  const context = relatedNote(found)
  return context ? { context } : null
}

const stayHere = ({ name, found }: Offer): Outcome =>
  ({ context: [`${STAYS_HERE}${name}`, relatedNote(found)].filter(Boolean).join('\n\n') })

async function settle($: EngineInterface, offered: Offer, asked: Asked): Promise<Decided> {
  if (!isWorthAsking(offered)) return { choice: null, outcome: withRelated(offered), moveMs: 0 }
  const { choice, target } = await ask($, offered)
  if (choice === 'go' || choice === 'start') {
    const moved = await timed($, () => moveOut($, offered, target, asked))
    return { choice, outcome: { drop: moved.value }, moveMs: moved.ms }
  }
  if (choice === 'dismissed') return { choice, outcome: { drop: await giveBack($, asked) }, moveMs: 0 }
  return { choice, outcome: stayHere(offered), moveMs: 0 }
}

async function offerPlace($: EngineInterface, checked: Checked, dialog: readonly Said[], title: string | null, asked: Asked) {
  const wanted = `${checked.name}\n${asked.text}`
  const { value: found, ms: searchMs } = await timed($, () => findSessions($, wanted, checked.words))
  const offered: Offer = { name: checked.name, from: title ?? UNTITLED, found, isEmpty: dialog.length === 0 }
  return { ...(await settle($, offered, asked)), found: found.length, searchMs }
}

export async function routeMessage($: EngineInterface, asked: Asked): Promise<Outcome> {
  const [at, id] = await Promise.all([$.clock.now(), $.session.id()])
  const [dialog, title] = await Promise.all([dialogOf($, id), titleOf($, id)])
  const drafted = dialog.length === 0 ? await takeDraft($, asked.text) : null
  if (drafted) {
    void settleDrafted($, drafted).catch(error => $.ui.toast(`Назву й розділ не поставлено: ${String(error)}`))
    return { context: drafted.note }
  }
  await startReviewing($, id, { title })
  const { value: checked, ms: checkMs } = await timed($, () => checkMessage($, { title }, dialog, asked))
  const { name, place } = checked
  if (place !== 'matter') {
    await record($, { at, name, place, found: 0, choice: null, checkMs, searchMs: 0, moveMs: 0 })
    return null
  }
  const { choice, outcome, found, searchMs, moveMs } = await offerPlace($, checked, dialog, title, asked)
  await record($, { at, name, place, found, choice, checkMs, searchMs, moveMs })
  return outcome
}
