// The few Firestore calls this site needs, over plain HTTPS. What each person may do is decided by
// firestore.rules on Google's side, never here.
import config from '../data/firebase.json'
import { Refused, idToken } from './account'

export type Doc<T = Record<string, unknown>> = { id: string; version: string; data: T }
const home = 'projects/' + config.projectId + '/databases/(default)/documents'
const endpoint = 'https://firestore.googleapis.com/v1/' + home
/** The rules said no: not a member, not approved, or the site's rules are older than this page. */
export class Denied extends Refused {}
export class Conflict extends Error {}

type Value = { stringValue?: string; booleanValue?: boolean; integerValue?: string; timestampValue?: string; arrayValue?: { values?: Value[] } }
function encode(v: unknown): Value {
  if (v instanceof Date) return { timestampValue: v.toISOString() }
  if (typeof v === 'boolean') return { booleanValue: v }
  if (typeof v === 'number') return { integerValue: String(v) }
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encode) } }
  return { stringValue: String(v) }
}
function decode(v: Value): unknown {
  if (v.timestampValue !== undefined) return v.timestampValue
  if (v.booleanValue !== undefined) return v.booleanValue
  if (v.integerValue !== undefined) return Number(v.integerValue)
  if (v.arrayValue) return (v.arrayValue.values || []).map(decode)
  return v.stringValue
}
type Raw = { name: string; updateTime: string; fields?: Record<string, Value> }
const doc = <T>(raw: Raw): Doc<T> => ({
  id: raw.name.split('/').pop()!,
  version: raw.updateTime,
  data: Object.fromEntries(Object.entries(raw.fields || {}).map(([k, v]) => [k, decode(v)])) as T,
})
async function call(path: string, body?: object, open = false) {
  const token = open ? '' : await idToken()
  const response = await fetch(endpoint + path, {
    method: body ? 'POST' : 'GET',
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: 'Bearer ' + token }) },
    body: body && JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(body ? 15000 : 10000),
  })
  if (response.ok) return response.json()
  if (response.status === 404) return null
  if ([401, 403].includes(response.status)) throw new Denied('You don’t have access to this.')
  // 409 and 400 FAILED_PRECONDITION both mean that the record isn't the one this page last saw.
  if (response.status === 409 || (await response.text()).includes('FAILED_PRECONDITION')) throw new Conflict('This changed elsewhere. Reload and compare before retrying.')
  throw Error(response.status === 429 ? 'The free daily limit is used up. Try again tomorrow.' : 'The campaign service didn’t answer. Try again in a moment.')
}
export async function read<T>(path: string): Promise<Doc<T> | null> {
  const raw = await call('/' + path)
  return raw && doc<T>(raw)
}
/** `open` reads public records without saying who is asking. */
export async function list<T>(path: string, open = false): Promise<Doc<T>[]> {
  const rows: Doc<T>[] = []
  let page = ''
  do {
    const data = await call('/' + path + '?pageSize=300' + (page ? '&pageToken=' + encodeURIComponent(page) : ''), undefined, open)
    rows.push(...(data?.documents || []).map((d: Raw) => doc<T>(d)))
    page = data?.nextPageToken
  } while (page)
  return rows
}
export async function where<T>(parent: string, collectionId: string, field: string, value: string): Promise<Doc<T>[]> {
  const rows = await call((parent && '/' + parent) + ':runQuery', {
    structuredQuery: { from: [{ collectionId }], where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: encode(value) } } },
  })
  return rows.flatMap((r: { document?: Raw }) => (r.document ? [doc<T>(r.document)] : []))
}
export type Write = {
  path: string
  /** Left out to delete the record. */
  data?: Record<string, unknown>
  /** Fields the server fills with its own time. */
  stamp?: string[]
  /** Change only the given fields and keep the rest. */
  merge?: boolean
  /** The version this page last saw, or false when there should be none. Left out, any will do. */
  expect?: string | false
}
/** Everything in one call happens together or not at all. Returns the new versions. */
export async function commit(...writes: Write[]): Promise<string[]> {
  const result = await call(':commit', {
    writes: writes.map(({ path, data, stamp, merge, expect }) => ({
      ...(data ? { update: { name: home + '/' + path, fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, encode(v)])) } } : { delete: home + '/' + path }),
      ...(data && merge && { updateMask: { fieldPaths: Object.keys(data) } }),
      ...(stamp && { updateTransforms: stamp.map((fieldPath) => ({ fieldPath, setToServerValue: 'REQUEST_TIME' })) }),
      ...(expect !== undefined && { currentDocument: expect ? { updateTime: expect } : { exists: false } }),
    })),
  })
  if (!result) throw new Conflict('This no longer exists. Reload and try again.')
  return writes.map((_, i) => result.writeResults?.[i]?.updateTime || result.commitTime)
}
