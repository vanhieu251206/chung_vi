import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Search, Smartphone } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Panel } from '@/components/ui/rows'
import { Avatar, Loading } from '@/components/ui/base'
import { fmt } from '@/lib/money'
import { fmtDate, timeAgo } from '@/lib/date'
import { type UserRow, type FeedbackRow, type GroupRow } from './types'

/* ---------------- Danh sách người dùng / nhóm ---------------- */
function useList<T>(fn: string) {
  const [q, setQ] = useState('')
  const [page, setPage] = useState(0)
  const [data, setData] = useState<{ total: number; rows: T[] } | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => {
      supabase.rpc(fn, { p_q: q, p_limit: 20, p_offset: page * 20 }).then(({ data }) => setData(data))
    }, 250)
    return () => clearTimeout(t)
  }, [fn, q, page, tick])
  return { q, setQ: (s: string) => { setQ(s); setPage(0) }, page, setPage, data, reload: () => setTick((n) => n + 1) }
}

function ListShell({ title, q, setQ, page, setPage, total, children }:
  { title: string; q: string; setQ: (s: string) => void; page: number; setPage: (n: number) => void; total?: number; children: ReactNode }) {
  const pages = Math.max(1, Math.ceil((total ?? 0) / 20))
  return (
    <Panel title={<>{title} <span className="text-[14px] font-normal opacity-50">{total ?? ''}</span></>}>
      <div className="px-3 pb-2">
        <label className="flex items-center gap-2 rounded-xl bg-black/5 px-3 py-2 dark:bg-white/10">
          <Search className="h-4 w-4 opacity-50" />
          <input aria-label="Tìm kiếm" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm…" className="min-w-0 flex-1 bg-transparent !text-[15px] outline-none" />
        </label>
      </div>
      {children}
      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 px-3 pt-1 pb-3 text-[13px]">
          <button disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded-full px-3 py-1 text-primary disabled:opacity-30">‹ Trước</button>
          <span className="tabular opacity-60">{page + 1}/{pages}</span>
          <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)} className="rounded-full px-3 py-1 text-primary disabled:opacity-30">Sau ›</button>
        </div>
      )}
    </Panel>
  )
}

export function Users({ onChanged }: { onChanged: () => void }) {
  const l = useList<UserRow>('admin_users')
  const [busy, setBusy] = useState<string | null>(null)
  const toggle = async (u: UserRow) => {
    setBusy(u.id)
    const { error } = await supabase.rpc('admin_set_test', { p_user: u.id, p_test: !u.is_test })
    setBusy(null)
    if (error) return alert(error.message)
    l.reload(); onChanged()
  }
  return (
    <ListShell title="Người dùng" {...l} total={l.data?.total}>
      {!l.data ? <Loading /> : l.data.rows.map((u) => (
        <div key={u.id} className="flex items-center gap-3 px-3 py-2">
          <Avatar name={u.display_name || '?'} url={u.avatar_url} size={38} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 truncate text-[15px] font-semibold">{u.display_name}
              {u.is_admin && <span className="rounded bg-primary/15 px-1.5 text-[10px] text-primary">ADMIN</span>}
              {u.is_test && <span className="rounded bg-amber-500/15 px-1.5 text-[10px] text-amber-700 dark:text-amber-400">TEST</span>}
              {u.installed && <Smartphone className="h-3.5 w-3.5 shrink-0 opacity-50" aria-label="Đã cài app" />}
            </div>
            <div className="truncate text-[12px] opacity-55">{u.email}</div>
            <div className="truncate text-[12px] opacity-45">
              Tạo {fmtDate(u.created_at)} · {u.groups} nhóm · {u.days_active} ngày dùng{u.src ? ` · nguồn ${u.src}` : ''}{u.referred_by ? ' · được mời' : ''}
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1 text-[12px]">
            <span className="opacity-55">{u.last_seen_at ? timeAgo(u.last_seen_at) : 'chưa ghi'}</span>
            <button onClick={() => toggle(u)} disabled={busy === u.id}
              className="rounded-full px-2 py-0.5 text-primary hover:bg-primary/10 disabled:opacity-40">
              {u.is_test ? 'Bỏ test' : 'Đánh dấu test'}
            </button>
          </div>
        </div>
      ))}
    </ListShell>
  )
}

