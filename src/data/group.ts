import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'
import type { Activity, Debt, Expense, Group, Member, Payment, Profile, Share } from '@/data/types'
import { remain, sumPairs } from '@/lib/money'
import { q } from './query'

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
    const pairs = sumPairs(openDebts)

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
