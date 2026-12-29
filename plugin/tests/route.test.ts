import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { typedText } from '../hooks/text'

const OLD_ID = 'aaaaaaaa-0000-0000-0000-000000000001'
const OLD_SESSION = 'local_old'
const NEW_SESSION = 'local_new'
const QUESTION = 'які лінзи для окулярів мені краще взяти?'

type World = { place: string; answer: string; entrypoint?: string; hasPast?: boolean; isEmpty?: boolean; isBroken?: boolean; quote?: string; isClaudes?: boolean; canStart?: boolean; drafted?: object; hasSections?: boolean; isInterrupted?: boolean; draft?: string; hasNoBox?: boolean }
type Seen = { filled: string[]; asked: string[]; checks: string[]; calls: string[]; ran: string[]; toasts: string[]; entered: { text: string; context?: readonly string[] }[] }

const reply = (value: unknown) => ({ value: { isAnswered: true as const, text: JSON.stringify(value), usage: {} } })

const said = (role: string, text: string): string => JSON.stringify({ role, at: '2026-11-24T10:00:00Z', text })

function processOutput(argv: readonly string[], world: World): string {
  if (argv.some(part => part.includes('--json'))) return world.hasPast === false ? '' : JSON.stringify({ path: `/home/.claude/projects/p/${OLD_ID}.jsonl`, role: world.isClaudes ? 'assistant' : 'user', at: '2026-11-24T10:00:00Z', text: 'скільки коштують лінзи?' })
  if (argv.includes('*.jsonl')) return `1798000000 /home/.claude/projects/p/${OLD_ID}.jsonl\n1798000001 /home/.claude/projects/p/own.jsonl\n`
  if (argv.includes('local_*.json')) return `${JSON.stringify({ sessionId: OLD_SESSION, cliSessionId: OLD_ID, title: 'Лінзи' })}\n`
  if (argv.includes('/home/.claude/projects/p/own.jsonl')) return world.isEmpty ? '' : said('user', 'яку кавоварку взяти?')
  return [said('user', 'скільки коштують лінзи?'), said('assistant', 'FOKUS, від 38 євро'), said('user', 'а парфуми?'), said('assistant', 'Lanvin')].join('\n')
}

const desktopReply = (value: unknown) => ({ value: { isError: false, content: [{ type: 'text', text: JSON.stringify(value) }] } }) as never

function setWorld(on: On, world: World): Seen {
  const seen: Seen = { filled: [], asked: [], checks: [], calls: [], ran: [], toasts: [], entered: [] }
  mock.clock(on)
  mock.store(on, world.drafted ? { drafted: world.drafted } : {})
  on('fs.exists', () => ({ value: false }))
  mock.env(on, { HOME: '/home', CLAUDE_CODE_ENTRYPOINT: world.entrypoint ?? 'claude-desktop' })
  on('session.id', () => ({ value: 'own' }))
  on('session.cwd', () => ({ value: '/home/notes' }))
  on('tool.list', () => ({ value: world.canStart === false ? [] : [{ name: 'mcp__ccd_session__start_session' }] }) as never)
  on('process.run', (_, e) => {
    seen.ran.push(e.argv.join(' '))
    return { value: { exitCode: 0, stdout: processOutput(e.argv, world), stderr: '', isStdoutTruncated: false, isStderrTruncated: false } } as never
  })
  on('model.complete', (_, e) => {
    if (world.isBroken) return { value: { isAnswered: false, reason: 'aborted' } } as never
    const system = String(e.system)
    if (system.includes('that contain the search words')) return reply({ sessions: [{ id: OLD_ID, quote: world.quote ?? 'коштують лінзи' }] }) as never
    if (system.includes('Return the numbers')) return reply({ numbers: [1] }) as never
    if (system.includes('proposal')) return reply({ section: 'cg-life', proposal: null }) as never
    seen.checks.push(JSON.stringify(e))
    return reply({ place: world.place, name: 'Лінзи', words: ['лінз', 'lens'] }) as never
  })
  on('tool.call', { tool: 'AskUserQuestion' }, (_, e) => {
    const [asked] = (e as unknown as { questions: { question: string }[] }).questions
    seen.asked.push(JSON.stringify(e))
    if (world.isInterrupted) return { deny: 'closed' } as never
    return { result: { questions: [], answers: { [asked?.question ?? '']: world.answer } } } as never
  })
  on('mcp.call', (_, e) => {
    seen.calls.push(JSON.stringify(e))
    const tool = (e as unknown as { tool: string }).tool
    if (tool === 'get_session') return desktopReply({ title: null, group: { id: 'cg-1' } })
    if (tool === 'list_sections') return desktopReply(world.hasSections ? [{ id: 'cg-life', kind: 'manual', name: 'Життя', session_count: 0 }] : [])
    return { value: { isError: false, content: [{ type: 'text', text: `Started ${NEW_SESSION}` }] } } as never
  })
  on('prompt.read', () => ({ value: { text: world.draft ?? '', cursor: 0 } }) as never)
  on('prompt.fill', (_, e) => {
    if (world.hasNoBox) return { isFilled: false } as never
    seen.filled.push(e.text)
    return { isFilled: true } as never
  })
  on('ui.toast', (_, e) => {
    seen.toasts.push(JSON.stringify(e))
    return { value: undefined } as never
  })
  on('prompt.submit', (_, e) => {
    seen.entered.push({ text: e.text, context: e.context })
    return { text: e.text }
  })
  return seen
}

