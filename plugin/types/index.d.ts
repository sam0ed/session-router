export type Place = 'topic' | 'small' | 'matter'
export type Choice = 'go' | 'start' | 'here' | 'dismissed'

export type Said = { role: 'user' | 'assistant'; at: string; text: string }

export type Quote = Pick<Said, 'role' | 'text'>

export type Topic = { title: string | null; kept: readonly string[] }

export type Reviewed = Topic

export type Checked = { place: Place; name: string; words: readonly string[] }

export type PastSession = {
  transcriptId: string
  path: string
  sessionId: string | null
  title: string
  changedAt: number
  quote: Quote | null
}

export type JournalEntry = {
  at: number
  name: string
  place: Place
  found: number
  choice: Choice | null
  checkMs: number
  searchMs: number
  moveMs: number
}

export type SessionRow = { sessionId: string; title: string }

export type Section = { id: string; name: string; sessions: readonly SessionRow[] }

export type NewSection = { name: string; sessions: readonly SessionRow[] }

export type SectionChoice = { section: Section; proposal: NewSection | null }

export type SectionEntry = { at: number; was: string | null; chosen: string; proposed: string | null; now: string }

export type Waiting = { title?: string; was?: string | null }

export type Question = { text: string; note: string | null; title: string | null }

export type Drafted = { text: string; title: string; note: string }

export type Handed = Question & { to: string | null; folder: string }

declare module 'claude-code' {
  interface PluginState {
    'active-sessions': { isOwnPin: boolean }
  }
}
