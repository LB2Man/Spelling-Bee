import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft, Check, Copy, Library, ShieldCheck, Trash2, Users } from 'lucide-react'
import { Dialog } from './Common'
import { SignIn, useAction } from './Account'
import { deleteAccount, idToken, sendConfirmation, useAccount } from '../services/account'
import * as service from '../services/campaigns'
import type { Active, Campaign, Details, Request } from '../services/campaigns'

export type Invitation = { campaign: string; code: string }
type View = { name: 'home' } | { name: 'create' } | { name: 'request' } | { name: 'admin' } | { name: 'manage'; campaign: Campaign }
const day = (t: string) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })

/** Asks once more before something that can't be undone. */
function Sure({ label, ask, disabled, act, icon }: { label: string; ask: string; disabled?: boolean; act: () => void; icon?: ReactNode }) {
  const [asked, wait] = useState(false)
  return asked ? (
    <span className="sure" role="group" aria-label={ask}>
      <span>{ask}</span>
      <button type="button" className="btn danger" disabled={disabled} autoFocus onClick={() => { wait(false); act() }}>
        {label}
      </button>
      <button type="button" className="btn" onClick={() => wait(false)}>
        Cancel
      </button>
    </span>
  ) : (
    <button type="button" className="textButton red" disabled={disabled} onClick={() => wait(true)}>
      {icon}
      {label}
    </button>
  )
}

export function Campaigns({ active, invitation, close, tell, edit }: {
  active: Active | null
  invitation: Invitation | null
  close: () => void
  tell: (t: string) => void
  /** Opens the spell editor. */
  edit: () => void
}) {
  const me = useAccount()
  const [view, go] = useState<View>({ name: 'home' })
  const [version, again] = useState(0)
  const title = view.name === 'manage' ? view.campaign.name : { home: 'Campaigns', create: 'New campaign', request: 'Become a DM', admin: 'Administration' }[view.name]
  const back = () => { go({ name: 'home' }); again(version + 1) }
  return (
    <Dialog title={title} close={close} wide={view.name !== 'home' || !!me}>
      <div className="editor campaigns">
        {view.name !== 'home' && (
          <button type="button" className="textButton" onClick={back}>
            <ArrowLeft size={15} /> All campaigns
          </button>
        )}
        {!me ? (
          <SignIn create={!!invitation}>
            <p>
              {invitation
                ? 'You’ve been invited to a campaign. Sign in or create a free account to join it.'
                : 'A campaign has its own versions of spells, seen only by its players. You need an account only for this. Everything else works without one.'}
            </p>
          </SignIn>
        ) : view.name === 'home' ? (
          <Home key={version} {...{ active, invitation, go, tell, edit, close }} />
        ) : view.name === 'create' ? (
          <Create done={(campaign) => go({ name: 'manage', campaign })} />
        ) : view.name === 'request' ? (
          <RequestAccess />
        ) : view.name === 'admin' ? (
          <Administration tell={tell} />
        ) : (
          <Manage campaign={view.campaign} active={active} tell={tell} edit={edit} renamed={(campaign) => go({ name: 'manage', campaign })} gone={back} />
        )}
      </div>
    </Dialog>
  )
}

