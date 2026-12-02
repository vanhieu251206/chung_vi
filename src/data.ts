import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import { useAuth } from './auth'
import type { Activity, Debt, Expense, Group, Member, Payment, Profile, Share } from './types'
import { remain } from './utils'

export interface GroupData {
  group: Group
  members: Member[]
  expenses: Expense[]
  shares: Share[]
  debts: Debt[]
  payments: Payment[]
  activities: Activity[]
  profiles: Record<string, Profile>
}

async function q<T>(p: PromiseLike<{ data: T | null; error: unknown }>): Promise<T> {
  const { data, error } = await p
  if (error) throw error
  return data as T
}

/** Tải toàn bộ dữ liệu 1 nhóm + tự reload khi có thay đổi realtime */
export function useGroupData(gid: string | undefined) {
  const [data, setData] = useState<GroupData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    if (!gid) return
    try {
      const [group, members, expenses, debts, payments, activities] = await Promise.all([
        q<Group | null>(supabase.from('groups').select('*').eq('id', gid).maybeSingle()),
        q<Member[]>(supabase.from('members').select('*').eq('group_id', gid).order('created_at')),
        q<Expense[]>(supabase.from('expenses').select('*').eq('group_id', gid)
          .order('expense_date', { ascending: false }).order('created_at', { ascending: false })),
        q<Debt[]>(supabase.from('debts').select('*').eq('group_id', gid).order('created_at')),
        q<Payment[]>(supabase.from('payments').select('*').eq('group_id', gid).order('created_at', { ascending: false })),
        q<Activity[]>(supabase.from('activities').select('*').eq('group_id', gid)
          .order('created_at', { ascending: false }).limit(100)),
      ])
      if (!group) { setError('Không tìm thấy nhóm hoặc bạn không còn trong nhóm'); return }
      const eids = expenses.map((e) => e.id)
      const uids = members.map((m) => m.user_id).filter(Boolean) as string[]
      const [shares, profs] = await Promise.all([
        eids.length ? q<Share[]>(supabase.from('expense_shares').select('*').in('expense_id', eids)) : Promise.resolve([]),
        uids.length ? q<Profile[]>(supabase.from('profiles').select('*').in('id', uids)) : Promise.resolve([]),
      ])
      setData({
        group, members, expenses, shares, debts, payments, activities,
        profiles: Object.fromEntries(profs.map((p) => [p.id, p])),
      })
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [gid])

  useEffect(() => {
    load()
    if (!gid) return
    const reload = () => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(load, 300)
    }
    const ch = supabase.channel('group-' + gid)
    for (const table of ['expenses', 'debts', 'payments', 'activities', 'members']) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table, filter: `group_id=eq.${gid}` }, reload)
    }
    ch.subscribe()
    const onVisible = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      supabase.removeChannel(ch)
      document.removeEventListener('visibilitychange', onVisible)
      window.clearTimeout(timer.current)
    }
  }, [gid, load])

  return { data, error, reload: load }
}

/** Tiện ích tính toán trên dữ liệu nhóm cho user hiện tại */
export function useGroupView(data: GroupData | null) {
  const { session } = useAuth()
  return useMemo(() => {
    if (!data) return null
    const uid = session?.user.id
    const me = data.members.find((m) => m.user_id === uid && m.active) || null
    const byId = Object.fromEntries(data.members.map((m) => [m.id, m]))
    const avatarOf = (m?: Member) => (m?.user_id ? data.profiles[m.user_id]?.avatar_url : null)
    const openDebts = data.debts.filter((d) => remain(d) > 0)

    // Tổng nợ theo cặp from→to
    const pairMap = new Map<string, { from: string; to: string; total: number }>()
    for (const d of openDebts) {
      const k = d.from_member_id + '>' + d.to_member_id
      const cur = pairMap.get(k) || { from: d.from_member_id, to: d.to_member_id, total: 0 }
      cur.total += remain(d)
      pairMap.set(k, cur)
    }
    const pairs = [...pairMap.values()].sort((a, b) => b.total - a.total)

    // Với tôi: theo từng người, tôi nợ / họ nợ tôi
    const withMe = new Map<string, { iOwe: number; theyOwe: number }>()
    let iOwe = 0, owedToMe = 0
    if (me) {
      for (const p of pairs) {
        if (p.from === me.id) {
          const c = withMe.get(p.to) || { iOwe: 0, theyOwe: 0 }
          c.iOwe += p.total; withMe.set(p.to, c); iOwe += p.total
        } else if (p.to === me.id) {
          const c = withMe.get(p.from) || { iOwe: 0, theyOwe: 0 }
          c.theyOwe += p.total; withMe.set(p.from, c); owedToMe += p.total
        }
      }
    }
    const pending = data.payments.filter((p) => p.status === 'pending')
    const needMyConfirm = me ? pending.filter((p) => p.to_member_id === me.id) : []
    const totalSpent = data.expenses.reduce((s, e) => s + e.amount, 0)
    const isOwner = data.group.owner_id === uid

    return { me, byId, avatarOf, openDebts, pairs, withMe, iOwe, owedToMe, pending, needMyConfirm, totalSpent, isOwner }
  }, [data, session])
}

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
