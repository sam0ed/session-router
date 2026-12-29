import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const LIFE = { id: 'cg-life', kind: 'manual', name: 'Життя', session_count: 1 }
const PROJECTS = { id: 'cg-projects', kind: 'manual', name: 'Проєкти', session_count: 0 }
const RECENT = { id: 'sessions', kind: 'sessions', name: '' }
const OLD = { sessionId: 'local_old', title: 'Лінзи' }
const NEW_SECTION = 'cg-new'
const SECTIONS_OFF = '/home/.claude/session-router/sections-off'

type World = { own?: object; proposal?: object | null; answer?: string; before?: object; isFilingOff?: boolean }
type Call = { tool: string; args: Record<string, unknown> }

const DESKTOP: Record<string, (world: World) => unknown> = {
  get_session: ({ own }) => ({ title: 'Окуляри', group: null, ...own }),
  list_sections: () => [LIFE, PROJECTS, RECENT],
  list_sessions: () => [OLD],
  create_section: () => ({ id: NEW_SECTION }),
  move_sessions: () => ({}),
}

function setWorld(on: On, world: World): { moves: Call[]; questions: number } {
  const seen = { moves: [] as Call[], questions: 0 }
  mock.clock(on)
  mock.store(on, world.before ? { 'filed:own': world.before } : {})
  mock.env(on, { HOME: '/home', CLAUDE_CODE_ENTRYPOINT: 'claude-desktop' })
  on('session.id', () => ({ value: 'own' }))
  on('fs.exists', (_, e) => ({ value: world.isFilingOff === true && e.path === SECTIONS_OFF }) as never)
  on('process.run', () => ({ value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }) as never)
  on('model.complete', () => ({ value: { isAnswered: true, text: JSON.stringify({ section: LIFE.id, proposal: world.proposal ?? null }), usage: {} } }) as never)
  on('tool.call', { tool: 'AskUserQuestion' }, (_, e) => {
    seen.questions += 1
    const [asked] = (e as unknown as { questions: { question: string }[] }).questions
    return { result: { questions: [], answers: { [asked?.question ?? '']: world.answer } } } as never
  })
  on('mcp.call', (_, e) => {
    const call = e as unknown as Call
    if (call.tool === 'move_sessions') seen.moves.push(call)
    return { value: { isError: false, content: [{ type: 'text', text: JSON.stringify(DESKTOP[call.tool]?.(world)) }] } } as never
  })
  on('turn.complete', () => ({ text: '' }))
  return seen
}

const finish = ($: { turn: { complete: (e: never) => Promise<unknown> } }) =>
  $.turn.complete({ reason: 'answer', answer: '', turnId: 't' } as never)

test('a session without a section is filed after the answer', async ($, on) => {
  const world = {}
  const seen = setWorld(on, world)
  await finish($ as never)
  expect(seen.moves.map(({ args }) => args)).toEqual([{ section_id: LIFE.id, session_ids: ['self'] }])
  expect(seen.questions).toBe(0)
})

test('a session that already has a section stays there', async ($, on) => {
  const world = { own: { group: { id: PROJECTS.id } } }
  const seen = setWorld(on, world)
  await finish($ as never)
  expect(seen.moves.length).toBe(0)
})

test('a new section is made and filled only after a yes', async ($, on) => {
  const world = { proposal: { name: 'Окуляри', sessions: [OLD.sessionId] }, answer: 'Створити розділ' }
  const seen = setWorld(on, world)
  await finish($ as never)
  expect(seen.moves[1]?.args).toEqual({ section_id: NEW_SECTION, session_ids: ['self', OLD.sessionId] })
})

test('without a yes the session stays in the nearest section', async ($, on) => {
  const world = { proposal: { name: 'Окуляри', sessions: [OLD.sessionId] }, answer: 'Лишити як є' }
  const seen = setWorld(on, world)
  await finish($ as never)
  expect(seen.questions).toBe(1)
  expect(seen.moves.map(({ args }) => args.section_id)).toEqual([LIFE.id])
})

test('a changed topic moves the session to another section after a yes', async ($, on) => {
  const world = { own: { group: { id: PROJECTS.id } }, before: { title: 'Кавоварка', kept: [] }, answer: 'Перенести' }
  const seen = setWorld(on, world)
  await finish($ as never)
  expect(seen.questions).toBe(1)
  expect(seen.moves.map(({ args }) => args.section_id)).toEqual([LIFE.id])
})

test('a refused move is not offered again for the same topic', async ($, on) => {
  const world = { own: { group: { id: PROJECTS.id } }, before: { title: 'Кавоварка', kept: [] }, answer: 'Лишити як є' }
  const seen = setWorld(on, world)
  await finish($ as never)
  await finish($ as never)
  expect(seen.questions).toBe(1)
  expect(seen.moves.length).toBe(0)
})

test('a changed topic that still fits its section asks nothing', async ($, on) => {
  const world = { own: { group: { id: LIFE.id } }, before: { title: 'Кавоварка', kept: [] } }
  const seen = setWorld(on, world)
  await finish($ as never)
  expect(seen.questions).toBe(0)
  expect(seen.moves.length).toBe(0)
})

test('a pinned session is never moved', async ($, on) => {
  const seen = setWorld(on, { own: { pinned: true } })
  await finish($ as never)
  expect(seen.moves.length).toBe(0)
})

test('no session is filed or asked about while filing is off', async ($, on) => {
  const seen = setWorld(on, { isFilingOff: true, before: { title: 'Кавоварка', kept: [] } })
  await finish($ as never)
  expect(seen.moves.length).toBe(0)
  expect(seen.questions).toBe(0)
})
