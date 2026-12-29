import type { EngineInterface } from 'claude-code'

import type { Section, SessionRow } from '../types'
import { callDesktop, MANAGEMENT_SERVER } from './desktop'

const SIDEBAR_SERVER = 'ccd_sidebar'
export const OWN_SESSION = 'self'
const MANUAL_KIND = 'manual'
const OUTSIDE_SECTIONS = 'sessions'
const autoPin = { plugin: 'active-sessions', key: 'isOwnPin' } as const

type ListedSection = { id: string; kind: string; name: string; session_count?: number }
type ListedSession = { title: string; group?: { id: string } | null; nestedUnder?: string; sideChat?: unknown; pinned?: boolean }

export type SessionPlace = { title: string; sectionId: string | null }

async function readJson<T>($: EngineInterface, server: string, tool: string, args: Record<string, unknown>): Promise<T> {
  return JSON.parse(await callDesktop($, server, tool, args)) as T
}

async function isPinnedByHand($: EngineInterface, { pinned }: ListedSession): Promise<boolean> {
  if (!pinned) return false
  return (await $.state.get(autoPin)).value !== true
}

export async function placeOf($: EngineInterface, sessionId: string): Promise<SessionPlace | null> {
  const session = await readJson<ListedSession>($, MANAGEMENT_SERVER, 'get_session', { session_id: sessionId })
  if (session.group === undefined || session.nestedUnder || session.sideChat || (await isPinnedByHand($, session))) return null
  return { title: session.title, sectionId: session.group?.id ?? null }
}

async function withSessions($: EngineInterface, { id, name, session_count: count = 0 }: ListedSection): Promise<Section> {
  if (count === 0) return { id, name, sessions: [] }
  const rows = await readJson<SessionRow[]>($, MANAGEMENT_SERVER, 'list_sessions', { group: id, limit: count })
  return { id, name, sessions: rows.map(({ sessionId, title }) => ({ sessionId, title })) }
}

export async function listSections($: EngineInterface): Promise<readonly Section[]> {
  const listed = await readJson<ListedSection[]>($, SIDEBAR_SERVER, 'list_sections', {})
  return Promise.all(listed.filter(({ kind }) => kind === MANUAL_KIND).map(section => withSessions($, section)))
}

export async function createSection($: EngineInterface, name: string): Promise<string> {
  return (await readJson<{ id: string }>($, SIDEBAR_SERVER, 'create_section', { name })).id
}

export async function fileUnder($: EngineInterface, sectionId: string, sessionIds: readonly string[]): Promise<void> {
  await callDesktop($, SIDEBAR_SERVER, 'move_sessions', { section_id: sectionId, session_ids: sessionIds })
}

export async function takeOutOfSection($: EngineInterface, sessionId: string): Promise<void> {
  await fileUnder($, OUTSIDE_SECTIONS, [sessionId])
}
