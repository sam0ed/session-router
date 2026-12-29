import type { EngineInterface, HookFailure, PromptSubmitInput, Register } from 'claude-code'

import { readAttachments } from './attachments'
import { catchUp, keepCatchingUp } from './catchup'
import * as c from './constants'
import { hostOf } from './host'
import { recall } from './recall'
import { routeMessage } from './route'
import { reviewSection } from './section'
import { OWN_SESSION } from './sidebar'
import { typedText } from './text'
import { renameLater, reportToDesktop } from './takeover'
import { registerTools } from './tools'
import type { RecallInput, TitleInput } from './tools'
import { askHanded } from './vscode'

function isPersonsMessage(e: PromptSubmitInput, text: string): boolean {
  if (e.command || e.isMeta || !c.USER_ORIGINS.has(e.origin.kind)) return false
  return Boolean(text || e.attachments?.length) && !e.text.includes(c.MARKER)
}

const sayFailed = ($: EngineInterface, what: string, error: Partial<HookFailure> | undefined): void =>
  void $.ui.toast(`${what}: ${error?.message ?? error?.kind ?? c.UNKNOWN_ERROR}`)

async function afterAnswer($: EngineInterface): Promise<void> {
  const host = await hostOf($)
  if (host === null) return
  if (host !== 'desktop') return reportToDesktop($)
  await reviewSection($, { id: await $.session.id(), sessionId: OWN_SESSION })
  await catchUp($)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const host = await hostOf($)
    if (host) await registerTools($, host)
    const started = await next(e)
    if (host && host !== 'terminal') void askHanded($).catch(error => sayFailed($, 'Питання не передано', error))
    if (host === 'desktop') void keepCatchingUp($, error => sayFailed($, 'Сесії з VS Code і термінала не внесено', error))
    return started
  })

  on('tool.run', { tool: 'mcp__session-router__past_discussions' }, async ($, e) => {
    const { looking_for: question, words } = e as unknown as RecallInput
    return { result: await recall($, question, words) }
  }).catch(($, e, next) => ({ deny: `The search failed: ${next.error?.message ?? c.UNKNOWN_ERROR}` }))

  on('tool.run', { tool: 'mcp__session-router__set_session_title' }, async ($, e) => {
    const { title } = e as unknown as TitleInput
    await renameLater($, await $.session.id(), title)
    return { result: `The session will be shown as "${title}".` }
  }).catch(($, e, next) => ({ deny: `The title was not saved: ${next.error?.message ?? c.UNKNOWN_ERROR}` }))

  on('prompt.submit', async ($, e, next) => {
    const text = typedText(e.text)
    if (!isPersonsMessage(e, text) || !(await hostOf($))) return next(e)
    const outcome = await routeMessage($, { text, attached: await readAttachments($, e) })
    if (outcome && 'move' in outcome) return { drop: outcome.move }
    return outcome ? next({ ...e, context: [...(e.context ?? []), outcome.context] }) : next(e)
  }).catch(($, e, next) => {
    sayFailed($, 'Перевірка теми не вдалася', next.error)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId === undefined && e.reason === 'answer') await afterAnswer($)
    return result
  }).catch(($, e, next) => {
    sayFailed($, 'Розділ сесії не перевірено', next.error)
    return next(e)
  })
}
