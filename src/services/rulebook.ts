import rulesURL from '../data/rules.json?url'
import type { Rule } from '../utils/rules.mjs'

/** The full address, so the offline copy can keep the rulebook before the first question about it. */
export const rulebookURL = new URL(rulesURL, document.baseURI).href
let book: Promise<Rule[]> | undefined
/** Both free rules documents, loaded with the first rules question. */
export function rulebook() {
  book ||= fetch(rulebookURL).then((res) => {
    if (!res.ok) throw Error('Rulebook unavailable')
    return res.json()
  })
  // A failed download must not block the next try.
  book.catch(() => (book = undefined))
  return book
}
