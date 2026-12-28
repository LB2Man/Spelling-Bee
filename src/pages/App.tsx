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
  Users,
  Wrench,
} from 'lucide-react'
import { Dialog, Empty, Guide } from '../components/Common'
import { Filters } from '../components/Filters'
import { SpellRows } from '../components/SpellRows'
import { CompareTray, MAX_COMPARE } from '../components/Compare'
import { Artwork } from '../components/Icons'
import { ToolsMenu } from '../components/Tools'
import type { Links } from '../components/Combos'
import { later } from '../components/Later'
import {
  buildIndex,
  configure,
  empty,
  readPref,
  writePref,
} from '../utils/library'
import { get, put, readBooks, importBook, download } from '../services/books'
import type { Catalog, Spell, Pref, Book, Mode } from '../types'
import { BeeResults, MAX_PICKS, history as beeHistory, type Turn } from '../components/BeeResults'

type Popup =
  | { type: 'create' | 'choose'; spell?: Spell }
  | { type: 'rename' | 'delete' | 'duplicate'; book: Book }
  | { type: 'remove'; book: Book; spell: Spell }
  | { type: 'guide' | 'campaigns' | 'tools' | 'party' }
  | { type: 'combos' | 'play'; spell?: Spell }
  | { type: 'report'; spell: Spell }
  | { type: 'copy' | 'error'; text: string }
function toggle<T>(arr: T[], item: T) {
  return arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item]
}
const local = location.protocol === 'file:'
const params = new URLSearchParams(
  local ? location.hash.slice(1) : location.search,
)
/**
 * An answer shown in the table. `only` limits the table to the listed spells, for answers that filters alone
 * can't express. The filters set for the answer then never hide a listed spell, such as a subclass spell that is
 * not on the class list. Filters the player changes apply as usual.
 */
