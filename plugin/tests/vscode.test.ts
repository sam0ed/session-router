import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const OWN = 'own'
const OLD_ID = 'aaaaaaaa-0000-0000-0000-000000000001'
const QUESTION = 'які лінзи для окулярів мені краще взяти?'
const LIFE = { id: 'cg-life', kind: 'manual', name: 'Життя', session_count: 0 }
const HERE = '/home/.claude/projects/here'
const ELSEWHERE = '/home/.claude/projects/elsewhere'

type World = { host: string; answer?: string; oldFolder?: string; ownTitle?: string; openIn?: string; isStuck?: boolean; store?: Record<string, unknown> }
type Seen = { opened: string[]; sent: string[]; commands: string[]; filled: string[]; listings: number; left: unknown; settle: () => Promise<void>; advance: (ms: number) => Promise<void>; calls: { tool: string; args: Record<string, unknown> }[]; entered: { text: string }[] }

const COMPOSED = { text: QUESTION, wait: false, origin: { kind: 'composer' } } as never
const ANSWERED = { reason: 'answer', answer: '', turnId: 't' } as never
const said = (text: string): string => JSON.stringify({ role: 'user', at: '2026-11-24T10:00:00Z', text })

function output(argv: readonly string[], world: World): string {
  const oldPath = `${world.oldFolder ?? HERE}/${OLD_ID}.jsonl`
  if (argv.some(part => part.includes('--json'))) return JSON.stringify({ ...JSON.parse(said('скільки коштують лінзи?')), path: oldPath })
  if (argv.includes('*.jsonl')) return `1798000000 ${oldPath}\n1798000001 ${HERE}/${OWN}.jsonl\n`
  if (argv.includes('local_*.json')) {
    const own = world.ownTitle ? [{ sessionId: 'local_own', cliSessionId: OWN, title: world.ownTitle }] : []
    return [{ sessionId: 'local_old', cliSessionId: OLD_ID, title: 'Лінзи' }, ...own].map(row => JSON.stringify(row)).join('\n')
  }
  if (argv.includes('*.json')) return world.openIn ? JSON.stringify({ sessionId: OLD_ID, entrypoint: world.openIn }) : ''
  return said('яку кавоварку взяти?')
}

function modelReply(system: string): unknown {
  if (system.includes('that contain the search words')) return { sessions: [{ id: OLD_ID, quote: 'коштують лінзи' }] }
  if (system.includes('sections of a list')) return { section: LIFE.id, proposal: null }
  return { place: 'matter', name: 'Лінзи', words: ['лінз'] }
}

function desktopReply(tool: string, world: World): unknown {
  if (tool === 'get_session') return { title: world.ownTitle, group: null }
  return tool === 'list_sections' ? [LIFE] : {}
}

function setWorld(on: On, world: World): Seen {
  const clock = mock.clock(on)
  const seen: Seen = { opened: [], sent: [], commands: [], filled: [], listings: 0, left: undefined, settle: () => clock.settle(), advance: ms => clock.advance(ms), calls: [], entered: [] }
  on('store.set', { key: 'handed' }, (_, e, next) => {
    seen.left = e.value
    return next(e)
  })
  mock.store(on, world.store ?? {})
  on('fs.exists', () => ({ value: false }))
  mock.env(on, { HOME: '/home', CLAUDE_CODE_ENTRYPOINT: world.host })
  let current = OWN
  on('session.id', () => ({ value: current }))
  on('command.run', (_, e) => {
    seen.commands.push(`${e.command} ${e.args ?? ''}`)
    if (!world.isStuck) current = e.args || 'new'
    return {}
  })
  on('prompt.read', () => ({ value: { text: QUESTION, cursor: 0 } }))
  on('prompt.fill', (_, e) => {
    seen.filled.push(e.text)
    return { isFilled: true } as never
  })
  on('process.run', (_, e) => {
    if (e.argv.includes('local_*.json')) seen.listings += 1
    if (e.argv[0] === '/usr/bin/open') seen.opened.push(e.argv.at(-1) ?? '')
    return { value: { exitCode: 0, stdout: output(e.argv, world), stderr: '', isStdoutTruncated: false, isStderrTruncated: false } } as never
  })
  on('model.complete', (_, e) => ({ value: { isAnswered: true, text: JSON.stringify(modelReply(String(e.system))), usage: {} } }) as never)
  on('tool.call', { tool: 'AskUserQuestion' }, (_, e) => {
    const [asked] = (e as unknown as { questions: { question: string }[] }).questions
    return { result: { questions: [], answers: { [asked?.question ?? '']: world.answer } } } as never
  })
  on('mcp.call', (_, e) => {
    const call = e as unknown as Seen['calls'][number]
    seen.calls.push(call)
    return { value: { isError: false, content: [{ type: 'text', text: JSON.stringify(desktopReply(call.tool, world)) }] } } as never
  })
  on('session.cwd', () => ({ value: '/work' }))
  on('session.start', () => ({ cwd: '/work' }))
  on('tool.register', () => ({ value: undefined }) as never)
  on('session.send', (_, e) => {
    seen.sent.push(e.text)
    return { isDelivered: true } as never
  })
  on('ui.toast', () => ({ value: undefined }) as never)
  on('turn.complete', () => ({ text: '' }))
  on('prompt.submit', (_, e) => {
    seen.entered.push({ text: e.text })
    return { text: e.text }
  })
  return seen
}

