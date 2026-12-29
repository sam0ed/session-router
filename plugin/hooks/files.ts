import type { EngineInterface } from 'claude-code'

import type { Said } from '../types'
import * as c from './constants'
import { hostNamed } from './host'
import type { Host } from './host'
import { typedText } from './text'
import { waitingFor } from './waiting'

export type Transcript = { id: string; path: string; changedAt: number }
type OpenSession = { sessionId: string; entrypoint?: string }
export type DesktopSession = { sessionId: string; cliSessionId?: string; title?: string }

const TRANSCRIPT_NAME = /([^/]+)\.jsonl$/
const WORDS = `def words: if type == "string" then . else ([.[]? | select(.type == "text") | .text] | join("\\n")) end;`
const TYPED = `
select((.isSidechain or .isCompactSummary or (.isMeta and .origin.kind != "peer")) | not)
| if .origin.kind == "peer" then select(.origin.body // "" | startswith("${c.HANDED_OVER}")) | {role: "user", at: .timestamp, text: .origin.body}
  elif .type == "attachment" then select(.attachment.type == "queued_command" and .attachment.origin.kind == "human") | {role: "user", at: .timestamp, text: (.attachment.prompt | words)}
  elif .type == "assistant" then {role: "assistant", at: .timestamp, text: (.message.content | words)}
  elif .type == "user" then select(.origin.kind == "human" or (.origin.kind == "plugin" and .origin.asUser) or (.origin == null and .promptSource == "sdk")) | {role: "user", at: .timestamp, text: (.message.content | words)}
  else empty end
| select(.text != "")`
const DIALOG_LINES = '"type":"(user|assistant|queued_command)"'
const PATTERN_SIGNS = /[.*+?^${}()|[\]\\]/g
const asPattern = (word: string): string => word.replace(PATTERN_SIGNS, '\\$&')
const TYPED_LINES = `"kind":"human"|"asUser":true|"promptSource":"sdk"|${asPattern(c.HANDED_OVER)}`
const DIALOG_SCRIPT = `${c.RIPGREP} -N '${DIALOG_LINES}' "$1" | ${c.RIPGREP} -v '"type":"tool_result"' | ${c.JQ} -c "$2"`
const MENTIONS_FILTER = `${WORDS} select(.type == "match") | .data.path.text as $path | .data.lines.text | fromjson | ${TYPED} | select(.role == "user" and (.text | test($pattern; "i"))) | . + {path: $path}`
const MENTIONS_SCRIPT = `${c.RIPGREP} --json --max-depth 2 -g '*.jsonl' '${TYPED_LINES}' "$1" | ${c.JQ} -c --arg pattern "$2" "$3"`

export type Mention = Said & { path: string }

export async function run($: EngineInterface, argv: readonly string[]): Promise<string> {
  const result = await $.process.run(argv)
  if (result.exitCode !== 0) throw new Error(`${argv[0]} failed: ${result.stderr}`)
  if (result.isStdoutTruncated) throw new Error(`${argv[0]} answered more than can be read at once`)
  return result.stdout
}

export async function homeFolder($: EngineInterface, folder: string): Promise<string> {
  const home = await $.env.get('HOME')
  if (!home) throw new Error('HOME is not set')
  return `${home}/${folder}`
}

const lines = (text: string): readonly string[] => text.split('\n').filter(Boolean)

export async function listTranscripts($: EngineInterface): Promise<readonly Transcript[]> {
  const folder = await homeFolder($, c.TRANSCRIPTS_FOLDER)
  const listing = await run($, ['find', folder, '-maxdepth', '2', '-name', '*.jsonl', '-exec', 'stat', '-f', '%m %N', '{}', '+'])
  return lines(listing).flatMap(line => {
    const [seconds = '', ...rest] = line.split(' ')
    const path = rest.join(' ')
    const id = path.match(TRANSCRIPT_NAME)?.[1]
    return id ? [{ id, path, changedAt: Number(seconds) * c.MS_PER_SECOND }] : []
  })
}

export async function desktopSessions($: EngineInterface): Promise<ReadonlyMap<string, DesktopSession>> {
  const folder = await homeFolder($, c.SESSIONS_FOLDER)
  const listing = await run($, ['find', folder, '-name', c.SESSION_FILES, '-exec', c.JQ, '-c', c.SESSION_FIELDS, '{}', '+'])
  const rows = lines(listing).map(line => JSON.parse(line) as DesktopSession)
  return new Map(rows.flatMap(row => (row.cliSessionId ? [[row.cliSessionId, row] as const] : [])))
}

export async function isOpenIn($: EngineInterface, sessionId: string, host: Host): Promise<boolean> {
  const folder = await homeFolder($, c.OPEN_SESSIONS_FOLDER)
  const listing = await run($, ['find', folder, '-name', c.OPEN_SESSION_FILES, '-exec', c.JQ, '-c', c.OPEN_SESSION_FIELDS, '{}', '+'])
  const open = lines(listing).map(line => JSON.parse(line) as OpenSession)
  return open.some(session => session.sessionId === sessionId && hostNamed(session.entrypoint ?? '') === host)
}

export async function readDialog($: EngineInterface, path: string): Promise<readonly Said[]> {
  const output = await run($, ['sh', '-c', DIALOG_SCRIPT, 'sh', path, `${WORDS} ${TYPED}`])
  return lines(output).flatMap(line => {
    const said = JSON.parse(line) as Said
    const text = said.role === 'user' ? typedText(said.text) : said.text.trim()
    return text ? [{ ...said, text }] : []
  })
}

export async function findMentions($: EngineInterface, words: readonly string[]): Promise<readonly Mention[]> {
  const pattern = words.map(asPattern).join('|')
  const isMention = new RegExp(pattern, 'i')
  const folder = await homeFolder($, c.TRANSCRIPTS_FOLDER)
  const output = await run($, ['sh', '-c', MENTIONS_SCRIPT, 'sh', folder, pattern, MENTIONS_FILTER])
  return lines(output).flatMap(line => {
    const mention = JSON.parse(line) as Mention
    const text = typedText(mention.text)
    return isMention.test(text) ? [{ ...mention, text }] : []
  })
}

export async function dialogOf($: EngineInterface, sessionId: string): Promise<readonly Said[]> {
  const found = (await listTranscripts($)).find(({ id }) => id === sessionId)
  return found ? readDialog($, found.path) : []
}

export async function titleOf($: EngineInterface, id: string): Promise<string | null> {
  return (await waitingFor($, id))?.title ?? (await desktopSessions($)).get(id)?.title ?? null
}
