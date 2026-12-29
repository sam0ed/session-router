import type { EngineInterface } from 'claude-code'

import type { Question } from '../types'
import { HOOK_SETTLE_MS } from './constants'
import { putQuestion } from './question'
import { continueIn, isInThisFolder } from './vscode'
import type { ListedPastSession } from './vscode'

async function resume($: EngineInterface, id: string): Promise<void> {
  const { text } = await $.command.run({ command: 'resume', args: id })
  if ((await $.session.id()) !== id) throw new Error(text ?? 'сесія не відкрилася')
}

async function clear($: EngineInterface): Promise<void> {
  const before = await $.session.id()
  const { text } = await $.command.run({ command: 'clear' })
  if ((await $.session.id()) === before) throw new Error(text ?? 'нова сесія не відкрилася')
}

async function emptyBox($: EngineInterface, asked: string): Promise<void> {
  const draft = (await $.prompt.read()).text.trim()
  if (draft && asked.startsWith(draft)) await $.prompt.fill({ text: '' })
}

async function carryOver($: EngineInterface, open: () => Promise<void>, question: Question): Promise<void> {
  await open()
  await emptyBox($, question.text)
  await putQuestion($, question)
}

function switchAfterHook($: EngineInterface, open: () => Promise<void>, question: Question): void {
  $.clock.after(HOOK_SETTLE_MS, () => {
    void carryOver($, open, question).catch(error => $.ui.toast(`Питання не передано, воно лишилося в полі: ${String(error)}`))
  })
}

export async function resumeHere($: EngineInterface, target: ListedPastSession, text: string): Promise<string> {
  if (!(await isInThisFolder($, target))) return continueIn($, target, text)
  switchAfterHook($, () => resume($, target.transcriptId), { text, note: null, title: null })
  return `Питання передано в «${target.title}»`
}

export async function clearHere($: EngineInterface, title: string, text: string, note: string | null): Promise<string> {
  switchAfterHook($, () => clear($), { text, note, title })
  return `Питання передано в «${title}»`
}