const HANDED = { to: OWN, folder: '/work', text: QUESTION, note: null, title: null }
const start = { cwd: '/work', surface: null, isInteractive: false } as never

test('in VS Code the old session opens and is left the question', async ($, on) => {
  const seen = setWorld(on, { host: 'claude-vscode', answer: 'Лінзи (2026-12-23)' })
  const result = await $.prompt.submit(COMPOSED)
  expect(Boolean(result.drop)).toBe(true)
  expect(seen.entered.length).toBe(0)
  expect(seen.sent.length).toBe(0)
  expect(seen.left).toEqual({ ...HANDED, to: OLD_ID })
  expect(seen.opened).toEqual([`vscode://anthropic.claude-code/open?session=${OLD_ID}`])
})

test('an old session already open in VS Code gets the question at once', async ($, on) => {
  const seen = setWorld(on, { host: 'claude-vscode', answer: 'Лінзи (2026-12-23)', openIn: 'claude-vscode' })
  await $.prompt.submit(COMPOSED)
  expect(seen.sent.length).toBe(1)
  expect(seen.sent[0]?.includes(QUESTION)).toBe(true)
  expect(seen.left).toBe(undefined)
})

test('an old session of another folder opens in the desktop app', async ($, on) => {
  const seen = setWorld(on, { host: 'claude-vscode', answer: 'Лінзи (2026-12-23)', oldFolder: ELSEWHERE })
  await $.prompt.submit(COMPOSED)
  expect(seen.left).toEqual({ ...HANDED, to: OLD_ID })
  expect(seen.opened).toEqual(['claude://claude.ai/epitaxy/local_old'])
})

test('a new session is opened and is left the question, the old one and a name', async ($, on) => {
  const seen = setWorld(on, { host: 'claude-vscode', answer: 'Нова сесія' })
  await $.prompt.submit(COMPOSED)
  expect(seen.opened).toEqual(['vscode://anthropic.claude-code/open'])
  const handed = seen.left as { to: null; title: string; note: string }
  expect(handed.to).toBe(null)
  expect(handed.title).toBe('Лінзи')
  expect(handed.note.includes('local_old')).toBe(true)
})

test('an opened session asks the question left for it, once', async ($, on) => {
  const seen = setWorld(on, { host: 'claude-vscode', store: { handed: HANDED } })
  await $.session.start(start)
  await seen.settle()
  await $.session.start(start)
  await seen.settle()
  expect(seen.entered.map(({ text }) => text)).toEqual([QUESTION])
})

test('a session leaves alone a question left for another one', async ($, on) => {
  const seen = setWorld(on, { host: 'claude-vscode', store: { handed: { ...HANDED, to: OLD_ID } } })
  await $.session.start(start)
  await seen.settle()
  expect(seen.entered.length).toBe(0)
})

test('a VS Code session is given to the desktop app once', async ($, on) => {
  const seen = setWorld(on, { host: 'claude-vscode' })
  await $.turn.complete(ANSWERED)
  await $.turn.complete(ANSWERED)
  expect(seen.opened).toEqual([`claude://resume?session=${OWN}`])
})

