import type { EngineInterface } from 'claude-code'

import type { NewSection, Section, SectionChoice } from '../types'
import { chooseSection } from './choose'
import * as c from './constants'
import { isSameTopic, lastReviewed, setReviewed } from './filed'
import { dialogOf, homeFolder } from './files'
import { recordSection } from './journal'
import { keptIn } from './kept'
import { createSection, fileUnder, listSections, placeOf } from './sidebar'

export type Subject = { id: string; sessionId: string }
export type Moved = { sessionId: string; title: string; text: string }
type Titled = Subject & { title: string }

function newSectionText({ title }: Titled, current: Section, { name, sessions }: NewSection): string {
  const moved = sessions.map(session => `«${session.title}»`).join(', ')
  const others = moved ? ` і перенести туди ще ${moved}` : ''
  return `Сесія «${title}» зараз у розділі «${current.name}». Створити для неї розділ «${name}»${others}?`
}

const moveText = ({ title }: Titled, current: Section, target: Section): string =>
  `Тема сесії «${title}» змінилася. Перенести її з розділу «${current.name}» у «${target.name}»?`

async function isAgreed($: EngineInterface, question: string, yes: string): Promise<boolean> {
  try {
    return (await $.ui.ask(question, { options: [yes, c.LABEL_KEEP_SECTIONS], header: c.SECTION_HEADER })) === yes
  } catch {
    return false
  }
}

async function offerNew($: EngineInterface, session: Titled, current: Section, proposal: NewSection): Promise<string> {
  if (!(await isAgreed($, newSectionText(session, current, proposal), c.LABEL_CREATE_SECTION))) return current.name
  const ids = [session.sessionId, ...proposal.sessions.map(({ sessionId }) => sessionId)]
  await fileUnder($, await createSection($, proposal.name), ids)
  return proposal.name
}

async function offerMove($: EngineInterface, session: Titled, current: Section, target: Section): Promise<string> {
  if (current.id === target.id || !(await isAgreed($, moveText(session, current, target), c.LABEL_MOVE))) return current.name
  await fileUnder($, target.id, [session.sessionId])
  return target.name
}

async function settle($: EngineInterface, session: Titled, current: Section | null, { section, proposal }: SectionChoice): Promise<string> {
  if (!current) await fileUnder($, section.id, [session.sessionId])
  if (proposal) return offerNew($, session, current ?? section, proposal)
  return offerMove($, session, current ?? section, section)
}

async function isFilingOff($: EngineInterface): Promise<boolean> {
  return $.fs.exists(await homeFolder($, c.SECTIONS_OFF_FILE))
}

export async function fileAtOnce($: EngineInterface, { sessionId, title, text }: Moved): Promise<void> {
  if (await isFilingOff($)) return
  const sections = await listSections($)
  if (sections.length === 0) return
  const { section, proposal } = await chooseSection($, [{ role: 'user', at: '', text }], { title, kept: [] }, null, sections)
  if (!proposal) await fileUnder($, section.id, [sessionId])
}

export async function reviewSection($: EngineInterface, subject: Subject): Promise<void> {
  if (await isFilingOff($)) return
  const { id } = subject
  const place = await placeOf($, subject.sessionId)
  if (!place) return
  const topic = { title: place.title, kept: await keptIn($, id) }
  if (place.sectionId && isSameTopic(await lastReviewed($, id), topic)) return
  const sections = await listSections($)
  if (sections.length === 0) return
  const current = sections.find(section => section.id === place.sectionId) ?? null
  const choice = await chooseSection($, await dialogOf($, id), topic, current, sections)
  const now = await settle($, { ...subject, title: place.title }, current, choice)
  await setReviewed($, id, topic)
  await recordSection($, id, { at: await $.clock.now(), was: current?.name ?? null, chosen: choice.section.name, proposed: choice.proposal?.name ?? null, now })
}
