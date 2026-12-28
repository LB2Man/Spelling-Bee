import { Dices, ScrollText, Sparkles, Users } from 'lucide-react'
import { Dialog } from './Common'
import './tools.css'

export type Tool = 'combos' | 'party' | 'play' | 'rules'

export function ToolsMenu({ close, choose }: { close: () => void; choose: (t: Tool) => void }) {
  const tools = [
    ['combos', Sparkles, 'Combo Finder', 'Find spells that work together'],
    ['party', Users, 'Party Synergy', 'What your party can do together'],
    ['play', Dices, 'Spell Playground', 'Work out damage and see areas on a map'],
    ['rules', ScrollText, 'Rules Assistant', 'Answers with their source'],
  ] as const
  return (
    <Dialog title="Tools" close={close}>
      <div className="toolList">
        {tools.map(([id, Icon, name, text]) => (
          <button key={id} type="button" onClick={() => choose(id)}>
            <Icon size={22} />
            <span>
              <b>{name}</b>
              <small>{text}</small>
            </span>
          </button>
        ))}
      </div>
    </Dialog>
  )
}
