// Where the player was on each page, so that Back, a reload and switching pages return there. It lasts as long
// as the tab does.
const key = 'bee:scroll'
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
  let wait = 0
  const save = () => {
    window.clearTimeout(wait)
    // A window behind an open dialog doesn't scroll, and a moving one isn't worth writing down.
    wait = window.setTimeout(() => {
      try {
        const places = Object.entries({ ...read(), [view()]: Math.round(scrollY) })
        sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(places.slice(-30))))
      } catch {
        /* Starting at the top is fine. */
      }
    }, 150)
  }
  addEventListener('scroll', save, { passive: true })
  return () => removeEventListener('scroll', save)
}
/** The list grows while it is scrolled, so a far place takes a few steps to reach. */
export function restore(y: number) {
  let tries = 0
  const step = () => {
    scrollTo({ top: y, behavior: 'instant' })
    if (y - scrollY > 4 && tries++ < 25) setTimeout(step, 60)
  }
  requestAnimationFrame(step)
}
