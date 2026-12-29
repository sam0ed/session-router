import type { EngineInterface } from 'claude-code'

import type { NewSection, Said, Section, SectionChoice, Topic } from '../types'
import { CAREFUL_MODEL } from './constants'
import { dialogOf } from './files'
import { askModel } from './model'
import { SECTION_SYSTEM } from './prompts'
import { flat } from './text'

const NONE = '(none)'

const NEW_SECTION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: { name: { type: 'string' }, sessions: { type: 'array', items: { type: 'string' } } },
  required: ['name', 'sessions'],
}

const SECTION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: { section: { type: 'string' }, proposal: { anyOf: [NEW_SECTION_SCHEMA, { type: 'null' }] } },
  required: ['section', 'proposal'],
}

type Reply = { section: string; proposal: { name: string; sessions: string[] } | null }

const describe = ({ id, name, sessions }: Section): string =>
  [`## ${id} | ${name}`, ...sessions.map(({ sessionId, title }) => `- ${sessionId} | ${flat(title)}`)].join('\n')

function sessionText({ title, kept }: Topic, current: Section | null, dialog: readonly Said[]): string {
  const typed = dialog.filter(({ role }) => role === 'user').map(({ text }) => `- ${text}`)
  return `THE SESSION:\ntitle: ${title ?? NONE}\nnow in section: ${current?.id ?? NONE}\nother matters the person chose to keep in it: ${kept.join('; ') || NONE}\nwhat the person wrote in it, in order:\n${typed.join('\n')}`
}

function readProposal({ proposal }: Reply, sections: readonly Section[]): NewSection | null {
  if (!proposal) return null
  const sessions = sections.flatMap(section => section.sessions).filter(({ sessionId }) => proposal.sessions.includes(sessionId))
  return { name: flat(proposal.name), sessions }
}

export async function chooseSection($: EngineInterface, id: string, topic: Topic, current: Section | null, sections: readonly Section[]): Promise<SectionChoice> {
  const prompt = `SECTIONS:\n${sections.map(describe).join('\n\n')}\n\n${sessionText(topic, current, await dialogOf($, id))}`
  const reply = (await askModel($, { model: CAREFUL_MODEL, system: SECTION_SYSTEM, prompt, schema: SECTION_SCHEMA })) as Reply
  const section = sections.find(listed => listed.id === reply.section)
  if (!section) throw new Error(`Unknown section: ${reply.section}`)
  return { section, proposal: readProposal(reply, sections) }
}
