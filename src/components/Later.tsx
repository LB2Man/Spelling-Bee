import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'
import { Dialog } from './Common'

const parts: (() => Promise<unknown>)[] = []
/** Load every part that isn't on this device yet, so that it also opens without a connection. */
export const loadAll = () => Promise.allSettled(parts.map((load) => load()))

/**
 * A part of the site that loads after the first page. If its file is gone, usually because a new version was
 * published while this page was open, the player is told to reload instead of losing the whole page.
 */
export function later<P extends object>(load: () => Promise<ComponentType<P>>, wait: ReactNode = null, failed?: ComponentType<P>) {
  parts.push(load)
  const Part = lazy(() => load().then(
    (part) => ({ default: part }),
    () => ({ default: (failed || Missing) as ComponentType<P> }),
  )) as unknown as ComponentType<P>
  return (props: P) => (
    <Suspense fallback={wait}>
      <Part {...props} />
    </Suspense>
  )
}
function Missing({ close }: { close?: () => void }) {
  return (
    <Dialog title="Couldn’t open this" close={close || (() => {})}>
      <p>Check your connection, then reload the page. Your books and conversations are safe.</p>
      <button className="btn gold" onClick={() => location.reload()}>
        Reload
      </button>
    </Dialog>
  )
}
