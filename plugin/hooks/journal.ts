import type { EngineInterface, ModelUsage } from 'claude-code'

import type { JournalEntry, SectionEntry } from '../types'
import { JOURNAL_FILE } from './constants'
import { homeFolder, run } from './files'

const APPEND_SCRIPT = 'mkdir -p "$(dirname "$1")" && printf "%s\\n" "$2" >> "$1"'

async function append($: EngineInterface, line: Record<string, unknown>): Promise<void> {
  const [path, session] = await Promise.all([homeFolder($, JOURNAL_FILE), $.session.id()])
  await run($, ['sh', '-c', APPEND_SCRIPT, 'sh', path, JSON.stringify({ session, ...line })])
}

export async function record($: EngineInterface, entry: JournalEntry): Promise<void> {
  await append($, entry)
}

export async function recordSection($: EngineInterface, session: string, entry: SectionEntry): Promise<void> {
  await append($, { session, ...entry })
}

export async function recordUsage($: EngineInterface, model: string, usage: ModelUsage): Promise<void> {
  await append($, { at: await $.clock.now(), model, usage })
}
