// Where the player was on each page, so that Back, a reload and switching pages return there. It lasts as long
// as the tab does.
const key = 'bee:scroll'
let restoring = 0,
  runs = 0
type Places = Record<string, number>
function read(): Places {
  try {
    return JSON.parse(sessionStorage.getItem(key) || '{}')
  } catch {
    return {}
  }
}
/** The library keeps one place per view. Opening a spell changes the address but not the place. */
const view = () => {
  const params = new URLSearchParams(location.protocol === 'file:' ? location.hash.slice(1) : location.search)
  params.delete('spell')
  return params.toString()
}
export const place = () => read()[view()] || 0
export function watch() {
  try {
    history.scrollRestoration = 'manual'
  } catch {
    /* The browser then keeps its own place. */
  }
  let wait = 0,
    last = { at: '', y: 0 }
  const write = () => {
    try {
      const places = Object.entries({ ...read(), [last.at]: last.y })
      sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(places.slice(-30))))
    } catch {
      /* Starting at the top is fine. */
    }
  }
  const save = () => {
    // Halfway back is not a place the player chose.
    if (restoring) return
    window.clearTimeout(wait)
    // The page can change before the place is written down, so each place keeps the page it belongs to.
    if (wait && last.at !== view()) write()
    last = { at: view(), y: Math.round(scrollY) }
    // A window behind an open dialog doesn't scroll, and a moving one isn't worth writing down.
    wait = window.setTimeout(() => {
      wait = 0
      write()
    }, 150)
  }
  addEventListener('scroll', save, { passive: true })
  return () => removeEventListener('scroll', save)
}
/** The list grows while it is scrolled, so a far place takes a few steps to reach. The player's own move ends it. */
export function restore(y: number) {
  const end = Date.now() + 4000,
    mine = (restoring = ++runs)
  const moves = ['wheel', 'touchstart', 'keydown', 'pointerdown']
  const stop = () => {
    if (restoring === mine) restoring = 0
    for (const m of moves) removeEventListener(m, stop)
  }
  for (const m of moves) addEventListener(m, stop, { passive: true })
  const step = () => {
    if (restoring !== mine) return
    scrollTo({ top: y, behavior: 'instant' })
    if (y - scrollY > 4 && Date.now() < end) setTimeout(step, 60)
    // The last scroll event is still on its way.
    else setTimeout(stop, 60)
  }
  requestAnimationFrame(step)
}
