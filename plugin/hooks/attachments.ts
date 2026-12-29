import type { EngineInterface, PromptSubmitAttachment, PromptSubmitInput } from 'claude-code'

import { ATTACHMENTS_FOLDER } from './constants'
import { homeFolder } from './files'

export type Attached = { name: string; mediaType: string; base64: string; isImage: boolean }

const MIME_SEPARATOR = '/'
const PATH_SEPARATOR = /\//g

async function readAll($: EngineInterface, id: string): Promise<{ mediaType: string; base64: string }> {
  let base64 = ''
  let mediaType = ''
  for (let offset: number | undefined = 0; offset !== undefined; ) {
    const slice = await $.prompt.media({ id, offset })
    if (slice.base64 === undefined) throw new Error(`Вкладення не читається: ${slice.deny ?? slice.unreadable}`)
    base64 += slice.base64
    mediaType = slice.mediaType
    offset = slice.next
  }
  return { mediaType, base64 }
}

async function readOne($: EngineInterface, item: PromptSubmitAttachment, index: number): Promise<Attached> {
  if (!item.id) throw new Error('Вкладення не читається: немає ідентифікатора')
  const { mediaType, base64 } = await readAll($, item.id)
  const name = item.filename ?? `${item.type}-${index + 1}.${mediaType.split(MIME_SEPARATOR)[1]}`
  return { name, mediaType, base64, isImage: item.type === 'image' }
}

export async function readAttachments($: EngineInterface, e: PromptSubmitInput): Promise<readonly Attached[]> {
  return Promise.all((e.attachments ?? []).map((item, index) => readOne($, item, index)))
}

export async function saveAttachments($: EngineInterface, attached: readonly Attached[]): Promise<readonly string[]> {
  const folder = `${await homeFolder($, ATTACHMENTS_FOLDER)}/${await $.clock.now()}`
  return Promise.all(attached.map(async ({ name, base64 }, index) => {
    const path = `${folder}/${index + 1}-${name.replace(PATH_SEPARATOR, '_')}`
    await $.fs.write(path, { base64 })
    return path
  }))
}
