import type { EngineInterface } from 'claude-code'

import type { Choice, PastSession } from '../types'
import { saveAttachments } from './attachments'
import * as c from './constants'
import { backgroundOf, canStartSession, detachSession, draftSession, sendToSession, showSession, startSession } from './desktop'
import type { Asked } from './dialog'
import { keepDraft } from './draft'
import { hostOf } from './host'
import { relatedNote } from './recall'
import { fileAtOnce } from './section'
import { takeOutOfSection } from './sidebar'
import { dayOf } from './text'
import { clearHere, resumeHere } from './terminal'
import { continueIn, startHere } from './vscode'
import type { ListedPastSession } from './vscode'

export type Offer = { name: string; from: string; found: readonly PastSession[]; isEmpty: boolean }
export type Answer = { choice: Choice; target: PastSession | null }

const ownLabels = ({ isEmpty }: Offer): readonly string[] => (isEmpty ? [c.LABEL_HERE] : [c.LABEL_START, c.LABEL_HERE])

const openable = (offered: Offer): readonly PastSession[] =>
  offered.found.filter(({ sessionId }) => sessionId).slice(0, c.DIALOG_OPTIONS - ownLabels(offered).length)

const label = ({ title, changedAt }: PastSession): string => `${title} (${dayOf(changedAt)})`

const PARAGRAPH = '\n\n'

export const isWorthAsking = (offered: Offer): boolean => !offered.isEmpty || openable(offered).length > 0

function reminder(session: PastSession): string {
  if (!session.quote) return label(session)
  const speaker = session.quote.role === 'assistant' ? c.CLAUDE_SAID : ''
  return `${label(session)}: ${speaker}«${session.quote.text}»`
}

function questionText(offered: Offer): string {
  const targets = openable(offered)
  if (targets.length === 0) return `«${offered.name}»: це окрема тема. Відкрити для неї нову сесію?`
  return [`«${offered.name}»: про це вже була розмова. Продовжити там?`, ...targets.map(reminder)].join('\n')
}

export async function ask($: EngineInterface, offered: Offer): Promise<Answer> {
  const targets = openable(offered)
  try {
    const answer = await $.ui.ask(questionText(offered), { options: [...targets.map(label), ...ownLabels(offered)], header: c.ASK_HEADER })
    const target = targets.find(session => label(session) === answer) ?? null
    if (target) return { choice: 'go', target }
    return { choice: answer === c.LABEL_START ? 'start' : 'here', target: null }
  } catch {
    return { choice: 'dismissed', target: null }
  }
}

async function portableText($: EngineInterface, { text, attached }: Asked): Promise<string> {
  if (attached.length === 0) return text
  const paths = await saveAttachments($, attached)
  return `${text}${PARAGRAPH}Вкладення, прочитай їх:\n${paths.join('\n')}`
}

async function openNew($: EngineInterface, { name, from, found }: Offer, text: string): Promise<string> {
  const sessionId = await startSession($, { title: name, text, background: backgroundOf(from, relatedNote(found)) })
  await detachSession($, sessionId).catch(error => $.ui.toast(`Нова сесія лишилася вкладеною: ${String(error)}`))
  await takeOutOfSection($, sessionId).catch(error => $.ui.toast(`Нова сесія лишилася в розділі попередньої: ${String(error)}`))
  void fileAtOnce($, { sessionId, title: name, text }).catch(error => $.ui.toast(`Розділ нової сесії не вибрано: ${String(error)}`))
  return sessionId
}

async function openDraft($: EngineInterface, { name, from, found }: Offer, text: string): Promise<string> {
  await keepDraft($, { text, title: name, note: backgroundOf(from, relatedNote(found)) })
  await draftSession($, text)
  return 'Нова сесія відкрита з твоїм текстом, лишилося його надіслати'
}

async function sendTo($: EngineInterface, sessionId: string, text: string): Promise<string> {
  await sendToSession($, sessionId, text)
  return sessionId
}

async function moveInVscode($: EngineInterface, { name, found }: Offer, target: ListedPastSession | null, text: string): Promise<string> {
  return target ? continueIn($, target, text) : startHere($, name, text, relatedNote(found))
}

async function moveInTerminal($: EngineInterface, { name, found }: Offer, target: ListedPastSession | null, text: string): Promise<string> {
  return target ? resumeHere($, target, text) : clearHere($, name, text, relatedNote(found))
}

const listed = (target: PastSession | null): ListedPastSession | null =>
  target?.sessionId ? { ...target, sessionId: target.sessionId } : null

async function moveInDesktop($: EngineInterface, offered: Offer, target: PastSession | null, text: string): Promise<string> {
  if (!target?.sessionId && !(await canStartSession($))) return openDraft($, offered, text)
  const sessionId = target?.sessionId ? await sendTo($, target.sessionId, text) : await openNew($, offered, text)
  await showSession($, sessionId).catch(() => $.ui.toast('Сесія у списку зліва'))
  return `Питання передано в «${target?.title ?? offered.name}»`
}

export async function moveOut($: EngineInterface, offered: Offer, target: PastSession | null, asked: Asked): Promise<string> {
  const text = await portableText($, asked)
  const host = await hostOf($)
  if (host === 'vscode') return moveInVscode($, offered, listed(target), text)
  if (host === 'terminal') return moveInTerminal($, offered, listed(target), text)
  return moveInDesktop($, offered, target, text)
}

export async function giveBack($: EngineInterface, asked: Asked): Promise<string> {
  const text = await portableText($, asked)
  const { text: draft } = await $.prompt.read()
  const { isFilled } = await $.prompt.fill({ text: draft ? `${PARAGRAPH}${text}` : text, mode: 'append' })
  return isFilled ? 'Повідомлення не надіслано, воно знову в полі вводу' : `Повідомлення не надіслано. Ось його текст:${PARAGRAPH}${text}`
}