test('the desktop app names and files a session that worked in VS Code', async ($, on) => {
  const seen = setWorld(on, { host: 'claude-desktop', ownTitle: 'Кавоварка', store: { 'waiting:own': { title: 'Лінзи для окулярів', was: 'Кавоварка' } } })
  await $.turn.complete(ANSWERED)
  expect(seen.calls.find(({ tool }) => tool === 'set_session_title')?.args).toEqual({ session_id: 'local_own', title: 'Лінзи для окулярів' })
  expect(seen.calls.some(({ tool, args }) => tool === 'move_sessions' && args.section_id === LIFE.id)).toBe(true)
})

test('a name the person gave in the meantime is kept', async ($, on) => {
  const seen = setWorld(on, { host: 'claude-desktop', ownTitle: 'Моя назва', store: { 'waiting:own': { title: 'Лінзи для окулярів', was: 'Кавоварка' } } })
  await $.turn.complete(ANSWERED)
  expect(seen.calls.some(({ tool }) => tool === 'set_session_title')).toBe(false)
})

test('an idle app session files a VS Code session that was queued later', async ($, on) => {
  const seen = setWorld(on, { host: 'claude-desktop', ownTitle: 'Кавоварка' })
  await $.session.start(start)
  await seen.settle()
  expect(seen.calls.length).toBe(0)
  await $.tool.call({ tool: 'mcp__session-router__set_session_title', title: 'Лінзи' } as never)
  await seen.advance(10_000)
  expect(seen.calls.filter(({ tool }) => tool === 'move_sessions').length).toBe(1)
  await seen.advance(20_000)
  expect(seen.calls.filter(({ tool }) => tool === 'move_sessions').length).toBe(1)
})

test('a session the app never took is not looked for without end, and is kept for the next answer', async ($, on) => {
  const world: World = { host: 'claude-desktop', store: { 'waiting:own': {} } }
  const seen = setWorld(on, world)
  await $.session.start(start)
  await seen.advance(60_000)
  const looked = seen.listings
  await seen.advance(600_000)
  expect(seen.listings).toBe(looked)
  world.ownTitle = 'Кавоварка'
  await $.turn.complete(ANSWERED)
  expect(seen.calls.some(({ tool }) => tool === 'move_sessions')).toBe(true)
})

test('a session the app took late is still filed', async ($, on) => {
  const world: World = { host: 'claude-desktop', store: { 'waiting:own': {} } }
  const seen = setWorld(on, world)
  await $.session.start(start)
  await seen.advance(30_000)
  expect(seen.calls.length).toBe(0)
  world.ownTitle = 'Кавоварка'
  await seen.advance(10_000)
  expect(seen.calls.filter(({ tool }) => tool === 'move_sessions').length).toBe(1)
})

test('a terminal session is given to the app', async ($, on) => {
  const seen = setWorld(on, { host: 'cli' })
  await $.turn.complete(ANSWERED)
  expect(seen.opened).toEqual([`claude://resume?session=${OWN}`])
})

test('in a terminal the old session opens in the same window and is asked the question', async ($, on) => {
  const seen = setWorld(on, { host: 'cli', answer: 'Лінзи (2026-12-23)' })
  const result = await $.prompt.submit(COMPOSED)
  expect(Boolean(result.drop)).toBe(true)
  await seen.advance(250)
  expect(seen.commands).toEqual([`resume ${OLD_ID}`])
  expect(seen.filled).toEqual([''])
  expect(seen.entered.map(({ text }) => text)).toEqual([QUESTION])
})

test('in a terminal a new session starts in the same window and is asked the question', async ($, on) => {
  const seen = setWorld(on, { host: 'cli', answer: 'Нова сесія' })
  await $.prompt.submit(COMPOSED)
  await seen.advance(250)
  expect(seen.commands).toEqual(['clear '])
  expect(seen.entered.map(({ text }) => text)).toEqual([QUESTION])
})

test('when the terminal cannot switch, the question stays in the box', async ($, on) => {
  const seen = setWorld(on, { host: 'cli', answer: 'Лінзи (2026-12-23)', isStuck: true })
  await $.prompt.submit(COMPOSED)
  await seen.advance(250)
  expect(seen.entered.length).toBe(0)
  expect(seen.filled).toEqual([])
})

test('a script run is left out of the list', async ($, on) => {
  const seen = setWorld(on, { host: 'sdk-cli' })
  await $.turn.complete(ANSWERED)
  expect(seen.opened).toEqual([])
})
