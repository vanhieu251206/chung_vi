import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'
import type { Activity, Debt, Group, Member, Payment, Profile } from '@/data/types'
import { remain } from '@/lib/money'
import { q } from './query'

export interface MyGroupSummary {
  group: Group
  memberCount: number
  iOwe: number
  owedToMe: number
  pendingForMe: number
}

/** Một người mình đang có công nợ (gộp qua mọi nhóm). net > 0: họ nợ mình */
export interface Person {
  key: string
  name: string
  avatar: string | null
  virtual: boolean
  net: number
  groups: { gid: string; mid: string; net: number }[]
}

export interface MyData {
  uid?: string
  list: MyGroupSummary[] | null
  recent: Activity[]
  people: Person[]
  /** người khác báo đã trả mình — chờ mình xác nhận */
  toConfirm: Payment[]
  /** mình báo đã trả — chờ người nhận xác nhận */
  waiting: Payment[]
  memberName: Record<string, string>
  groupName: Record<string, string>
  error: string | null
}

const EMPTY: MyData = { list: null, recent: [], people: [], toConfirm: [], waiting: [], memberName: {}, groupName: {}, error: null }

// Store dùng chung cho Trang chủ / Công nợ / Hoạt động / tabbar / sidebar → không fetch trùng
let snap: MyData = EMPTY
const subs = new Set<() => void>()
const publish = (s: MyData) => { snap = s; subs.forEach((f) => f()) }
let inflight: Promise<void> | null = null

async function fetchMine(uid: string) {
  try {
    const mine = await q<Member[]>(supabase.from('members').select('*').eq('user_id', uid).eq('active', true))
    const gids = mine.map((m) => m.group_id)
    if (!gids.length) return publish({ ...EMPTY, uid, list: [] })
    const myIds = mine.map((m) => m.id)
    const [groups, members, debts, toConfirm, waiting, acts] = await Promise.all([
      q<Group[]>(supabase.from('groups').select('*').in('id', gids).order('created_at', { ascending: false })),
      q<Member[]>(supabase.from('members').select('*').in('group_id', gids)),
      q<Debt[]>(supabase.from('debts').select('*').in('group_id', gids)
        .or(`from_member_id.in.(${myIds}),to_member_id.in.(${myIds})`)),
      q<Payment[]>(supabase.from('payments').select('*').in('to_member_id', myIds).eq('status', 'pending')
        .order('created_at', { ascending: false })),
      q<Payment[]>(supabase.from('payments').select('*').in('from_member_id', myIds).eq('status', 'pending')
        .order('created_at', { ascending: false })),
      q<Activity[]>(supabase.from('activities').select('*').in('group_id', gids)
        .order('created_at', { ascending: false }).limit(60)),
    ])
    const uids = [...new Set(members.map((m) => m.user_id).filter((u): u is string => !!u && u !== uid))]
    const profs = uids.length ? await q<Profile[]>(supabase.from('profiles').select('*').in('id', uids)) : []
    const prof = Object.fromEntries(profs.map((p) => [p.id, p]))
    const byId = Object.fromEntries(members.map((m) => [m.id, m]))
    const mySet = new Set(myIds)

    // Gộp công nợ theo người (tài khoản thật gộp qua nhóm, thành viên ảo tách riêng)
    const ppl = new Map<string, Person>()
    for (const d of debts) {
      const r = remain(d)
      if (!r) continue
      const mineFrom = mySet.has(d.from_member_id)
      const other = byId[mineFrom ? d.to_member_id : d.from_member_id]
      if (!other || mySet.has(other.id)) continue
      const delta = mineFrom ? -r : r
      const key = other.user_id ?? 'm:' + other.id
      const p = ppl.get(key) ?? {
        key, name: (other.user_id && prof[other.user_id]?.display_name) || other.display_name,
        avatar: other.user_id ? prof[other.user_id]?.avatar_url ?? null : null, virtual: !other.user_id, net: 0, groups: [],
      }
      p.net += delta
      const g = p.groups.find((x) => x.gid === d.group_id)
      if (g) g.net += delta; else p.groups.push({ gid: d.group_id, mid: other.id, net: delta })
      ppl.set(key, p)
    }
    const people = [...ppl.values()]
      .map((p) => ({ ...p, groups: p.groups.filter((g) => g.net !== 0) }))
      .filter((p) => p.groups.length)
      .sort((a, b) => Math.abs(b.net) - Math.abs(a.net))

    publish({
      uid, error: null, recent: acts, people, toConfirm, waiting,
      memberName: Object.fromEntries(members.map((m) => [m.id, (m.user_id && prof[m.user_id]?.display_name) || m.display_name])),
      groupName: Object.fromEntries(groups.map((g) => [g.id, g.name])),
      list: groups.map((g) => {
        const me = mine.find((m) => m.group_id === g.id)!
        let iOwe = 0, owedToMe = 0
        for (const d of debts) {
          if (d.group_id !== g.id) continue
          if (d.from_member_id === me.id) iOwe += remain(d)
          if (d.to_member_id === me.id) owedToMe += remain(d)
        }
        return {
          group: g, iOwe, owedToMe,
          memberCount: members.filter((m) => m.group_id === g.id && m.active).length,
          pendingForMe: toConfirm.filter((p) => p.group_id === g.id).length,
        }
      }),
    })
  } catch (e) {
    publish({ ...snap, uid, error: (e as Error).message })
  }
}

/** Dữ liệu tổng hợp các nhóm của tôi (dùng chung, tự làm mới khi mở lại app) */
export function useMyGroups() {
  const { session } = useAuth()
  const uid = session?.user.id
  const s = useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb) } }, () => snap)

  const reload = useCallback(() => {
    if (!uid) return Promise.resolve()
    inflight ??= fetchMine(uid).finally(() => { inflight = null })
    return inflight
  }, [uid])

  useEffect(() => {
    reload()
    const onVisible = () => document.visibilityState === 'visible' && reload()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [reload])

  return { ...(s.uid === uid ? s : EMPTY), reload }
}
