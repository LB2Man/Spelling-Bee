// Conversations, character profiles and documents, kept in this browser. When the browser offers no database,
// such as in some private windows, everything still works until the page closes.
type Store = 'conversations' | 'characters' | 'documents'
type Row = { id: string }
const memory: Record<Store, Map<string, Row>> = { conversations: new Map(), characters: new Map(), documents: new Map() }
let opening: Promise<IDBDatabase | null> | undefined

const open = () =>
  (opening ??= new Promise((resolve) => {
    try {
      const request = indexedDB.open('spelling-bee', 1)
      request.onupgradeneeded = () => {
        for (const name of Object.keys(memory)) if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name, { keyPath: 'id' })
      }
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close()
        resolve(request.result)
      }
      request.onerror = request.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  }))
async function run<T>(store: Store, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open()
  if (!db) throw Error('No database')
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode)
    const request = work(transaction.objectStore(store))
    transaction.oncomplete = () => resolve(request.result as T)
    transaction.onerror = transaction.onabort = () => reject(transaction.error)
  })
}
export async function all<T extends Row>(store: Store): Promise<T[]> {
  try {
    return await run<T[]>(store, 'readonly', (s) => s.getAll())
  } catch {
    return [...memory[store].values()] as T[]
  }
}
/** Resolves to false when the row will be lost once the page closes. */
export async function save(store: Store, row: Row) {
  try {
    await run(store, 'readwrite', (s) => s.put(row))
    return true
  } catch {
    memory[store].set(row.id, row)
    return false
  }
}
export async function remove(store: Store, id: string) {
  memory[store].delete(id)
  await run(store, 'readwrite', (s) => s.delete(id)).catch(() => {})
}