type Answer = { turn: Turn; only: boolean; before: Pref }
const same = (a?: string[], b?: string[]) => a?.length === b?.length && !!a?.every((v) => b!.includes(v))
/** A reload or a shared link carries only the spell IDs. The question is added back from this browser's history. */
function initAnswer(spells: Spell[]): Answer | null {
  const ids = (params.get('picks') || '').split(',').filter((id) => spells.some((s) => s.id === id))
  if (!ids.length || params.has('books')) return null
  const turn = beeHistory(activeId()).find((t) => t.ids.join() === ids.join())
  return {
    turn: turn || { question: '', ids, note: '', he: false, table: readPref(params).filters },
    only: true,
    before: empty,
  }
}
function initBooks() {
  try {
    return { books: readBooks(), error: false }
  } catch {
    return { books: [], error: true }
  }
}
import { DM } from '../components/DM'
import * as scroll from '../services/scroll'
import { combine, local as offlineCampaign, readChanges, ready as hasCampaigns, saveChanges, type Changes } from '../services/campaign'
import { Refused, useAccount } from '../services/account'
import { activeId, forgetActive, leftMessage, load as loadCampaign, readActive, readInvite, report, restart, saveActive, type Active } from '../services/campaigns'
/** What was asked of Beeatrice before her part of the site had loaded. */
let early: [question?: string, rules?: boolean] | null = null
const Launch = ({ onClick, children }: { onClick: () => void; children: string }) => (
  <button className="beeLaunch" onClick={onClick}>
    {children}
  </button>
)
const Beeatrice = later(
  () => import('../components/Beeatrice').then((m) => m.Beeatrice),
  <Launch onClick={() => (early = [])}>🐝 Ask Beeatrice</Launch>,
  () => <Launch onClick={() => location.reload()}>🐝 Reload to ask Beeatrice</Launch>,
)
const RulesAssistant = later(() => import('../components/Rules').then((m) => m.RulesAssistant))
const ComboFinder = later(() => import('../components/Combos').then((m) => m.ComboFinder))
const Playground = later(() => import('../components/Playground').then((m) => m.Playground))
const PartySynergy = later(() => import('../components/Party').then((m) => m.PartySynergy))
const Campaigns = later(() => import('../components/Campaigns').then((m) => m.Campaigns))
/** An invitation opened from a link. It is taken out of the address at once. */
const invitation = local ? null : readInvite(location.hash)
export function App({
  base,
  initialChanges,
  failed: startedWithout,
  savedAt: startedWithSaved,
}: {
  base: Catalog
  initialChanges: Changes
  failed: boolean
  /** When the campaign rules on screen were saved, if they couldn’t be loaded now. */
  savedAt: number
}) {
  const [changes, updateCampaign] = useState(initialChanges)
  const [failed, setFailed] = useState(startedWithout)
  const [savedAt, setSavedAt] = useState(startedWithSaved)
  const account = useAccount()
  // The last copy shows at once, and the campaign itself follows.
  const [active, setActive] = useState<Active | null>(readActive)
  const [stale, setStale] = useState(!!activeId())
  const [unreached, setUnreached] = useState(false)
  async function readCampaign() {
    const id = activeId()
    if (!id) return
    try {
      const fresh = await loadCampaign(id)
      // The player may have moved on while it loaded.
      if (activeId() !== id) return
      saveActive(fresh)
      setActive(fresh)
      setStale(false)
      setUnreached(false)
    } catch (e) {
      if (activeId() !== id) return
      if (!(e instanceof Refused)) return setUnreached(true)
      forgetActive()
      restart('You no longer have access to ' + (active?.campaign.name || 'that campaign') + '. Showing the standard library.')
    }
  }
  useEffect(() => void readCampaign(), [])
  // A tab can stay open for a whole session. Coming back to it, or back online, picks up what the DM published.
  const checked = useRef(Date.now())
  useEffect(() => {
    if (offlineCampaign) return
    const missing = failed || !!savedAt || unreached
    const refresh = () => {
      // Never under an open spell, book or DM form.
      if (document.hidden || document.querySelector('dialog[open]:not(.beeChat)') || Date.now() - checked.current < (missing ? 5000 : 300000)) return
      checked.current = Date.now()
      void readCampaign()
      readChanges().then(
        (fresh) => {
          saveChanges(fresh)
          updateCampaign(fresh)
          setFailed(false)
          setSavedAt(0)
        },
        () => {},
      )
    }
    addEventListener('online', refresh)
    addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      removeEventListener('online', refresh)
      removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [failed, savedAt, unreached])
  const shared = useMemo(() => combine(base, changes), [base, changes])
  const catalog = useMemo(() => (active ? combine(shared, active.changes) : shared), [shared, active])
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
  const [modal, open] = useState<Popup | null>(invitation ? { type: 'campaigns' } : null)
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
  const [answer, setAnswer] = useState(() => initAnswer(spells))
  const [compared, setCompared] = useState<string[]>([])
  const [comparing, openCompare] = useState(false)
  /** The question the Rules Assistant opens with. It opens over a tool, so closing it leads back there. */
  const [consulting, consultRules] = useState<string | null>(null)
  const askBee = useRef<(question?: string, rules?: boolean) => void>((...asked) => {
    early = asked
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
  const [recent, setRecent] = useState<string[]>(() => (get('recent') || '').split(',').filter(Boolean))
  function expand(id: string) {
    if (!opened.has(id)) visited(id)
    setOpen((prev) => new Set(toggle([...prev], id)))
  }
  function visited(id: string) {
    const next = [id, ...recent.filter((x) => x !== id)].slice(0, 8)
    setRecent(next)
    put('recent', next.join(','))
  }
  // Coming back lands where the player left, unless a link points at one spell.
  useEffect(() => {
    if (!direct && !answer) scroll.restore(scroll.place())
    return scroll.watch()
  }, [])
  useEffect(() => {
    const next = shelf
      ? new URLSearchParams({ books: '1' })
      : writePref(library)
    if (!shelf && answer?.only && answer.turn.ids.length <= MAX_PICKS)
      next.set('picks', answer.turn.ids.join(','))
    else if (next.get('sort') === 'bee') next.delete('sort')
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
  }, [library, shelf, opened, direct, answer])
  useEffect(() => {
    const message = leftMessage()
    if (message) tell(message)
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
    // The address of the other page is set by the time the list is drawn.
    setTimeout(() => scroll.restore(scroll.place()))
  }
  function showAnswer(turn: Turn, focus?: string) {
    // Keep only values the filters offer. Setting classes, for example, are left to the list of picks.
    const filters = readPref(writePref({ ...empty, filters: turn.table || {} })).filters
    const matching = search({ ...empty, filters }, saved)
    const only = matching.length !== turn.ids.length || !matching.every((s) => turn.ids.includes(s.id))
    try {
      // Back returns to the view before the question.
      history.pushState(null, '', location.href)
    } catch {
      /* The table still updates. */
    }
    setAnswer({ turn: { ...turn, table: filters }, only, before: answer?.before || library })
    lib({ ...empty, filters, sort: only ? 'bee' : 'level' })
    setOpen(new Set(focus ? [focus] : turn.ids.length === 1 ? turn.ids : []))
    switchPage(false)
    requestAnimationFrame(() => {
      if (focus) return document.getElementById('row-' + focus)?.scrollIntoView({ block: 'start' })
      const bar = document.getElementById('beeResults')
      bar?.scrollIntoView({ block: 'start' })
      bar?.focus({ preventScroll: true })
    })
  }
  /** Leaves whatever is open and shows one spell in the library. */
  function reveal(id: string) {
    const s = spells.find((x) => x.id === id)
    if (!s) return
    close()
    navigate(false)
    setAnswer(null)
    const next = { ...empty, q: s.name }
    lib(next)
    put('filters', writePref(next).toString())
    setOpen(new Set([id]))
    visited(id)
    requestAnimationFrame(() => document.getElementById('row-' + id)?.scrollIntoView({ block: 'start' }))
  }
  function consult(question: string) {
    close()
    askBee.current(question)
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
    () => {
      if (shelf || !answer?.only) return search(p, saved, inBook, prepared)
      const { ids, table } = answer.turn
      const filters = Object.fromEntries(
        Object.entries(p.filters).filter(([k, v]) => !same(v, table?.[k])),
      )
      const found = search({ ...p, filters }, saved, new Set(ids))
      if (p.sort !== 'bee') return found
      found.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
      return p.reverse ? found.reverse() : found
    },
    [p, saved, inBook, prepared, search, shelf, answer],
  )
  const why = useMemo(
    () =>
      answer &&
      Object.fromEntries(
        answer.turn.ids.slice(0, answer.turn.reasons?.length || 0).map((id, i) => [id, answer.turn.reasons![i]]),
      ),
    [answer],
  ) || undefined
  const looks = useMemo(
    () => answer && Object.fromEntries(answer.turn.ids.flatMap((id, i) => (answer.turn.links?.[i] ? [[id, answer.turn.links[i]!]] : []))),
    [answer],
  ) || undefined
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
  /** A new spellbook from another part of the site. Returns its ID, or nothing if it wasn’t saved. */
  function addBook(name: string, ids: string[]) {
    const names = new Set(books.map((b) => b.name.toLowerCase()))
    let title = name.slice(0, 60)
    for (let n = 2; names.has(title.toLowerCase()); n++) title = name.slice(0, 54) + ' (' + n + ')'
    const b: Book = { id: crypto.randomUUID(), name: title, spells: ids, prepared: [] }
    return commit([...books, b]) ? b.id : undefined
  }
  /** Where every tool can lead: a spell, Beeatrice, a rule, the comparison and the spellbook. */
  const links: Links = {
    show: reveal,
    ask: consult,
    rule: consultRules,
    compare: (ids) => {
      setCompared(ids.slice(0, MAX_COMPARE))
      openCompare(true)
    },
    save: (id) => {
      const s = spells.find((x) => x.id === id),
        target = book || (books.length === 1 ? books[0] : undefined)
      // One spellbook needs no question, and the tool stays open.
      if (s && target && !target.spells.includes(id)) return void update({ ...target, spells: [...target.spells, id] })
      if (s) star(s)
    },
    saved,
  }
  function dialog(m: Popup) {
    switch (m.type) {
      case 'guide':
        return <Guide close={close} />
      case 'tools':
        return <ToolsMenu close={close} choose={(type) => {
          if (type !== 'rules') return open({ type })
          close()
          consultRules('')
        }} />
      case 'combos':
        return <ComboFinder spells={spells} books={books} start={m.spell?.id || ''} close={close} links={links} />
      case 'play':
        return <Playground spells={spells} start={m.spell?.id || ''} area={!!m.spell && !m.spell.damage?.dice} close={close} show={reveal} />
      case 'party':
        return <PartySynergy spells={spells} books={books} addBook={addBook} close={close} links={links} />
      case 'campaigns':
        return (
          <Campaigns
            active={active}
            invitation={invitation}
            close={close}
            tell={tell}
            edit={() => {
              close()
              document.getElementById('dm-panel')?.click()
            }}
          />
        )
      case 'report':
        return (
          <Dialog title={'Report ' + m.spell.name} close={close}>
            <form
              className="editor"
              onSubmit={(e) => {
                e.preventDefault()
                const reason = String(new FormData(e.currentTarget).get('reason')).trim()
                if (!reason) return
                report(m.spell, active!.campaign.id, reason).then(
                  () => {
                    tell('Reported to the site owner')
                    close()
                  },
                  (error) => tell(error instanceof Refused ? 'You already reported this spell.' : 'That didn’t work. Try again.'),
                )
              }}
            >
              <p>The site owner will see this report with your campaign’s name. To ask about a ruling, talk to your DM.</p>
              <label>
                What is wrong with it?
                <textarea name="reason" rows={3} maxLength={500} required />
              </label>
              <div className="dialogFoot">
                <button type="button" className="btn" onClick={close}>
                  Cancel
                </button>
                <button className="btn gold">Send report</button>
              </div>
            </form>
          </Dialog>
        )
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
      <a className="skip" href="#content" onClick={(e) => { e.preventDefault(); document.getElementById('content')?.focus() }}>
        Skip to content
      </a>
      {failed && (
        <p role="alert" className="offlineWarning">
          Campaign changes unavailable. Showing the original library. Reload to
          retry.
        </p>
      )}
      {unreached && (
        <p role="status" className="offlineWarning">
          {active
            ? 'Can’t reach ' + active.campaign.name + '. Showing its spells as of ' + new Date(active.at).toLocaleDateString() + '.'
            : 'Can’t reach your campaign. Showing the standard library.'}
        </p>
      )}
      {!!savedAt && (
        <p role="status" className="offlineWarning">
          Can’t reach the campaign. Showing the rules saved on {new Date(savedAt).toLocaleDateString()}. Reload to retry.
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
              setAnswer(null)
              put('filters', '')
              navigate(false)
              setTimeout(() => window.scrollTo({ top: 0 }), 60)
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
            <button aria-haspopup="dialog" onClick={() => open({ type: 'tools' })}>
              <Wrench />
              Tools
            </button>
          </nav>
          {hasCampaigns && !local && (
            <button className="help campaign" aria-label={active ? 'Campaign: ' + active.campaign.name : 'Campaigns'} title={active ? active.campaign.name : 'Campaigns'} onClick={() => open({ type: 'campaigns' })}>
              <Users size={19} />
              <span>{active ? active.campaign.name : 'Campaigns'}</span>
            </button>
          )}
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
      <main id="content" tabIndex={-1} className={'wrap ' + (shelf ? 'shelf' : 'library')}>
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
                {[...new Set(inactive.map((id) => disabled.find((x) => x.id === id)?.name || 'a spell from another campaign'))].join(', ')}
              </p>
            )}
            {book && book.spells.length === 0 ? (
              <Empty title="No spells saved yet">
                <p>Tap the star beside a spell to add it here.</p>
                {allSpells}
              </Empty>
            ) : (
              <>
                {!shelf && answer && (
                  <BeeResults
                    turn={answer.turn}
                    refine={() => askBee.current(answer.turn.question)}
                    close={() => {
                      set(answer.before)
                      setAnswer(null)
                      setOpen(new Set())
                    }}
                  />
                )}
                <Filters
                  bee={
                    !shelf && answer?.only
                      ? {
                          ids: answer.turn.ids,
                          clear: () => {
                            setAnswer(null)
                            if (library.sort === 'bee') lib({ ...library, sort: 'name' })
                          },
                        }
                      : undefined
                  }
                  p={p}
                  set={set}
                  books={shelf}
                  count={rows.length}
                  view={view}
                  setView={setView}
                  share={share}
                />
                {!shelf && !answer && !library.q && !Object.values(library.filters).some((v) => v.length) && recent.some((id) => spells.some((s) => s.id === id)) && (
                  <div className="recent" role="group" aria-label="Recently viewed">
                    <small>Recently viewed</small>
                    {recent.flatMap((id) => spells.find((s) => s.id === id) || []).map((s) => (
                      <button
                        key={s.id}
                        onClick={() => {
                          set({ ...empty, q: s.name })
                          setOpen(new Set([s.id]))
                          visited(s.id)
                        }}
                      >
                        {s.name}
                      </button>
                    ))}
                    <button className="link" aria-label="Clear recently viewed" title="Clear" onClick={() => { setRecent([]); put('recent', '') }}>
                      <X size={15} />
                    </button>
                  </div>
                )}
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
                      why: shelf ? undefined : why,
                      looks: shelf ? undefined : looks,
                      report: active && active.campaign.dm !== account?.uid ? (s: Spell) => open({ type: 'report', spell: s }) : undefined,
                      combos: (s: Spell) => open({ type: 'combos', spell: s }),
                      play: (s: Spell) => open({ type: 'play', spell: s }),
                      ours: active?.changes,
                      compared,
                      compare: (s: Spell) => {
                        if (!compared.includes(s.id) && compared.length >= MAX_COMPARE) return tell('You can compare up to ' + MAX_COMPARE + ' spells.')
                        setCompared(toggle(compared, s.id))
                      },
                    }}
                    prepare={(id) => {
                      if (book)
                        update({ ...book, prepared: toggle(book.prepared, id) })
                    }}
                  />
                ) : (
                  <Empty title="No spells in this hive">
                    <p>Try a different name or loosen your filters.</p>
                    <button className="btn" onClick={() => { set(empty); if (!shelf) setAnswer(null) }}>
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
          library={changes}
          updateLibrary={updateCampaign}
          failed={failed || !!savedAt}
          active={active}
          updateActive={(next) => {
            const updated = { ...active!, changes: next, at: Date.now() }
            saveActive(updated)
            setActive(updated)
          }}
          stale={stale}
          campaigns={() => open({ type: 'campaigns' })}
        />
        <span>Spelling Bee · 5e</span>
        <a href="./credits.txt" target="_blank" rel="noreferrer">
          Sources &amp; credits
        </a>
      </footer>
      <CompareTray
        open={comparing}
        show={openCompare}
        spells={compared.flatMap((id) => spells.find((s) => s.id === id) || [])}
        remove={(id) => setCompared(compared.filter((x) => x !== id))}
        clear={() => setCompared([])}
        ask={(question) => askBee.current(question)}
      />
      <Beeatrice
        key={active?.campaign.id}
        spells={spells}
        books={books}
        book={book}
        show={showAnswer}
        failed={!!failed}
        control={askBee}
        early={() => {
          const asked = early
          early = null
          return asked
        }}
        campaign={active?.campaign.id || ''}
        house={active?.campaign.rules || ''}
        addBook={addBook}
      />
      {modal && dialog(modal)}
      {consulting !== null && (
        <RulesAssistant
          spells={spells}
          house={active?.campaign.rules || ''}
          start={consulting}
          close={() => consultRules(null)}
          show={(id) => {
            consultRules(null)
            reveal(id)
          }}
          ask={(question) => {
            consultRules(null)
            consult(question)
          }}
        />
      )}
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