test('a message on the same matter goes through without a question', async ($, on) => {
  const seen = setWorld(on, { place: 'topic', answer: '' })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.asked.length).toBe(0)
  expect(seen.entered.length).toBe(1)
})

test('choosing the old session sends the question there and not here', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', answer: 'Лінзи (2026-12-23)' })
  const result = await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.asked.length).toBe(1)
  expect(seen.entered.length).toBe(0)
  expect(seen.calls[0]?.includes('send_message') && seen.calls[0].includes(OLD_SESSION) && seen.calls[0].includes(QUESTION)).toBe(true)
  expect(Boolean(result.drop)).toBe(true)
})

test('a new session gets the question and learns about the old one', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', answer: 'Нова сесія' })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.entered.length).toBe(0)
  expect(seen.calls[0]?.includes('start_session') && seen.calls[0].includes(OLD_SESSION)).toBe(true)
  expect(seen.calls[1]?.includes('detach_session') && seen.calls[1].includes(NEW_SESSION)).toBe(true)
  expect(seen.calls[2]?.includes('move_sessions') && seen.calls[2].includes(NEW_SESSION) && seen.calls[2].includes('"sessions"')).toBe(true)
})

test('staying here keeps the message and points to the old session', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', answer: 'Залишитися тут' })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.calls.length).toBe(0)
  expect(seen.entered[0]?.text).toBe(QUESTION)
  expect(seen.entered[0]?.context?.[0]?.includes(OLD_SESSION)).toBe(true)
})

test('a failed check never loses the message', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', isBroken: true, answer: '' })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.entered.length).toBe(1)
})

test('only the question itself is read from a handed-over message', () => {
  const started = `Background:\n[session-router] note\n\nold passage\n\nTask:\n${QUESTION}\n\nShared notes folder for this group of sessions (outside)`
  expect(typedText(started)).toBe(QUESTION)
  expect(typedText(`[session-router] note\n\n${QUESTION}`)).toBe(QUESTION)
  expect(typedText(QUESTION)).toBe(QUESTION)
})

test('a script run is not checked', async ($, on) => {
  const seen = setWorld(on, { entrypoint: 'sdk-cli', place: 'matter', answer: 'Нова сесія' })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.asked.length).toBe(0)
  expect(seen.entered.length).toBe(1)
})

test('a short message typed while Claude works is checked too', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', answer: 'Залишитися тут' })
  await $.prompt.submit({ text: 'а лінзи?', wait: false, turnId: 'running', origin: { kind: 'composer' } } as never)
  expect(seen.asked.length).toBe(1)
})

test('pasted text counts as part of the message', () => {
  const pasted = '<pasted_content id="1">рецепт</pasted_content> що це?'
  expect(typedText(pasted)).toBe(pasted)
})

test('a small question is answered where it was asked', async ($, on) => {
  const seen = setWorld(on, { place: 'small', answer: 'Нова сесія' })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.asked.length).toBe(0)
  expect(seen.entered.length).toBe(1)
})

test('the agent gets only the matching exchange, word for word', async ($, on) => {
  setWorld(on, { place: 'topic', answer: '' })
  const answer = JSON.stringify(await $.tool.call({ tool: 'mcp__session-router__past_discussions', looking_for: 'лінзи', words: ['лінз'] } as never))
  expect(answer.includes('FOKUS, від 38 євро')).toBe(true)
  expect(answer.includes('Lanvin')).toBe(false)
})

test('a first message about a known matter offers its session', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', isEmpty: true, answer: 'Лінзи (2026-12-23)' })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.asked[0]?.includes('Нова сесія')).toBe(false)
  expect(seen.calls[0]?.includes('send_message')).toBe(true)
})

test('a first message about a new matter is simply answered', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', isEmpty: true, hasPast: false, answer: '' })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.asked.length).toBe(0)
  expect(seen.entered.length).toBe(1)
})

test('a new matter without a past session offers a new one', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', hasPast: false, answer: 'Нова сесія' })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.calls[0]?.includes('start_session')).toBe(true)
  expect(seen.calls[0]?.includes(OLD_SESSION)).toBe(false)
})

