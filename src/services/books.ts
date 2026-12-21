import type { Book } from '../types'
export function get(key: string) {
  try {
    return localStorage.getItem('bee:' + key)
  } catch {
    return null
  }
}
export function put(key: string, val: string) {
  try {
    localStorage.setItem('bee:' + key, val)
    return true
  } catch {
    return false
  }
}
export function readBooks(): Book[] {
  const raw = get('books')
  if (!raw) return []
  const books = JSON.parse(raw)
  if (!Array.isArray(books)) throw Error('Invalid spellbook data')
  return books.map((b) => ({ ...validateBook(b), id: checkId(b.id) }))
}
function checkId(s: unknown) {
  if (typeof s !== 'string' || !/^[a-z0-9-]{1,128}$/.test(s)) throw Error('Invalid ID')
  return s
}
function ids(a: unknown) {
  if (!Array.isArray(a) || a.length > 10000 || new Set(a).size !== a.length)
    throw Error('Expected unique spell IDs')
  return a.map(checkId)
}
function validateBook(data: Partial<Book>) {
  if (typeof data?.name !== 'string' || !data.name.trim() || data.name.trim().length > 60)
    throw Error('Invalid spellbook name')
  const spells = ids(data.spells),
    prepared = ids(data.prepared)
  const known = new Set(spells)
  if (prepared.some((id) => !known.has(id))) throw Error('Prepared spells must be saved first')
  return { name: data.name.trim(), spells, prepared }
}
export function importBook(str: string, known: Set<string>): Book {
  const item = JSON.parse(str)
  if (item?.format !== 'spelling-bee' || item?.version !== 1)
    throw Error('Expected a Spelling Bee version 1 export')
  const b = validateBook(item.book)
  if (b.spells.some((id) => !known.has(id))) throw Error('The file contains unknown spell IDs')
  return { ...b, id: crypto.randomUUID() }
}
export function serialize(book: Book) {
  return JSON.stringify({ format: 'spelling-bee', version: 1, book: validateBook(book) }, null, 2)
}
export function download(book: Book) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([serialize(book)], { type: 'application/json' }))
  link.download = (book.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Spellbook') + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
