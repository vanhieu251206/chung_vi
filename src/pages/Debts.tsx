import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Page } from 'konsta/react'
import { PartyPopper } from 'lucide-react'
import { useMyGroups, type Person } from '@/data/me'
import { MainTabbar } from '@/components/layout/Tabbar'
import { HIDE_KEY } from '@/lib/money'
import { MintTop, Panel, PanelSheet, PersonRow, Row, Signed, WhiteCard } from '@/components/ui/rows'
import { Avatar, Empty, Loading, Money, PageTitle, Sheet, Wrap } from '@/components/ui/base'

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
      <Wrap>
        <PageTitle title="Công nợ" />
        <MintTop tab title="Công nợ">
          <WhiteCard className="grid grid-cols-2 p-5 pb-4">
            <div className="min-w-0">
              <div className="text-[13px] opacity-60">Bạn cần trả</div>
              <div className="truncate text-[22px] leading-tight font-bold text-red-500">{hide ? hid : <Money value={sum(owe)} />}</div>
              <div className="text-[12px] opacity-50">{owe.length} người</div>
            </div>
            <div className="min-w-0 border-l border-black/[.06] pl-4 dark:border-white/10">
              <div className="text-[13px] opacity-60">Cần thu về</div>
              <div className="truncate text-[22px] leading-tight font-bold text-primary">{hide ? hid : <Money value={sum(owed)} />}</div>
              <div className="text-[12px] opacity-50">{owed.length} người</div>
            </div>
          </WhiteCard>
        </MintTop>

        <PanelSheet>
          {!list && <Loading />}
          {list && people.length === 0 && (
            <Empty icon={<PartyPopper className="h-8 w-8" />} text="Bạn không nợ ai, cũng không ai nợ bạn." />
          )}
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
            <p className="px-3 pb-2 text-[13px] opacity-45">Chọn một người để trả nợ (quét VietQR), báo đã trả hoặc nhắc nợ.</p>
          )}
        </PanelSheet>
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
