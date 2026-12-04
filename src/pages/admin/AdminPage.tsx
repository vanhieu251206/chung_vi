import { useCallback, useEffect, useState } from 'react'
import { Page } from 'konsta/react'
import { ChevronLeft, RefreshCw, ShieldAlert } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Empty, Loading, MobileTitle, PageTitle, useGoBack, Wrap } from '@/components/ui/base'
import { type Overview, type Day, type Cohort } from './types'
import { Dashboard } from './Dashboard'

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