function Home({ active, invitation, go, tell, edit, close }: {
  active: Active | null
  invitation: Invitation | null
  go: (v: View) => void
  tell: (t: string) => void
  edit: () => void
  close: () => void
}) {
  const me = useAccount()!
  const { busy, error, run } = useAction()
  const [rows, setRows] = useState<Campaign[]>()
  const [dm, setDM] = useState(me.owner)
  const [waiting, setWaiting] = useState(0)
  const [link, setLink] = useState(invitation ? invitation.campaign + '.' + invitation.code : '')
  const [name, setName] = useState('')
  useEffect(() => {
    void run(async () => {
      const [campaigns, approved] = await Promise.all([service.mine(), service.isDM()])
      setRows(campaigns)
      setDM(approved)
      // Someone already in the campaign needs no second invitation.
      if (invitation && campaigns.some((c) => c.id === invitation.campaign)) setLink('')
    })
    if (me.owner) service.administration().then((a) => setWaiting(a.requests.filter((r) => r.status === 'pending').length + a.reports.length), () => {})
  }, [])
  const playing = active?.campaign.id || ''
  return (
    <>
      <div className="places" role="group" aria-label="Where you are playing">
        <button type="button" className="place" aria-pressed={!playing} disabled={busy} onClick={() => (playing ? run(() => service.enter('')) : close())}>
          <Library size={18} />
          <span>
            <b>Standard library</b>
            <small>The spells everyone sees</small>
          </span>
          {!playing && <Check size={17} />}
        </button>
        {rows?.map((c) => {
          const runs = c.dm === me.uid
          return (
            <div key={c.id} className="placeRow">
              <button type="button" className="place" aria-pressed={playing === c.id} disabled={busy || (c.closed && !runs)} onClick={() => (playing === c.id ? close() : run(() => service.enter(c.id)))}>
                <Users size={18} />
                <span>
                  <b>{c.name}</b>
                  <small>{c.closed ? 'Closed by the site owner' : runs ? 'You are the DM' : 'DM: ' + c.dmName}</small>
                </span>
                {playing === c.id && <Check size={17} />}
              </button>
              {runs ? (
                <button type="button" className="btn" onClick={() => go({ name: 'manage', campaign: c })}>
                  Manage
                </button>
              ) : (
                <Sure
                  label="Leave"
                  ask={'Leave ' + c.name + '?'}
                  disabled={busy}
                  act={() =>
                    run(async () => {
                      await service.leave(c.id)
                      if (playing === c.id) {
                        service.forgetActive()
                        service.restart('You left ' + c.name + '.')
                      } else {
                        setRows(rows.filter((x) => x.id !== c.id))
                        tell('You left ' + c.name)
                      }
                    })
                  }
                />
              )}
            </div>
          )
        })}
        {!rows && !error && <p className="hint">Loading your campaigns…</p>}
      </div>
      {!!active?.campaign.rules && (
        <details open>
          <summary>House rules in {active.campaign.name}</summary>
          <p className="houseRules">{active.campaign.rules}</p>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      <details open={!!link}>
        <summary>Join a campaign</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            run(async () => {
              const found = service.readInvite(link)
              if (!found) throw Error('Paste the whole invitation link from your DM.')
              if (rows?.some((c) => c.id === found.campaign)) throw Error('You are already in this campaign.')
              await service.join(found.campaign, found.code, name.trim())
              await service.enter(found.campaign)
            })
          }}
        >
          <label>
            Invitation link
            <input required value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste the link from your DM" />
          </label>
          <label>
            Your name, shown to the DM
            <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
          </label>
          <div className="editBar">
            <button className="btn gold" disabled={busy || !name.trim()}>
              Join campaign
            </button>
          </div>
        </form>
      </details>
      <div className="editBar">
        {dm ? (
          <>
            <button type="button" className="btn" onClick={() => go({ name: 'create' })}>
              New campaign
            </button>
            <button type="button" className="btn" onClick={edit}>
              Edit spells
            </button>
          </>
        ) : (
          <button type="button" className="btn" onClick={() => go({ name: 'request' })}>
            Become a DM
          </button>
        )}
        {me.owner && (
          <button type="button" className="btn" onClick={() => go({ name: 'admin' })}>
            <ShieldCheck size={16} />
            Administration{waiting ? ' (' + waiting + ')' : ''}
          </button>
        )}
      </div>
      <div className="editBar accountBar">
        <small>{me.email}</small>
        <button type="button" className="textButton" onClick={service.leaveAccount}>
          Sign out
        </button>
        {!me.owner && (
          <Sure
            label="Delete account"
            ask="Leave every campaign and delete this account for good?"
            disabled={busy || !rows}
            act={() =>
              run(async () => {
                if (rows!.some((c) => c.dm === me.uid)) throw Error('Delete the campaigns you run first.')
                for (const c of rows!) await service.leave(c.id)
                await service.erase()
                await deleteAccount()
                service.forgetActive()
                service.restart('Your account was deleted.')
              })
            }
          />
        )}
      </div>
    </>
  )
}

function Create({ done }: { done: (c: Campaign) => void }) {
  const me = useAccount()!
  const { busy, error, run } = useAction()
  const [name, setName] = useState('')
  const [dmName, setDMName] = useState('')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        run(async () => {
          const id = await service.create(name.trim(), dmName.trim())
          done({ id, name: name.trim(), dm: me.uid, dmName: dmName.trim(), closed: false, rules: '' })
        })
      }}
    >
      <p>It starts as the standard library. Only the spells you change will differ, and only for its players.</p>
      <label>
        Campaign name
        <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        Your name, shown to players
        <input required maxLength={60} value={dmName} onChange={(e) => setDMName(e.target.value)} />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="editBar">
        <button className="btn gold" disabled={busy || !name.trim() || !dmName.trim()}>
          Create campaign
        </button>
      </div>
    </form>
  )
}

