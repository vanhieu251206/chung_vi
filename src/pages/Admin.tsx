import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Page } from 'konsta/react'
import { ChevronLeft, RefreshCw, Search, ShieldAlert, Smartphone } from 'lucide-react'
import { supabase } from '../supabase'
import { Panel } from '../components/rows'
import { Avatar, Empty, Loading, MobileTitle, PageTitle, useGoBack, Wrap } from '../components/ui'
import { fmt, fmtDate, timeAgo } from '../utils'

/* ---------------- Kiểu dữ liệu trả về từ RPC ---------------- */
interface Overview {
  include_test: boolean; test_users: number
  users_total: number; users_new_7d: number; users_new_30d: number
  dau: number; wau: number; mau: number; tracked_since: string | null
  groups_total: number; groups_real: number; groups_active_7d: number
  expenses_total: number; expenses_7d: number; amount_total: number
  funnel: { signed_up: number; in_group: number; in_real_group: number; activated: number }
  activation_30d: { cohort: number; activated: number }
  debt_total: number; debt_paid: number; payments_confirmed: number; payments_pending: number
  settle_hours_avg: number | null; bank_ready: number
  virtual_now: number; virtual_claimed: number
  invites_30d: number; inviters_30d: number; referred_30d: number; installed: number
  sources: { src: string; n: number }[]
}
interface Day { day: string; new_users: number; active: number; expenses: number; new_groups: number }
interface Cohort { week_start: string; size: number; n1: number; d1: number; n7: number; d7: number; n30: number; d30: number }
interface UserRow {
  id: string; display_name: string; avatar_url: string | null; email: string; created_at: string
  last_seen_at: string | null; src: string | null; installed: boolean | null; referred_by: string | null
  groups: number; days_active: number; is_admin: boolean; is_test: boolean
}
interface FeedbackRow {
  id: string; kind: 'bug' | 'idea' | 'other'; message: string; page: string | null; user_agent: string | null
  status: 'new' | 'done'; created_at: string; display_name: string | null; avatar_url: string | null; email: string | null; is_test: boolean
}
interface GroupRow { id: string; name: string; created_at: string; owner: string | null; members: number; virtual: number; expenses: number; amount: number; last_activity: string | null; is_test: boolean }

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0)
const num = (n: number) => new Intl.NumberFormat('vi-VN').format(n)

