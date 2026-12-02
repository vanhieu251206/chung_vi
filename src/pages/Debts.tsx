import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Page } from 'konsta/react'
import { PartyPopper } from 'lucide-react'
import { useMyGroups, type Person } from '../data'
import { MainTabbar } from '../components/Tabbar'
import { HIDE_KEY } from '../utils'
import { Panel, PersonRow, Row, Signed } from '../components/rows'
import { Avatar, Empty, Loading, MobileTitle, Money, PageTitle, Sheet, Wrap } from '../components/ui'

/** Tab Công nợ: gộp số dư theo từng người qua mọi nhóm */
export default function DebtsPage() {
  const { list, people, groupName } = useMyGroups()
  const [open, setOpen] = useState<Person | null>(null)
  const nav = useNavigate()
  const hide = localStorage.getItem(HIDE_KEY) === '1'

  const owe = people.filter((p) => p.net < 0)
  const owed = people.filter((p) => p.net > 0)
  const sum = (ps: Person[]) => ps.reduce((s, p) => s + Math.abs(p.net), 0)
  const pair = (gid: string, mid: string) => { setOpen(null); nav(`/g/${gid}/pair/${mid}`) }
  const pick = (p: Person) => (p.groups.length === 1 ? pair(p.groups[0].gid, p.groups[0].mid) : setOpen(p))
  const sub = (p: Person) => (p.groups.length === 1 ? groupName[p.groups[0].gid] : `${p.groups.length} nhóm`)
  const hid = <span className="tracking-widest">••••••</span>

  return (
    <Page className="pb-28 max-md:!bg-white md:pb-10 max-md:dark:!bg-neutral-950">
      <MobileTitle title="Công nợ" />
      <Wrap>
        <PageTitle title="Công nợ" />
        <div className="grid grid-cols-2 gap-3 px-4">
          <div className="rounded-3xl bg-red-500/[.07] p-4">
            <div className="text-[13px] opacity-60">Bạn cần trả</div>
            <div className="text-[20px] font-bold text-red-500">{hide ? hid : <Money value={sum(owe)} />}</div>
            <div className="text-[12px] opacity-50">{owe.length} người</div>
          </div>
          <div className="rounded-3xl bg-primary/[.08] p-4">
            <div className="text-[13px] opacity-60">Cần thu về</div>
            <div className="text-[20px] font-bold text-primary">{hide ? hid : <Money value={sum(owed)} />}</div>
            <div className="text-[12px] opacity-50">{owed.length} người</div>
          </div>
        </div>

        {!list && <Loading />}
        {list && people.length === 0 && (
          <Empty icon={<PartyPopper className="h-8 w-8" />} text="Bạn không nợ ai, cũng không ai nợ bạn." />
        )}

        <div className="mt-4 space-y-4 px-2 md:px-4">
          {owe.length > 0 && (
            <Panel title="Bạn cần trả">
              {owe.map((p) => <PersonRow key={p.key} p={p} hide={hide} sub={sub(p)} onClick={() => pick(p)} />)}
            </Panel>
          )}
          {owed.length > 0 && (
            <Panel title="Người nợ bạn">
              {owed.map((p) => <PersonRow key={p.key} p={p} hide={hide} sub={sub(p)} onClick={() => pick(p)} />)}
            </Panel>
          )}
          {people.length > 0 && (
            <p className="px-3 text-[13px] opacity-45">Chọn một người để trả nợ (quét VietQR), báo đã trả hoặc nhắc nợ.</p>
          )}
        </div>
      </Wrap>

      <Sheet opened={!!open} onClose={() => setOpen(null)}
        title={open && <span className="flex items-center justify-center gap-2 md:justify-start">
          <Avatar name={open.name} url={open.avatar} size={28} />{open.name} · <Signed value={open.net} hide={hide} /></span>}>
        <div className="px-2 pt-2">
          {open?.groups.map((g) => (
            <Row key={g.gid} onClick={() => pair(g.gid, g.mid)} media={<Avatar name={groupName[g.gid] || '?'} size={40} />}
              title={groupName[g.gid]} sub={g.net > 0 ? 'nợ bạn trong nhóm này' : 'bạn nợ trong nhóm này'}
              right={<Signed value={g.net} hide={hide} className="text-[15px]" />} />
          ))}
        </div>
      </Sheet>

      <MainTabbar active="debts" />
    </Page>
  )
}