function RequestAccess() {
  const me = useAccount()!
  const { busy, error, run } = useAction()
  const [request, setRequest] = useState<Request | null>()
  const [sent, mail] = useState(false)
  const [form, fill] = useState({ name: '', campaign: '', reason: '' })
  const look = async () => setRequest(await service.myRequest())
  useEffect(() => void run(look), [])
  if (request === undefined) return error ? <p role="alert">{error}</p> : <p className="hint">Checking…</p>
  if (request)
    return (
      <>
        <p role="status">
          {{
            pending: 'Your request was sent on ' + day(request.at) + '. The site owner will decide.',
            approved: 'You are approved. Go back to create your campaign.',
            rejected: 'Your request was not approved this time.',
            revoked: 'Your DM access was withdrawn. Players in your campaigns can keep using them.',
          }[request.status]}
        </p>
        {error && <p role="alert">{error}</p>}
        {['pending', 'rejected'].includes(request.status) && (
          <button className="btn" disabled={busy} onClick={() => run(async () => { await service.withdraw(); setRequest(null) })}>
            {request.status === 'pending' ? 'Withdraw request' : 'Ask again'}
          </button>
        )}
      </>
    )
  if (!me.verified)
    return (
      <>
        <p>First confirm that {me.email} is yours. We’ll send you a link to open.</p>
        {error && <p role="alert">{error}</p>}
        {sent && <p role="status">Sent. Open the link in the email, then come back here. It may be in your spam folder.</p>}
        <div className="editBar">
          <button className={'btn ' + (sent ? '' : 'gold')} disabled={busy} onClick={() => run(async () => { await sendConfirmation(); mail(true) })}>
            {sent ? 'Send again' : 'Send confirmation email'}
          </button>
          <button className={'btn ' + (sent ? 'gold' : '')} disabled={busy} onClick={() => run(() => idToken(true))}>
            I’ve confirmed it
          </button>
        </div>
      </>
    )
  const field = (key: keyof typeof form, label: string, most: number, long = false) => {
    const props = { required: true, maxLength: most, value: form[key], onChange: (e: { target: { value: string } }) => fill({ ...form, [key]: e.target.value }) }
    return (
      <label>
        {label}
        {long ? <textarea rows={3} {...props} /> : <input {...props} />}
      </label>
    )
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        run(async () => {
          const data = { name: form.name.trim(), campaign: form.campaign.trim(), reason: form.reason.trim() }
          if (!data.name || !data.campaign || !data.reason) throw Error('Fill in every field.')
          await service.requestAccess(data)
          await look()
        })
      }}
    >
      <p>An approved DM can create campaigns with their own versions of spells. The site owner reviews every request and sees your name, email and answers.</p>
      {field('name', 'Your name', 60)}
      {field('campaign', 'Campaign name', 60)}
      {field('reason', 'What would you like to do?', 500, true)}
      {error && <p role="alert">{error}</p>}
      <div className="editBar">
        <button className="btn gold" disabled={busy}>
          Send request
        </button>
      </div>
    </form>
  )
}

