import { useMemo, useState, useEffect, useRef } from 'react'
import {
  BookOpen,
  Library,
  HelpCircle,
  Plus,
  Check,
  Download,
  Upload,
  Trash2,
  Copy,
  Pencil,
  ChevronDown,
  Star,
  CircleCheck,
  X,
  TriangleAlert,
} from 'lucide-react'
import { Dialog, Empty, Guide } from '../components/Common'
import { Filters } from '../components/Filters'
import { SpellRows } from '../components/SpellRows'
import { Artwork } from '../components/Icons'
import {
  buildIndex,
  configure,
  empty,
  readPref,
  writePref,
} from '../utils/library'
import { get, put, readBooks, importBook, download } from '../services/books'
import type { Catalog, Spell, Pref, Book, Mode } from '../types'
import { Beeatrice } from '../components/Beeatrice'

type Popup =
  | { type: 'create' | 'choose'; spell?: Spell }
  | { type: 'rename' | 'delete' | 'duplicate'; book: Book }
  | { type: 'remove'; book: Book; spell: Spell }
  | { type: 'guide' }
  | { type: 'copy' | 'error'; text: string }
function toggle<T>(arr: T[], item: T) {
  return arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item]
}
const local = location.protocol === 'file:'
const params = new URLSearchParams(
  local ? location.hash.slice(1) : location.search,
)
function initBooks() {
  try {
    return { books: readBooks(), error: false }
  } catch {
    return { books: [], error: true }
  }
}
import { DM } from '../components/DM'
import { combine, type Changes } from '../services/campaign'
export function App({
  base,
  initialChanges,
  failed,
}: {
  base: Catalog
  initialChanges: Changes
  failed: boolean
}) {
  const [changes, updateCampaign] = useState(initialChanges)
  const catalog = useMemo(() => combine(base, changes), [base, changes])
  const { spells, disabled } = catalog
  const search = useMemo(() => {
    configure(spells)
    return buildIndex(spells)
  }, [spells])
  const [initial] = useState(initBooks)
  const [books, store] = useState(initial.books)
  const [current, choose] = useState(get('current') || '')
  const [shelf, switchPage] = useState(params.has('books'))
  const book = shelf
    ? books.find((b) => b.id === current) || books[0]
    : undefined
  const [modal, open] = useState<Popup | null>(null)
  const close = () => open(null)
  const [warn, setWarn] = useState(false)
  const [message, notify] = useState('')
  const timeout = useRef(0)
  const file = useRef<HTMLInputElement>(null)
  function tell(t: string) {
    clearTimeout(timeout.current)
    notify(t)
    timeout.current = window.setTimeout(() => notify(''), 2800)
  }
  const direct = spells.find((x) => x.id === params.get('spell'))
  const [library, lib] = useState<Pref>(() => {
    if (direct) return { ...empty, q: direct.name }
    const p = readPref(
      !params.size || params.has('books')
        ? new URLSearchParams(get('filters') || '')
        : params,
    )
    delete p.filters.Prepared
    return p
  })
  const [bookPref, changeBookPref] = useState<Pref>(empty)
  const [view, display] = useState<Mode>(() =>
    get('view') === 'cards'
      ? 'cards'
      : get('view') === 'table'
        ? 'table'
        : window.innerWidth < 900
          ? 'cards'
          : 'table',
  )
  const setView = (mode: Mode) => {
    display(mode)
    put('view', mode)
  }
  const [opened, setOpen] = useState<Set<string>>(
    () => new Set(direct ? [direct.id] : []),
  )
  const p = shelf ? bookPref : library
  function set(next: Pref) {
    if (shelf) changeBookPref(next)
    else {
      lib(next)
      put('filters', writePref(next).toString())
    }
  }
  function expand(id: string) {
    setOpen((prev) => new Set(toggle([...prev], id)))
  }
  useEffect(() => {
    const next = shelf
      ? new URLSearchParams({ books: '1' })
      : writePref(library)
    if (!shelf && direct && library.q === direct.name && opened.has(direct.id))
      next.set('spell', direct.id)
    try {
      history.replaceState(
        null,
        '',
        local
          ? '#' + next.toString()
          : location.pathname + (next.size ? '?' + next : ''),
      )
    } catch {
      /* A sandboxed file preview may restrict URL updates. */
    }
    document.title =
      (shelf ? 'My Spellbooks' : 'Spell Library') + ' · Spelling Bee'
  }, [library, shelf, opened, direct])
  useEffect(() => {
    if (params.has('spell') && !direct)
      tell('This spell is unavailable in this campaign.')
    const back = () => location.reload()
    const synced = (e: StorageEvent) => {
      if (e.key === 'bee:books') {
        try {
          store(readBooks())
          close()
        } catch {
          setWarn(true)
        }
      }
    }
    window.addEventListener('popstate', back)
    window.addEventListener('storage', synced)
    return () => {
      window.removeEventListener('popstate', back)
      window.removeEventListener('storage', synced)
    }
  }, [])
  function navigate(next: boolean) {
    if (shelf === next) return
    try {
      history.pushState(
        null,
        '',
        local
          ? next
            ? '#books=1'
            : '#all=1'
          : next
            ? '?books=1'
            : location.pathname,
      )
    } catch {
      /* Navigation still works in memory. */
    }
    switchPage(next)
    window.scrollTo({ top: 0 })
  }
  function pick(id: string) {
    choose(id)
    put('current', id)
    changeBookPref(empty)
  }
  function commit(next: Book[]) {
    if (initial.error) {
      open({
        type: 'error',
        text: 'Stored spellbooks could not be read. No changes were written.',
      })
      return false
    }
    store(next)
    setWarn(!put('books', JSON.stringify(next)))
    return true
  }
  function update(next: Book) {
    return commit(books.map((b) => (b.id === next.id ? next : b)))
  }
  function assign(b: Book, s: Spell) {
    if (b.spells.includes(s.id)) {
      open({ type: 'remove', book: b, spell: s })
      return
    }
    if (update({ ...b, spells: [...b.spells, s.id] })) {
      tell('Saved to ' + b.name)
      close()
    }
  }
  function star(s: Spell) {
    if (book) return assign(book, s)
    if (books.length === 1) return assign(books[0], s)
    open({ type: books.length ? 'choose' : 'create', spell: s })
  }
  const saved = useMemo(() => new Set(books.flatMap((b) => b.spells)), [books])
  const inBook = useMemo(
    () => (book ? new Set(book.spells) : undefined),
    [book],
  )
  const prepared = useMemo(
    () => (book ? new Set(book.prepared) : undefined),
    [book],
  )
  const rows = useMemo(
    () => search(p, saved, inBook, prepared),
    [p, saved, inBook, prepared, search],
  )
  const inactive =
    book?.spells.filter((id) => !spells.some((s) => s.id === id)) || []
  async function share(params: URLSearchParams) {
    if (local) {
      open({ type: 'copy', text: '#' + params.toString() })
      return
    }
    const url = new URL(location.href)
    url.search = params.toString()
    url.hash = ''
    try {
      await navigator.clipboard.writeText(url.href)
      tell('Link copied')
    } catch {
      open({ type: 'copy', text: url.href })
    }
  }
  async function upload(f?: File) {
    if (!f) return
    try {
      if (f.size > 1000000) throw Error('The spellbook file exceeds 1 MB.')
      const b = importBook(
        await f.text(),
        new Set([...spells, ...disabled].map((s) => s.id)),
      )
      if (books.some((x) => x.name === b.name))
        b.name = b.name.slice(0, 49) + ' (imported)'
      if (commit([...books, b])) {
        pick(b.id)
        tell('Imported ' + b.name)
      }
    } catch (e) {
      open({
        type: 'error',
        text:
          e instanceof SyntaxError
            ? 'Choose a JSON file exported from Spelling Bee.'
            : (e as Error).message,
      })
    }
  }
  function dialog(m: Popup) {
    switch (m.type) {
      case 'guide':
        return <Guide close={close} />
      case 'copy':
        return (
          <Dialog title={local ? 'Offline link' : 'Copy link'} close={close}>
            {local && (
              <p>
                Append this ending to the same offline file’s address. To share
                a public link, open the hosted site.
              </p>
            )}
            <input
              className="field"
              value={m.text}
              readOnly
              onFocus={(e) => e.target.select()}
              autoFocus
            />
          </Dialog>
        )
      case 'error':
        return (
          <Dialog title="Couldn’t save spellbook" close={close}>
            <p role="alert">{m.text}</p>
            <button className="btn" onClick={close}>
              Close
            </button>
          </Dialog>
        )
      case 'choose':
        return (
          <Dialog title="Choose a spellbook" close={close}>
            <p>{m.spell?.name}</p>
            <div className="scroll choices">
              {books.map((b) => (
                <button
                  className="btn"
                  key={b.id}
                  onClick={() => assign(b, m.spell!)}
                >
                  <BookOpen size={18} />
                  <span>{b.name}</span>
                  {b.spells.includes(m.spell!.id) ? (
                    <Trash2 className="red" size={18} />
                  ) : (
                    <Plus size={18} />
                  )}
                </button>
              ))}
            </div>
            <button
              className="btn gold"
              onClick={() => open({ type: 'create', spell: m.spell })}
            >
              <Plus size={18} />
              New spellbook
            </button>
          </Dialog>
        )
      case 'remove':
      case 'delete': {
        const b = m.book,
          removing = m.type === 'remove'
        return (
          <Dialog
            title={removing ? 'Remove spell?' : 'Delete spellbook?'}
            close={close}
          >
            <p>
              {removing
                ? 'Remove ' + m.spell.name + ' from “' + b.name + '”?'
                : 'Delete “' +
                  b.name +
                  '” and its prepared list? This cannot be undone.'}
            </p>
            <div className="dialogFoot">
              <button className="btn" onClick={close}>
                Cancel
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  if (removing) {
                    if (
                      !update({
                        ...b,
                        spells: b.spells.filter((id) => id !== m.spell.id),
                        prepared: b.prepared.filter((id) => id !== m.spell.id),
                      })
                    )
                      return
                  } else {
                    const remaining = books.filter((x) => x.id !== b.id)
                    if (!commit(remaining)) return
                    pick(remaining[0]?.id || '')
                  }
                  tell(removing ? 'Spell removed' : 'Spellbook deleted')
                  close()
                }}
              >
                <Trash2 size={16} />
                {removing ? 'Remove spell' : 'Delete spellbook'}
              </button>
            </div>
          </Dialog>
        )
      }
      default: {
        const rename = m.type === 'rename',
          duplicate = m.type === 'duplicate'
        const title = rename
          ? 'Rename spellbook'
          : duplicate
            ? 'Duplicate spellbook'
            : 'New spellbook'
        return (
          <Dialog title={title} close={close}>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const field = e.currentTarget.elements.namedItem(
                  'name',
                ) as HTMLInputElement
                const name = field.value.trim()
                if (!name) {
                  field.setCustomValidity('Enter a name.')
                  field.reportValidity()
                  return
                }
                if (
                  books.some(
                    (b) =>
                      b.name.toLowerCase() === name.toLowerCase() &&
                      (!rename || m.book.id !== b.id),
                  )
                ) {
                  field.setCustomValidity('Please choose a different name.')
                  field.reportValidity()
                  return
                }
                if (rename) {
                  if (!update({ ...m.book, name })) return
                } else {
                  const b: Book = {
                    id: crypto.randomUUID(),
                    name,
                    spells: duplicate
                      ? [...m.book.spells]
                      : m.type === 'create' && m.spell
                        ? [m.spell.id]
                        : [],
                    prepared: duplicate ? [...m.book.prepared] : [],
                  }
                  if (!commit([...books, b])) return
                  pick(b.id)
                }
                tell(
                  m.type === 'create' && m.spell
                    ? 'Saved to ' + name
                    : rename
                      ? 'Spellbook renamed'
                      : 'Spellbook created',
                )
                close()
              }}
            >
              {m.type === 'create' && m.spell && (
                <p>
                  Save <b>{m.spell.name}</b> to your new spellbook.
                </p>
              )}
              <label>
                Spellbook name
                <input
                  autoFocus
                  className="field"
                  placeholder="Spellbook name"
                  required
                  maxLength={60}
                  name="name"
                  onInput={(e) => e.currentTarget.setCustomValidity('')}
                  defaultValue={
                    rename
                      ? m.book.name
                      : duplicate
                        ? m.book.name.slice(0, 52) + ' (copy)'
                        : ''
                  }
                />
              </label>
              <p className="hint">
                Saved in this browser on this device. Export a copy for backup.
              </p>
              <div className="dialogFoot">
                <button type="button" className="btn" onClick={close}>
                  Cancel
                </button>
                <button className="btn gold">
                  {rename
                    ? 'Rename'
                    : duplicate
                      ? 'Duplicate'
                      : 'spell' in m && m.spell
                        ? 'Create & save'
                        : 'Create spellbook'}
                </button>
              </div>
            </form>
          </Dialog>
        )
      }
    }
  }
  const create = (
    <button className="btn gold" onClick={() => open({ type: 'create' })}>
      <Plus size={18} />
      New spellbook
    </button>
  )
  const load = (
    <button className="btn" onClick={() => file.current?.click()}>
      <Upload size={17} />
      Import
    </button>
  )
  const allSpells = (
    <button className="btn gold" onClick={() => navigate(false)}>
      <Library size={17} />
      Browse all spells
    </button>
  )
  return (
    <>
      {failed && (
        <p role="alert" className="offlineWarning">
          Campaign changes unavailable. Showing the original library. Reload to
          retry.
        </p>
      )}
      <header>
        <div className="wrap topbar">
          <a
            className="brand"
            href={local ? location.pathname + '#all=1' : '?all=1'}
            onClick={(e) => {
              e.preventDefault()
              setOpen(new Set())
              lib(empty)
              put('filters', '')
              navigate(false)
              window.scrollTo({ top: 0 })
            }}
          >
            <img src="./bee.svg" alt="" />
            <span>
              Spelling <b>Bee</b>
            </span>
          </a>
          <nav>
            {[false, true].map((b, i) => (
              <button
                key={i}
                onClick={() => navigate(b)}
                aria-current={shelf === b ? 'page' : undefined}
              >
                {i ? <BookOpen /> : <Library />}
                {i ? 'My Spellbooks' : 'All Spells'}
              </button>
            ))}
          </nav>
          <button
            className="help"
            aria-label="Quick guide"
            onClick={() => open({ type: 'guide' })}
          >
            <HelpCircle size={19} />
            <span>Quick guide</span>
          </button>
        </div>
      </header>
      <main className={'wrap ' + (shelf ? 'shelf' : 'library')}>
        {(initial.error || warn) && (
          <p role="alert" className="note">
            <TriangleAlert size={18} />{' '}
            {initial.error
              ? 'Existing books could not be read. Writes are paused to preserve your data.'
              : 'Browser storage unavailable. Export changes before leaving this page.'}
          </p>
        )}
        <section className="hero">
          <Artwork />
          <h1>
            {shelf ? 'My Spellbooks' : 'Spell Library'}
            <span className="spark" aria-hidden="true">
              ✦
            </span>
          </h1>
          {shelf && (
            <>
              <p>
                Stored in this browser on this device. Export a copy to keep a
                backup.
              </p>
              {book && (
                <div className="bookActions">
                  {create}
                  {load}
                </div>
              )}
            </>
          )}
        </section>
        {shelf && (
          <input
            ref={file}
            type="file"
            hidden
            accept=".json,application/json"
            onChange={(e) => {
              upload(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        )}
        {shelf && !book ? (
          <Empty title="Your first spellbook">
            <p>Start a new collection or bring in a spellbook you exported.</p>
            <div className="bookActions">
              {create}
              {load}
            </div>
          </Empty>
        ) : (
          <>
            {book && (
              <div className="bookBar">
                <label className="bookPicker">
                  <BookOpen size={20} />
                  <span>{book.name}</span>
                  <ChevronDown size={17} />
                  <select
                    aria-label="Current spellbook"
                    value={book.id}
                    onChange={(e) => pick(e.target.value)}
                  >
                    {books.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.spells.length})
                      </option>
                    ))}
                  </select>
                </label>
                <span className="bookCount">
                  <Star size={16} />
                  {book.spells.length} saved <CircleCheck size={16} />
                  {book.prepared.length} prepared
                </span>
                <div className="bookTools">
                  {(
                    [
                      ['Rename', Pencil],
                      ['Duplicate', Copy],
                      ['Export', Download],
                      ['Delete', Trash2],
                    ] as const
                  ).map(([k, I]) => (
                    <button
                      key={k}
                      className={'icon ' + (k === 'Delete' ? 'red' : '')}
                      aria-label={k + ' spellbook'}
                      title={k + ' spellbook'}
                      onClick={() =>
                        k === 'Export'
                          ? download(book)
                          : open({
                              type: k.toLowerCase() as
                                'rename' | 'delete' | 'duplicate',
                              book,
                            })
                      }
                    >
                      <I size={18} />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {!!inactive.length && (
              <p className="hint">
                Unavailable in this campaign ·{' '}
                {inactive
                  .map((id) => disabled.find((x) => x.id === id)?.name || id)
                  .join(', ')}
              </p>
            )}
            {book && book.spells.length === 0 ? (
              <Empty title="No spells saved yet">
                <p>Tap the star beside a spell to add it here.</p>
                {allSpells}
              </Empty>
            ) : (
              <>
                <Filters
                  p={p}
                  set={set}
                  books={shelf}
                  count={rows.length}
                  view={view}
                  setView={setView}
                  share={share}
                />
                {rows.length ? (
                  <SpellRows
                    key={book?.id || 'all'}
                    {...{
                      rows,
                      view,
                      p,
                      set,
                      saved,
                      opened,
                      expand,
                      star,
                      share,
                      prepared,
                    }}
                    prepare={(id) => {
                      if (book)
                        update({ ...book, prepared: toggle(book.prepared, id) })
                    }}
                  />
                ) : (
                  <Empty title="No spells in this hive">
                    <p>Try a different name or loosen your filters.</p>
                    <button className="btn" onClick={() => set(empty)}>
                      Clear search &amp; filters
                    </button>
                    {book && allSpells}
                  </Empty>
                )}
              </>
            )}
          </>
        )}
      </main>
      <footer className="wrap">
        <DM
          base={base}
          changes={changes}
          update={updateCampaign}
          failed={failed}
        />
        <span>Spelling Bee · 5e</span>
        <a href="./credits.txt" target="_blank" rel="noreferrer">
          Sources &amp; credits
        </a>
      </footer>
      <Beeatrice spells={spells} book={book} star={star} failed={!!failed}/>
      {modal && dialog(modal)}
      {message && (
        <div className="toast" role="status">
          <Check size={17} />
          {message}
          <button
            className="icon"
            aria-label="Dismiss"
            onClick={() => notify('')}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </>
  )
}
