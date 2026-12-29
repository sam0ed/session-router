import type { EngineInterface, McpToolResult } from 'claude-code'

import { DRAFT_LINK, DRAFT_TEXT_LIMIT, HANDED_OVER, OPEN, SESSION_LINK } from './constants'
import { run } from './files'

const SESSION_SERVER = 'ccd_session'
const START_TOOL = 'start_session'
export const MANAGEMENT_SERVER = 'ccd_session_mgmt'
const SESSION_ID = /local_[\w-]+/

export type NewSession = { title: string; text: string; background: string }

const resultText = (result: McpToolResult): string =>
  result.content.map(block => ('text' in block ? String(block.text) : '')).join('\n')

export async function callDesktop($: EngineInterface, server: string, tool: string, args: Record<string, unknown>): Promise<string> {
  const result = await $.mcp.call(server, tool, args)
  const text = resultText(result)
  if (result.isError) throw new Error(`${tool}: ${text}`)
  return text
}

export const backgroundOf = (from: string, related: string | null): string =>
  [`${HANDED_OVER} asked this in a session about "${from}". It is a separate matter, so with the user's agreement it was given its own session. Answer it here as a new conversation.`, related].filter(Boolean).join('\n\n')

export async function canStartSession($: EngineInterface): Promise<boolean> {
  return (await $.tool.list()).some(({ name }) => name === `mcp__${SESSION_SERVER}__${START_TOOL}`)
}

export async function draftSession($: EngineInterface, text: string): Promise<void> {
  if (text.length > DRAFT_TEXT_LIMIT) throw new Error(`текст довший за ${DRAFT_TEXT_LIMIT} символів, нову сесію з ним не відкрити`)
  const folder = encodeURIComponent(await $.session.cwd())
  await run($, [OPEN, `${DRAFT_LINK}?folder=${folder}&q=${encodeURIComponent(text)}`])
}

export async function startSession($: EngineInterface, request: NewSession): Promise<string> {
  const reply = await callDesktop($, SESSION_SERVER, START_TOOL, {
    initiation: 'user_asked',
    context: 'fresh',
    title: request.title,
    prompt: request.text,
    background: request.background,
  })
  const sessionId = reply.match(SESSION_ID)?.[0]
  if (!sessionId) throw new Error(`start_session returned no session id: ${reply}`)
  return sessionId
}

export async function detachSession($: EngineInterface, sessionId: string): Promise<void> {
  await callDesktop($, MANAGEMENT_SERVER, 'detach_session', { session_id: sessionId })
}

export const continuedText = (text: string): string =>
  `${HANDED_OVER} typed this in another session and chose to continue it here, where this matter lives. Answer the user in this session and do not reply to the other one.\n\n${text}`

export async function sendToSession($: EngineInterface, sessionId: string, text: string): Promise<void> {
  await callDesktop($, MANAGEMENT_SERVER, 'send_message', { session_id: sessionId, message: continuedText(text) })
}

export async function showSession($: EngineInterface, sessionId: string): Promise<void> {
  await run($, [OPEN, `${SESSION_LINK}${sessionId}`])
}
