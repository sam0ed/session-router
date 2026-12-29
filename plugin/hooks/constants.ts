
export const FAST_MODEL = 'haiku'
export const CAREFUL_MODEL = 'sonnet'
export const LONGEST_REPLY_TOKENS = 64000

export const JQ = '/opt/homebrew/bin/jq'
export const OPEN = '/usr/bin/open'
export const RIPGREP = '/opt/homebrew/bin/rg'
export const MS_PER_SECOND = 1000
export const QUEUE_CHECK_MS = 10 * MS_PER_SECOND
export const QUEUE_TRIES = 6
export const HOOK_SETTLE_MS = 250

export const TRANSCRIPTS_FOLDER = '.claude/projects'
export const ATTACHMENTS_FOLDER = '.claude/session-router/attachments'
export const JOURNAL_FILE = '.claude/session-router/journal.jsonl'
export const SECTIONS_OFF_FILE = '.claude/session-router/sections-off'
export const SESSIONS_FOLDER = 'Library/Application Support/Claude/claude-code-sessions'
export const SESSION_FILES = 'local_*.json'
export const OPEN_SESSIONS_FOLDER = '.claude/sessions'
export const OPEN_SESSION_FILES = '*.json'
export const OPEN_SESSION_FIELDS = '{sessionId,entrypoint}'
export const SESSION_FIELDS = '{sessionId,cliSessionId,title}'
export const SESSION_LINK = 'claude://claude.ai/epitaxy/'
export const DRAFT_LINK = 'claude://code/new'
export const DRAFT_TEXT_LIMIT = 14336
export const TAKE_OVER_LINK = 'claude://resume?session='
export const VSCODE_LINK = 'vscode://anthropic.claude-code/open'

export const RECALL_NAME = 'past_discussions'
export const RECALL_TOOL = 'mcp__session-router__past_discussions'
export const TITLE_NAME = 'set_session_title'

export const SPEAKERS = { user: 'PERSON', assistant: 'CLAUDE' } as const

export const MARKER = '[session-router]'
export const HANDED_OVER = `${MARKER} The user`
export const STAYS_HERE = `${MARKER} The person chose to go on with this matter in this session: `
export const USER_ORIGINS: ReadonlySet<string> = new Set(['composer', 'sdk', 'bridge'])

export const ORCHESTRATOR_TITLE = 'Оркестратор'

export const LABEL_HERE = 'Залишитися тут'
export const LABEL_START = 'Нова сесія'
export const DIALOG_OPTIONS = 4
export const CLAUDE_SAID = 'Claude писав: '
export const ASK_HEADER = 'Інша тема'
export const LABEL_CREATE_SECTION = 'Створити розділ'
export const LABEL_MOVE = 'Перенести'
export const LABEL_KEEP_SECTIONS = 'Лишити як є'
export const SECTION_HEADER = 'Розділи'
export const UNKNOWN_ERROR = 'невідома помилка'