test('a session without start_session opens a new one by link, with the text in it', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', hasPast: false, canStart: false, answer: 'Нова сесія' })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.ran.includes(`/usr/bin/open claude://code/new?folder=${encodeURIComponent('/home/notes')}&q=${encodeURIComponent(QUESTION)}`)).toBe(true)
  expect(seen.calls.length).toBe(0)
  expect(seen.entered.length).toBe(0)
})

test('the drafted session gets the name, the section and the background at once, and is not asked again', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', isEmpty: true, answer: '', drafted: { text: QUESTION, title: 'Лінзи', note: 'про кавоварку' } })
  await $.prompt.submit({ text: `<pasted_content id="a"> ${QUESTION} </pasted_content>`, wait: false, origin: { kind: 'composer' } } as never)
  await new Promise(done => done(undefined))
  expect(seen.asked.length).toBe(0)
  expect(seen.checks.length).toBe(0)
  expect(seen.entered[0]?.context?.includes('про кавоварку')).toBe(true)
  expect(seen.calls[0]?.includes('set_session_title') && seen.calls[0].includes('Лінзи')).toBe(true)
})

const MICROTASKS = 500

async function settled(): Promise<void> {
  for (let turn = 0; turn < MICROTASKS; turn += 1) await Promise.resolve()
}

const filedAs = (seen: Seen, sessionId: string): boolean =>
  seen.calls.some(call => call.includes('move_sessions') && call.includes('cg-life') && call.includes(sessionId))

test('a started session and a drafted one are both filed before any answer', async ($, on) => {
  const world: World = { place: 'matter', hasPast: false, hasSections: true, answer: 'Нова сесія', drafted: { text: 'інше питання', title: 'Інше', note: 'n' } }
  const seen = setWorld(on, world)
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  await settled()
  expect(filedAs(seen, NEW_SESSION)).toBe(true)
  world.isEmpty = true
  await $.prompt.submit({ text: 'інше питання', wait: false, origin: { kind: 'composer' } } as never)
  await settled()
  expect(filedAs(seen, 'self')).toBe(true)
})

test('another first message leaves the draft alone', async ($, on) => {
  const seen = setWorld(on, { place: 'small', isEmpty: true, answer: '', drafted: { text: 'щось інше', title: 'Інше', note: 'n' } })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.checks.length).toBe(1)
  expect(seen.calls.length).toBe(0)
})

test('a question closed without a choice returns the message to the box and keeps nothing', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', answer: '', isInterrupted: true })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.entered.length).toBe(0)
  expect(seen.filled).toEqual([QUESTION, QUESTION])
  expect(seen.asked.length).toBe(2)
  expect(seen.checks[1]).toBe(seen.checks[0])
})

test('a returned message goes after what the person has typed since', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', answer: '', isInterrupted: true, draft: 'ще одне' })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.filled).toEqual([`\n\n${QUESTION}`])
})

test('a message that cannot be put back is shown in full', async ($, on) => {
  setWorld(on, { place: 'matter', answer: '', isInterrupted: true, hasNoBox: true })
  const result = await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(result.drop?.includes(QUESTION)).toBe(true)
})

test('a failed move says why and the message is answered here', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', hasPast: false, canStart: false, answer: 'Нова сесія' })
  await $.prompt.submit({ text: QUESTION.repeat(400), wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.toasts.some(toast => toast.includes('текст довший за 14336 символів'))).toBe(true)
  expect(seen.entered.length).toBe(1)
})

test('a matter only Claude named is found, and the words are marked as Claude\'s', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', isClaudes: true, answer: 'Залишитися тут' })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.asked[0]?.includes('Claude писав: «коштують лінзи»')).toBe(true)
})

test('the question shows the words the person used in the old session', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', answer: 'Залишитися тут' })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.asked[0]?.includes('«коштують лінзи»')).toBe(true)
})

test('words the person never wrote are not shown as theirs', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', quote: 'вигадані слова', answer: 'Залишитися тут' })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.asked[0]?.includes('вигадані слова')).toBe(false)
})

test('a matter kept here is part of the topic for the next message', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', answer: 'Залишитися тут' })
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  await $.prompt.submit({ text: 'а доставка?', wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.checks[0]?.includes('kept here by the person: (none)')).toBe(true)
  expect(seen.checks[1]?.includes('kept here by the person: Лінзи')).toBe(true)
})

test('staying with another matter makes the section be reviewed after the answer', async ($, on) => {
  const seen = setWorld(on, { place: 'matter', answer: 'Залишитися тут' })
  on('turn.complete', () => ({ text: '' }))
  await $.prompt.submit({ text: QUESTION, wait: false, origin: { kind: 'composer' } } as never)
  await $.turn.complete({ reason: 'answer', answer: '', turnId: 't' } as never)
  expect(seen.calls.some(call => call.includes('list_sections'))).toBe(true)
})
