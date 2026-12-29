import type { EngineInterface } from 'claude-code'

export type Host = 'desktop' | 'vscode' | 'terminal'

const HOSTS: ReadonlyMap<string, Host> = new Map([
  ['claude-desktop', 'desktop'],
  ['claude-vscode', 'vscode'],
  ['cli', 'terminal'],
])

export const hostNamed = (entrypoint: string): Host | null => HOSTS.get(entrypoint) ?? null

export async function hostOf($: EngineInterface): Promise<Host | null> {
  return hostNamed((await $.env.get('CLAUDE_CODE_ENTRYPOINT')) ?? '')
}