export default function AdminPage() {
  const [ov, setOv] = useState<Overview | null>(null)
  const [days, setDays] = useState<Day[]>([])
  const [ret, setRet] = useState<Cohort[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [withTest, setWithTest] = useState(false)
  const back = useGoBack()

  const load = useCallback(async () => {
    setLoading(true)
    const t = { p_include_test: withTest }
    const [a, b, c] = await Promise.all([
      supabase.rpc('admin_overview', t), supabase.rpc('admin_daily', { p_days: 30, ...t }), supabase.rpc('admin_retention', { p_weeks: 8, ...t }),
    ])
    setLoading(false)
    const e = a.error || b.error || c.error
    if (e) {
      setErr(/không có quyền/i.test(e.message) ? 'Tài khoản này không có quyền quản trị.'
        : /function|schema cache/i.test(e.message) ? 'Chưa chạy đủ patch trên Supabase (004_analytics_admin.sql, 005_exclude_test.sql).' : e.message)
      return
    }
    setErr(null); setOv(a.data); setDays(b.data ?? []); setRet(c.data ?? [])
  }, [withTest])
  useEffect(() => { load() }, [load])

  const refresh = (
    <button onClick={load} disabled={loading} aria-label="Làm mới"
      className="rounded-full p-2 text-primary hover:bg-primary/10 disabled:opacity-40">
      <RefreshCw className={'h-5 w-5 ' + (loading ? 'animate-spin' : '')} />
    </button>
  )

  return (
    <Page className="pb-16">
      <MobileTitle right={refresh} title={<span className="flex items-center gap-2">
        <button onClick={back} aria-label="Quay lại" className="-ml-2 rounded-full p-1 active:bg-black/5"><ChevronLeft className="h-7 w-7" /></button>Quản trị</span>} />
      <Wrap className="xl:max-w-6xl">
        <PageTitle title="Quản trị" right={refresh} />
        {err && <Empty icon={<ShieldAlert className="h-8 w-8" />} text={err} />}
        {!err && !ov && <Loading />}
        {ov && <Dashboard ov={ov} days={days} ret={ret} withTest={withTest} setWithTest={setWithTest} reload={load} />}
      </Wrap>
    </Page>
  )
}

function Dashboard({ ov, days, ret, withTest, setWithTest, reload }:
  { ov: Overview; days: Day[]; ret: Cohort[]; withTest: boolean; setWithTest: (v: boolean) => void; reload: () => void }) {
  const k = ov.mau ? ov.referred_30d / ov.mau : 0
  return (
    <div className="space-y-4 px-3 md:px-4">
      {ov.tracked_since && (
        <p className="px-1 text-[13px] opacity-55">
          Số liệu mở app / retention / lời mời bắt đầu ghi từ {fmtDate(ov.tracked_since)}. Các số về nhóm, khoản chi, thanh toán tính từ toàn bộ dữ liệu.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 px-1 text-[13px]">
        <span className="opacity-55">
          {withTest ? `Đang tính cả ${ov.test_users} tài khoản test.` : `Đã loại ${ov.test_users} tài khoản test (email chungvi.test.* hoặc bạn tự đánh dấu) và nhóm chỉ có tài khoản test.`}
        </span>
        <button onClick={() => setWithTest(!withTest)}
          className={'rounded-full px-3 py-1 font-medium ' + (withTest ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400' : 'bg-black/5 dark:bg-white/10')}>
          {withTest ? 'Ẩn dữ liệu test' : 'Hiện cả dữ liệu test'}
        </button>
      </div>

      <Section title="Tăng trưởng & sử dụng">
        <Tile label="Người dùng" value={num(ov.users_total)} sub={`+${ov.users_new_7d} trong 7 ngày · +${ov.users_new_30d} trong 30 ngày`} />
        <Tile label="Hoạt động hôm nay / 7 ngày / 30 ngày" value={`${ov.dau} / ${ov.wau} / ${ov.mau}`}
          sub={`Độ "dính" WAU/MAU: ${pct(ov.wau, ov.mau)}%`} />
        <Tile label="Nhóm hoạt động 7 ngày" value={num(ov.groups_active_7d)} accent
          sub={`${ov.groups_real} nhóm có ≥ 2 người thật · ${ov.groups_total} nhóm`} hint="Chỉ số chính (North Star)" />
        <Tile label="Kích hoạt trong 7 ngày đầu" value={`${pct(ov.activation_30d.activated, ov.activation_30d.cohort)}%`}
          sub={`${ov.activation_30d.activated}/${ov.activation_30d.cohort} user đăng ký 30 ngày qua`} hint="Vào nhóm ≥ 2 người thật và có khoản chi" />
      </Section>

      <DailyChart days={days} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Funnel f={ov.funnel} />
        <Retention rows={ret} />
      </div>

      <Section title="Lan truyền (30 ngày)">
        <Tile label="Lượt gửi lời mời" value={num(ov.invites_30d)} sub={`${ov.inviters_30d} người đã mời`} />
        <Tile label="Đăng ký nhờ lời mời" value={num(ov.referred_30d)} sub={`${pct(ov.referred_30d, ov.users_new_30d)}% user mới`} />
        <Tile label="Hệ số lan truyền K (ước tính)" value={k.toFixed(2)} accent={k >= 1}
          sub="Đăng ký nhờ mời ÷ user hoạt động 30 ngày" hint="K ≥ 1: app tự lớn" />
        <Tile label="Thành viên ảo được nhận" value={num(ov.virtual_claimed)} sub={`${ov.virtual_now} thành viên ảo đang chờ`} />
      </Section>

      <Section title="Tiền & thanh toán">
        <Tile label="Khoản chi" value={num(ov.expenses_total)} sub={`+${ov.expenses_7d} trong 7 ngày`} />
        <Tile label="Tổng tiền đã ghi" value={fmt(ov.amount_total)} />
        <Tile label="Nợ đã tất toán" value={`${pct(ov.debt_paid, ov.debt_total)}%`} sub={`${fmt(ov.debt_paid)} / ${fmt(ov.debt_total)}`} />
        <Tile label="Thanh toán" value={`${ov.payments_confirmed} xác nhận`}
          sub={`${ov.payments_pending} đang chờ${ov.settle_hours_avg != null ? ` · TB ${ov.settle_hours_avg} giờ để xác nhận` : ''}`} />
        <Tile label="Đã nhập TK ngân hàng" value={`${pct(ov.bank_ready, ov.users_total)}%`} sub={`${ov.bank_ready} người`} />
        <Tile label="Đã cài app (PWA)" value={num(ov.installed)} sub={`${pct(ov.installed, ov.mau)}% user hoạt động 30 ngày`} />
      </Section>

      {ov.sources.length > 0 && (
        <Panel title="Nguồn đăng ký (30 ngày)">
          <div className="space-y-1.5 px-3 pb-3">
            {ov.sources.map((s) => (
              <Bar key={s.src} label={s.src} value={s.n} max={ov.sources[0].n} right={`${s.n}`} />
            ))}
          </div>
        </Panel>
      )}

      <Feedbacks />

      <div className="grid gap-4 xl:grid-cols-2">
        <Users onChanged={reload} />
        <Groups />
      </div>
    </div>
  )
}

/* ---------------- Thẻ số liệu ---------------- */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="px-1 pb-2 text-[16px] font-bold">{title}</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">{children}</div>
    </section>
  )
}

function Tile({ label, value, sub, hint, accent }: { label: string; value: ReactNode; sub?: string; hint?: string; accent?: boolean }) {
  return (
    <div title={hint} className={'rounded-2xl p-3.5 ring-1 md:p-4 '
      + (accent ? 'bg-primary/[.08] ring-primary/25' : 'bg-white ring-black/5 dark:bg-neutral-900 dark:ring-white/10')}>
      <div className="text-[12px] leading-snug opacity-60">{label}</div>
      <div className="tabular mt-1 truncate text-[22px] leading-tight font-bold md:text-[26px]">{value}</div>
      {sub && <div className="mt-1 text-[12px] leading-snug opacity-55">{sub}</div>}
      {hint && <div className="mt-1 text-[11px] font-medium text-primary">{hint}</div>}
    </div>
  )
}

/* ---------------- Biểu đồ cột theo ngày (1 chuỗi, chọn chỉ số) ---------------- */
const METRICS = [
  ['active', 'Người hoạt động'], ['new_users', 'User mới'], ['expenses', 'Khoản chi'], ['new_groups', 'Nhóm mới'],
] as const
type MetricKey = (typeof METRICS)[number][0]

function DailyChart({ days }: { days: Day[] }) {
  const [m, setM] = useState<MetricKey>('active')
  const [hover, setHover] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  const vals = days.map((d) => d[m])
  const max = Math.max(1, ...vals)
  const total = vals.reduce((s, v) => s + v, 0)
  const label = METRICS.find((x) => x[0] === m)![1]
  const short = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
  const h = hover != null ? days[hover] : null

  return (
    <Panel title={`${label} theo ngày`}
      right={<button onClick={() => setTable((t) => !t)} className="text-[13px] font-medium text-primary">{table ? 'Xem biểu đồ' : 'Xem bảng'}</button>}>
      <div className="flex flex-wrap gap-2 px-3 pb-2">
        {METRICS.map(([k, l]) => (
          <button key={k} onClick={() => setM(k)}
            className={'rounded-full px-3 py-1 text-[13px] font-medium ' + (m === k ? 'bg-primary text-white' : 'bg-black/5 dark:bg-white/10')}>{l}</button>
        ))}
        <span className="ml-auto self-center text-[13px] opacity-55">30 ngày: <b className="tabular">{num(total)}</b></span>
      </div>

      {table ? (
        <div className="max-h-72 overflow-y-auto px-3 pb-3">
          <table className="tabular w-full text-[13px]">
            <thead className="sticky top-0 bg-white text-left opacity-60 dark:bg-neutral-900"><tr><th className="py-1 font-medium">Ngày</th>
              {METRICS.map(([k, l]) => <th key={k} className="py-1 text-right font-medium">{l}</th>)}</tr></thead>
            <tbody>{[...days].reverse().map((d) => (
              <tr key={d.day} className="border-t border-black/5 dark:border-white/10"><td className="py-1">{short(d.day)}</td>
                {METRICS.map(([k]) => <td key={k} className="py-1 text-right">{d[k]}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      ) : (
        <div className="px-3 pb-3">
          <div className="relative">
            {/* nhãn trục y tối giản: giá trị lớn nhất */}
            <div className="tabular absolute top-0 left-0 text-[11px] opacity-45">{max}</div>
            <div className="absolute inset-x-0 top-2 border-t border-dashed border-black/10 dark:border-white/10" />
            <div className="flex h-44 items-end gap-[2px] pt-2" onMouseLeave={() => setHover(null)}>
              {days.map((d, i) => (
                <button key={d.day} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(i)}
                  aria-label={`${short(d.day)}: ${d[m]} ${label.toLowerCase()}`}
                  className="group flex h-full flex-1 items-end">
                  <span className={'w-full rounded-t-[4px] transition-colors ' + (hover === i ? 'bg-primary' : 'bg-primary/70 group-hover:bg-primary')}
                    style={{ height: d[m] ? `${Math.max(3, (d[m] / max) * 100)}%` : '2px', opacity: d[m] ? 1 : 0.25 }} />
                </button>
              ))}
            </div>
            {h && (
              <div className="pointer-events-none absolute -top-1 rounded-lg bg-neutral-900 px-2.5 py-1.5 text-[12px] text-white shadow-lg dark:bg-white dark:text-black"
                style={{ left: `clamp(0px, calc(${((hover! + 0.5) / days.length) * 100}% - 60px), calc(100% - 120px))`, width: 120 }}>
                <div className="opacity-70">{fmtDate(h.day)}</div>
                <div className="tabular font-semibold">{h[m]} {label.toLowerCase()}</div>
              </div>
            )}
          </div>
          <div className="tabular mt-1 flex justify-between border-t border-black/10 pt-1 text-[11px] opacity-50 dark:border-white/10">
            <span>{days[0] && short(days[0].day)}</span>
            <span>{days[15] && short(days[15].day)}</span>
            <span>{days.at(-1) && short(days.at(-1)!.day)}</span>
          </div>
        </div>
      )}
    </Panel>
  )
}

/* ---------------- Phễu kích hoạt ---------------- */
function Bar({ label, value, max, right }: { label: string; value: number; max: number; right: string }) {
  return (
    <div>
      <div className="flex justify-between text-[13px]"><span>{label}</span><span className="tabular font-semibold">{right}</span></div>
      <div className="mt-1 h-2.5 rounded-full bg-black/5 dark:bg-white/10">
        <div className="h-full rounded-full bg-primary" style={{ width: `${max ? Math.max(1.5, (value / max) * 100) : 0}%` }} />
      </div>
    </div>
  )
}

function Funnel({ f }: { f: Overview['funnel'] }) {
  const steps: [string, number][] = [
    ['Đăng ký', f.signed_up], ['Vào ít nhất 1 nhóm', f.in_group],
    ['Ở nhóm có ≥ 2 người thật', f.in_real_group], ['Có khoản chi trong nhóm đó (kích hoạt)', f.activated],
  ]
  return (
    <Panel title="Phễu kích hoạt (toàn thời gian)">
      <div className="space-y-3 px-3 pb-3">
        {steps.map(([l, v], i) => (
          <Bar key={l} label={l} value={v} max={f.signed_up}
            right={i === 0 ? num(v) : `${num(v)} · ${pct(v, f.signed_up)}%`} />
        ))}
        <p className="text-[12px] opacity-50">Rơi nhiều nhất ở bước nào thì ưu tiên sửa trải nghiệm ở bước đó.</p>
      </div>
    </Panel>
  )
}

/* ---------------- Retention theo cohort ---------------- */
function Retention({ rows }: { rows: Cohort[] }) {
  const cell = (hit: number, n: number) => {
    if (!n) return <td className="py-1.5 text-center opacity-30">—</td>
    const p = pct(hit, n)
    return (
      <td className="py-1 text-center">
        <span className="tabular inline-block min-w-12 rounded-md px-1.5 py-0.5 font-medium"
          style={{ background: `rgb(15 157 118 / ${0.08 + (p / 100) * 0.6})` }}>{p}%</span>
      </td>
    )
  }
  return (
    <Panel title="Giữ chân theo tuần đăng ký">
      {rows.length === 0 ? <p className="px-3 pb-3 text-[14px] opacity-55">Chưa có user mới trong 8 tuần qua.</p> : (
        <div className="overflow-x-auto px-3 pb-3">
          <table className="tabular w-full text-[13px]">
            <thead className="text-left opacity-60"><tr>
              <th className="py-1 font-medium">Tuần</th><th className="py-1 text-right font-medium">User</th>
              <th className="py-1 text-center font-medium">D1</th><th className="py-1 text-center font-medium">D7</th><th className="py-1 text-center font-medium">D30</th>
            </tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.week_start} className="border-t border-black/5 dark:border-white/10">
                <td className="py-1.5">{fmtDate(r.week_start).slice(0, 5)}</td>
                <td className="py-1.5 text-right">{r.size}</td>
                {cell(r.d1, r.n1)}{cell(r.d7, r.n7)}{cell(r.d30, r.n30)}
              </tr>
            ))}</tbody>
          </table>
          <p className="mt-2 text-[12px] opacity-50">D1: mở lại ngày hôm sau · D7: trong ngày 7–13 · D30: trong ngày 30–36. “—”: cohort chưa đủ ngày. Mốc tốt: D1 &gt; 30%, D7 &gt; 15%, D30 &gt; 8%.</p>
        </div>
      )}
    </Panel>
  )
}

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

function Users({ onChanged }: { onChanged: () => void }) {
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

function Groups() {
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

function Feedbacks() {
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
