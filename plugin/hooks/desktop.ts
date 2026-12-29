import type { EngineInterface, McpToolResult } from 'claude-code'

import { HANDED_OVER, OPEN, SESSION_LINK } from './constants'
import { run } from './files'

const SESSION_SERVER = 'ccd_session'
export const MANAGEMENT_SERVER = 'ccd_session_mgmt'
const SESSION_ID = /local_[\w-]+/

export type NewSession = { title: string; text: string; from: string; related: string | null }

const resultText = (result: McpToolResult): string =>
  result.content.map(block => ('text' in block ? String(block.text) : '')).join('\n')

export async function callDesktop($: EngineInterface, server: string, tool: string, args: Record<string, unknown>): Promise<string> {
  const result = await $.mcp.call(server, tool, args)
  const text = resultText(result)
  if (result.isError) throw new Error(`${tool}: ${text}`)
  return text
}

const freshNote = (from: string): string =>
  `${HANDED_OVER} asked this in a session about "${from}". It is a separate matter, so with the user's agreement it was given its own session. Answer it here as a new conversation.`

export async function startSession($: EngineInterface, request: NewSession): Promise<string> {
  const reply = await callDesktop($, SESSION_SERVER, 'start_session', {
    initiation: 'user_asked',
    context: 'fresh',
    title: request.title,
    prompt: request.text,
    background: [freshNote(request.from), request.related].filter(Boolean).join('\n\n'),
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
