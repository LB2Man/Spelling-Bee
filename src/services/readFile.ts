import { MAX_BYTES, MAX_PAGES, clip, docxText, kindOf, type Doc } from '../utils/documents.mjs'

/** A problem to show the player as it is. */
export class ReadError extends Error {}

/** Read a file on this device. Nothing is uploaded. */
export async function readDocument(file: File, progress: (text: string) => void, signal: AbortSignal): Promise<Doc> {
  const kind = kindOf(file.name, file.type)
  if (!kind) throw new ReadError('Choose a PDF, Word (.docx), Markdown or text file.')
  if (file.size > MAX_BYTES) throw new ReadError('This file is over 15 MB. Try a shorter one, or paste the part that matters.')
  progress('Opening ' + file.name + '…')
  let pages: { page: number; text: string }[] = []
  let fields: Record<string, string> | undefined
  let more = false
  if (kind === 'pdf') ({ pages, fields, more } = await readPdf(await file.arrayBuffer(), progress, signal))
  else if (kind === 'docx')
    pages = [{ page: 0, text: await docxText(await file.arrayBuffer()).catch(() => { throw new ReadError('This Word file could not be read. Save it again as .docx, or paste the text.') }) }]
  else pages = [{ page: 0, text: await file.text() }]
  const clipped = clip(pages)
  if (!clipped.pages.length && !Object.keys(fields || {}).length)
    throw new ReadError(kind === 'pdf' ? 'This PDF has no text, so it is probably a scan. Beeatrice can’t read scans yet. Paste the text instead.' : 'This file is empty.')
  return { id: crypto.randomUUID(), name: file.name.slice(0, 120), kind, pages: clipped.pages, fields, added: Date.now(), cut: clipped.cut || more }
}

async function readPdf(data: ArrayBuffer, progress: (text: string) => void, signal: AbortSignal) {
  // Loaded only when someone opens a PDF. The standalone file doesn't include it.
  let pdf: typeof import('pdfjs-dist')
  try {
    pdf = await import('pdfjs-dist')
    pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  } catch {
    throw new ReadError('The PDF reader could not load. Check your connection, or paste the text instead.')
  }
  const task = pdf.getDocument({ data, isEvalSupported: false } as Parameters<typeof pdf.getDocument>[0])
  const stop = () => void task.destroy()
  signal.addEventListener('abort', stop)
  try {
    const doc = await task.promise
    const pages: { page: number; text: string }[] = []
    const fields: Record<string, string> = {}
    const count = Math.min(doc.numPages, MAX_PAGES)
    for (let n = 1; n <= count; n++) {
      signal.throwIfAborted()
      progress('Reading page ' + n + ' of ' + count + '…')
      const page = await doc.getPage(n)
      const { items } = await page.getTextContent()
      let text = ''
      for (const item of items) if ('str' in item) text += item.str + (item.hasEOL ? '\n' : ' ')
      for (const a of await page.getAnnotations())
        if (a.fieldName && typeof a.fieldValue === 'string' && a.fieldValue.trim() && Object.keys(fields).length < 600)
          fields[String(a.fieldName).slice(0, 80)] = a.fieldValue.slice(0, 20000)
      pages.push({ page: n, text })
      page.cleanup()
    }
    return { pages, fields, more: doc.numPages > count }
  } catch (error) {
    if (signal.aborted) throw error
    throw new ReadError((error as Error)?.name === 'PasswordException' ? 'This PDF has a password. Remove it first, or paste the text.' : 'This PDF could not be read. Try saving it again, or paste the text.')
  } finally {
    signal.removeEventListener('abort', stop)
    void task.destroy()
  }
}
