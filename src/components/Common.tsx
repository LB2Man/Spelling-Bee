import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
export function Dialog({
  title,
  icon,
  children,
  close,
  wide = false,
}: {
  title: string
  icon?: ReactNode
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null),
    // One window can open over another, so the title needs its own ID.
    name = useId()
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      d.close()
      document.body.style.overflow = before
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-labelledby={name}
      onCancel={e=>{e.preventDefault();close()}}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialogInner">
        <div className="dialogHead">
          <h2 id={name}>
            {icon}
            {title}
          </h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty">
      <img width="62" alt="" src="./bee.svg" />
      <h2>{title}</h2>
      {children}
    </div>
  )
}
export function Guide({ close }: { close: () => void }) {
  return (
    <Dialog title="Quick guide" close={close}>
      <button className="dmEntry" onClick={()=>{close();document.getElementById('dm-panel')?.click()}}>Open DM panel</button>
        <div className="scroll guide">
        <h3>Finding spells</h3>
        <p>
          Press <kbd>/</kbd> to search and Escape to clear. The book icon includes descriptions. Select
          multiple values to match any of them. Different filters narrow the list together.
        </p>
        <h3>Asking Beeatrice</h3>
        <p>
          Describe what you want and the matches open in the table with fitting filters. A gold “Beeatrice’s picks” tag
          means the list also holds her own choices. Remove it to see every spell that matches the filters.
        </p>
        <h3>Reading the table</h3>
        <p>
          <b>V</b> Verbal　<b>S</b> Somatic　<b>M</b> Material
          <br />
          <b>C</b> Concentration　<b>R</b> Ritual
        </p>
        <p>
          Open a spell and choose Compare to put up to four side by side. Use the star to save a spell. In a spellbook, use the
          check circle to prepare it.
        </p>
        <h3>Rules &amp; sources</h3>
        <p>
          Revised rules take precedence. Sourcebook matches include earlier printings. Edition refers to
          the rules shown. The separate Azeroth class filter covers setting-specific lists. Damage dice
          can include alternative rolls.
        </p>
        <p>
          Use Show summary below the description for a quick reminder. SRD entries include rules text. Play guides explain the main effects in our own words. Check the cited book for
          complete mechanics, restrictions and scaling. Effect filters use indexed tags and may miss
          special cases.
        </p>
        <h3>Without a connection</h3>
        <p>
          After one visit the library, your books and Beeatrice’s local search work offline. Your browser may also offer
          to install Spelling Bee as an app.
        </p>
        <h3>Campaigns</h3>
        <p>
          A DM can invite you to a campaign with its own versions of spells. Open Campaigns at the top to join, switch or go
          back to the standard library. Only this needs an account.
        </p>
        <h3>Your spellbooks</h3>
        <p>
          Books stay in this browser on this device. Export a backup before clearing site data or moving
          to another device. A shared link never contains your books.
        </p>
        <a href="./credits.txt" target="_blank" rel="noreferrer">
          Attribution &amp; licenses
        </a>
      </div>
    </Dialog>
  )
}