function Manage({ campaign, active, tell, edit, renamed, gone }: {
  campaign: Campaign
  active: Active | null
  tell: (t: string) => void
  edit: () => void
  renamed: (c: Campaign) => void
  gone: () => void
}) {
  const me = useAccount()
  const { busy, error, run } = useAction()
  const [info, setInfo] = useState<Details>()
  const [form, fill] = useState({ name: campaign.name, dmName: campaign.dmName, rules: campaign.rules })
  const [notes, write] = useState('')
  const playing = active?.campaign.id === campaign.id
  const look = async () => {
    const found = await service.details(campaign.id)
    setInfo(found)
    return found
  }
  useEffect(() => void run(async () => write((await look()).notes.text)), [])
  const link = info?.invite && service.inviteLink(campaign.id, info.invite)
  return (
    <>
      {campaign.closed && <p role="alert">The site owner closed this campaign, so its players can’t open it.</p>}
      <div className="editBar">
        {playing ? (
          <button className="btn gold" onClick={edit}>
            Edit its spells
          </button>
        ) : (
          <button className="btn gold" disabled={busy} onClick={() => run(() => service.enter(campaign.id))}>
            Open this campaign
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <h3>Invite players</h3>
      {link ? (
        <>
          <label>
            Anyone with this link can join until {day(info.invite!.until)}
            <input readOnly value={link} onFocus={(e) => e.target.select()} />
          </label>
          <div className="editBar">
            <button className="btn" onClick={() => navigator.clipboard.writeText(link).then(() => tell('Invitation copied'), () => tell('Select the link and copy it'))}>
              <Copy size={16} />
              Copy link
            </button>
            <button className="btn" disabled={busy} onClick={() => run(async () => { await service.invite(campaign.id); await look() })}>
              Replace link
            </button>
            <button className="textButton red" disabled={busy} onClick={() => run(async () => { await service.uninvite(campaign.id); await look() })}>
              Turn off
            </button>
          </div>
        </>
      ) : (
        <div className="editBar">
          <button className="btn" disabled={busy || !info} onClick={() => run(async () => { await service.invite(campaign.id); await look() })}>
            Create invitation link
          </button>
        </div>
      )}
      <h3>Players</h3>
      {info && !info.members.length && <p className="hint">Nobody has joined yet.</p>}
      <ul className="people">
        {info?.members.map((m) => (
          <li key={m.id}>
            <span>
              {m.name} <small>since {day(m.joined)}</small>
            </span>
            <Sure label="Remove" ask={'Remove ' + m.name + '?'} disabled={busy} act={() => run(async () => { await service.expel(campaign.id, m); await look() })} />
          </li>
        ))}
        {info?.blocked.map((b) => (
          <li key={b.id}>
            <span>
              {b.name} <small>removed</small>
            </span>
            <button className="textButton" disabled={busy} onClick={() => run(async () => { await service.unblock(campaign.id, b.id); await look() })}>
              Let back in
            </button>
          </li>
        ))}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          run(async () => {
            const data = { name: form.name.trim(), dmName: form.dmName.trim(), rules: form.rules.trim() }
            if (!data.name || !data.dmName) throw Error('The campaign and the DM both need a name.')
            await service.change(campaign.id, data)
            if (playing) service.saveActive({ ...active!, campaign: { ...campaign, ...data } })
            renamed({ ...campaign, ...data })
            tell('Campaign saved')
          })
        }}
      >
        <h3>Details</h3>
        <label>
          Campaign name
          <input required maxLength={60} value={form.name} onChange={(e) => fill({ ...form, name: e.target.value })} />
        </label>
        <label>
          Your name, shown to players
          <input required maxLength={60} value={form.dmName} onChange={(e) => fill({ ...form, dmName: e.target.value })} />
        </label>
        <label>
          House rules, shown to players
          <textarea rows={3} maxLength={5000} value={form.rules} onChange={(e) => fill({ ...form, rules: e.target.value })} />
        </label>
        <div className="editBar">
          <button className="btn" disabled={busy}>
            Save details
          </button>
        </div>
      </form>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          run(async () => {
            const version = await service.saveNotes(campaign.id, notes, info!.notes.version)
            setInfo({ ...info!, notes: { text: notes, version } })
            tell('Notes saved')
          })
        }}
      >
        <h3>Private notes</h3>
        <label>
          Only you can open these on the site
          <textarea rows={4} maxLength={20000} value={notes} disabled={!info} onChange={(e) => write(e.target.value)} />
        </label>
        <div className="editBar">
          <button className="btn" disabled={busy || !info || notes === info.notes.text}>
            Save notes
          </button>
        </div>
      </form>
      {me?.owner && (
        <>
          <h3>Your changes for everyone</h3>
          <p className="hint">Copy the spells you changed in the standard library into this campaign. You can then restore the originals for everyone else, and this campaign keeps yours.</p>
          <div className="editBar">
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const n = await service.copyShared(campaign.id)
                  if (playing) service.saveActive(await service.load(campaign.id))
                  tell(n ? n + (n === 1 ? ' spell copied' : ' spells copied') : 'This campaign already has them all')
                })
              }
            >
              Copy them here
            </button>
          </div>
        </>
      )}
      <p className="hint">When a player asks Beeatrice with Gemini turned on, the text of your spells goes to Google with the question. Your notes and drafts never do.</p>
      <Sure
        label="Delete campaign"
        ask={'Delete ' + campaign.name + ' with its spells, players and notes? This can’t be undone.'}
        icon={<Trash2 size={15} />}
        disabled={busy}
        act={() =>
          run(async () => {
            await service.destroy(campaign.id)
            if (playing) {
              service.forgetActive()
              service.restart(campaign.name + ' was deleted.')
            } else gone()
          })
        }
      />
    </>
  )
}