export function Groups() {
  const l = useList<GroupRow>('admin_groups')
  return (
    <ListShell title="Nhóm" {...l} total={l.data?.total}>
      {!l.data ? <Loading /> : l.data.rows.map((g) => (
        <div key={g.id} className="flex items-center gap-3 px-3 py-2">
          <Avatar name={g.name} size={38} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 truncate text-[15px] font-semibold">{g.name}
              {g.is_test && <span className="rounded bg-amber-500/15 px-1.5 text-[10px] text-amber-700 dark:text-amber-400">TEST</span>}
            </div>
            <div className="truncate text-[12px] opacity-55">
              {g.members} thành viên{g.virtual ? ` (${g.virtual} ảo)` : ''} · {g.expenses} khoản · {fmt(g.amount)}
            </div>
            <div className="truncate text-[12px] opacity-45">Chủ: {g.owner || '?'} · tạo {fmtDate(g.created_at)}</div>
          </div>
          <div className="shrink-0 text-right text-[12px] opacity-55">{g.last_activity ? timeAgo(g.last_activity) : '—'}</div>
        </div>
      ))}
    </ListShell>
  )
}

/* ---------------- Góp ý / báo lỗi từ người dùng ---------------- */
const KIND: Record<FeedbackRow['kind'], [string, string]> = {
  bug: ['Lỗi', 'bg-red-500/15 text-red-600 dark:text-red-400'],
  idea: ['Ý tưởng', 'bg-primary/15 text-primary'],
  other: ['Khác', 'bg-black/10 dark:bg-white/15'],
}

export function Feedbacks() {
  const [onlyNew, setOnlyNew] = useState(true)
  const [data, setData] = useState<{ total: number; new: number; rows: FeedbackRow[] } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const load = useCallback(() => {
    supabase.rpc('admin_feedback', { p_status: onlyNew ? 'new' : null, p_limit: 50 }).then(({ data, error }) => {
      if (error) return setErr(/function|schema cache/i.test(error.message) ? 'Chưa chạy patch 006_feedback.sql trên Supabase.' : error.message)
      setErr(null); setData(data)
    })
  }, [onlyNew])
  useEffect(() => { load() }, [load])

  const mark = async (f: FeedbackRow) => {
    setBusy(f.id)
    const { error } = await supabase.rpc('admin_set_feedback', { p_id: f.id, p_status: f.status === 'new' ? 'done' : 'new' })
    setBusy(null)
    if (error) return alert(error.message)
    load()
  }

  return (
    <Panel title={<span className="flex items-center gap-2">Góp ý / báo lỗi
      {!!data?.new && <span className="rounded-full bg-red-500 px-2 text-[12px] leading-5 text-white">{data.new} mới</span>}</span>}
      right={<button onClick={() => setOnlyNew(!onlyNew)} className="rounded-full bg-black/5 px-3 py-1 text-[13px] font-medium dark:bg-white/10">
        {onlyNew ? 'Xem tất cả' : 'Chỉ chưa xử lý'}</button>}>
      {err ? <p className="px-3 pb-3 text-[14px] text-red-500">{err}</p>
        : !data ? <Loading />
        : data.rows.length === 0 ? <p className="px-3 pb-3 text-[14px] opacity-50">{onlyNew ? 'Không có góp ý mới.' : 'Chưa có góp ý nào.'}</p>
        : data.rows.map((f) => (
          <div key={f.id} className={'flex gap-3 px-3 py-2.5 ' + (f.status === 'done' ? 'opacity-50' : '')}>
            <Avatar name={f.display_name || '?'} url={f.avatar_url} size={38} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[14px]">
                <span className={'rounded px-1.5 text-[11px] font-semibold ' + KIND[f.kind][1]}>{KIND[f.kind][0]}</span>
                <b className="truncate">{f.display_name || '(đã xoá)'}</b>
                {f.is_test && <span className="rounded bg-amber-500/15 px-1.5 text-[10px] text-amber-700 dark:text-amber-400">TEST</span>}
                <span className="text-[12px] opacity-50">· {timeAgo(f.created_at)}</span>
              </div>
              <p className="mt-0.5 text-[15px] whitespace-pre-wrap break-words">{f.message}</p>
              <div className="truncate text-[11px] opacity-40" title={f.user_agent || ''}>{f.email} · {f.page} · {f.user_agent}</div>
            </div>
            <button onClick={() => mark(f)} disabled={busy === f.id}
              className="h-fit shrink-0 rounded-full px-2 py-0.5 text-[12px] text-primary hover:bg-primary/10 disabled:opacity-40">
              {f.status === 'new' ? 'Đã xử lý' : 'Mở lại'}
            </button>
          </div>
        ))}
    </Panel>
  )
}
