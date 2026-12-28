import { useEffect, useState } from 'react'
import { normalize, type Character } from '../utils/character.mjs'
import { all, save } from './storage'

const changed = 'spelling-bee-characters'
/** The player's own characters. Every tool uses the same ones, so a change in one shows in the others. */
export function useCharacters() {
  const [characters, set] = useState<Character[]>([])
  useEffect(() => {
    const read = () => void all<Character>('characters').then((rows) => set(rows.map((c) => normalize(c))))
    read()
    addEventListener(changed, read)
    return () => removeEventListener(changed, read)
  }, [])
  return characters
}
/** Resolves to false when it lasts only until the page closes. */
export async function keepCharacter(c: Character) {
  const row = { ...c, updated: Date.now() }
  const kept = await save('characters', row)
  dispatchEvent(new Event(changed))
  return kept
}
export const onCharacters = (act: () => void) => {
  addEventListener(changed, act)
  return () => removeEventListener(changed, act)
}