function Administration({ tell }: { tell: (t: string) => void }) {
  const { busy, error, run } = useAction()
  const [data, set] = useState<Awaited<ReturnType<typeof service.administration>>>()
  const look = async () => set(await service.administration())
  useEffect(() => void run(look), [])
  const act = (work: () => Promise<unknown>, done: string) => run(async () => { await work(); await look(); tell(done) })
  if (!data) return error ? <p role="alert">{error}</p> : <p className="hint">Loading…</p>
  const pending = data.requests.filter((r) => r.status === 'pending')
  const refused = data.requests.filter((r) => ['rejected', 'revoked'].includes(r.status))
  const named = (id: string) => data.campaigns.find((c) => c.id === id)
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <h3>Requests to become a DM</h3>
      {!pending.length && <p className="hint">No requests are waiting.</p>}
      <ul className="people">
        {pending.map((r) => (
          <li key={r.id}>
            <span>
              <b>{r.name}</b> <small>{r.email} · {day(r.at)}</small>
              <br />
              {r.campaign}: {r.reason}
            </span>
            <span className="editBar">
              <button className="btn gold" disabled={busy} onClick={() => act(() => service.approve(r), r.name + ' is now a DM')}>
                Approve
              </button>
              <button className="btn" disabled={busy} onClick={() => act(() => service.reject(r), 'Request rejected')}>
                Reject
              </button>
            </span>
          </li>
        ))}
      </ul>
      <h3>Reported spells</h3>
      {!data.reports.length && <p className="hint">Nothing was reported.</p>}
      <ul className="people">
        {data.reports.map((r) => (
          <li key={r.id}>
            <span>
              <b>{r.name}</b> <small>{named(r.campaign)?.name || 'Deleted campaign'} · {day(r.at)}</small>
              <br />
              {r.reason}
            </span>
            <span className="editBar">
              {named(r.campaign) && <Sure label="Remove spell" ask="Remove the campaign’s version?" disabled={busy} act={() => act(async () => { await service.removeSpell(r.campaign, r.spell); await service.dismiss(r.id) }, 'Spell removed')} />}
              <button className="btn" disabled={busy} onClick={() => act(() => service.dismiss(r.id), 'Report dismissed')}>
                Dismiss
              </button>
            </span>
          </li>
        ))}
      </ul>
      <h3>DMs</h3>
      {!data.dms.length && <p className="hint">Nobody else is a DM yet.</p>}
      <ul className="people">
        {data.dms.map((d) => (
          <li key={d.id}>
            <span>
              <b>{d.name}</b> <small>{d.email}</small>
            </span>
            <Sure label="Withdraw access" ask={'Stop ' + d.name + ' from running campaigns?'} disabled={busy} act={() => act(() => service.revoke(d.id, data.requests.some((r) => r.id === d.id)), 'Access withdrawn')} />
          </li>
        ))}
        {refused.map((r) => (
          <li key={r.id}>
            <span>
              {r.name} <small>{r.email} · {r.status === 'revoked' ? 'withdrawn' : 'rejected'}</small>
            </span>
            <button className="textButton" disabled={busy} onClick={() => act(() => service.withdraw(r.id), r.name + ' can ask again')}>
              Allow a new request
            </button>
          </li>
        ))}
      </ul>
      <h3>Campaigns</h3>
      {!data.campaigns.length && <p className="hint">No campaigns yet.</p>}
      <ul className="people">
        {data.campaigns.map((c) => (
          <li key={c.id}>
            <span>
              <b>{c.name}</b> <small>DM: {c.dmName}{c.closed ? ' · closed' : ''}</small>
            </span>
            {c.closed ? (
              <button className="textButton" disabled={busy} onClick={() => act(() => service.change(c.id, { closed: false }), c.name + ' is open again')}>
                Reopen
              </button>
            ) : (
              <Sure label="Close" ask={'Close ' + c.name + ' for its players?'} disabled={busy} act={() => act(() => service.change(c.id, { closed: true }), c.name + ' is closed')} />
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
