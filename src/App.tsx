import { useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AuthProvider, useAuth } from '@/lib/auth'
import { isConfigured } from '@/lib/supabase'
import { App as KonstaApp } from 'konsta/react'
import { DialogProvider, Loading, ToastProvider } from '@/components/ui/base'
import { useKonstaTheme, useSystemDark } from '@/lib/theme'
import AuthPage from '@/pages/Auth'
import Home from '@/pages/Home'
import GroupPage from '@/pages/group/GroupPage'
import ExpenseForm from '@/pages/ExpenseForm'
import PairPage from '@/pages/Pair'
import ProfilePage from '@/pages/Profile'
import JoinPage from '@/pages/Join'
import DebtsPage from '@/pages/Debts'
import ActivityPage from '@/pages/Activity'
import SideNav from '@/components/layout/SideNav'
import AdminPage from '@/pages/admin/AdminPage'
import PrivacyPage from '@/pages/Privacy'
import { trackOpen } from '@/lib/analytics'

const NEXT_KEY = 'chungvi.next'

function Gate() {
  const { session, loading } = useAuth()
  const loc = useLocation()
  const nav = useNavigate()

  // Chưa đăng nhập mà mở link mời → nhớ lại để quay về sau khi đăng nhập
  useEffect(() => {
    if (!loading && !session && loc.pathname.startsWith('/join/')) localStorage.setItem(NEXT_KEY, loc.pathname)
    if (!loading && session) {
      const next = localStorage.getItem(NEXT_KEY)
      if (next) {
        localStorage.removeItem(NEXT_KEY)
        nav(next, { replace: true })
      }
    }
  }, [loading, session, loc.pathname, nav])

  // Số liệu: đánh dấu đã mở app hôm nay (1 lần/ngày, cả khi mở lại từ nền)
  const uid = session?.user.id
  useEffect(() => {
    if (!uid) return
    trackOpen(uid)
    const onVis = () => document.visibilityState === 'visible' && trackOpen(uid)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [uid])

  if (loading) return <Loading />
  if (!session) return loc.pathname === '/privacy' ? <PrivacyPage /> : <AuthPage />
  return (
    <>
      <SideNav />
      {/* Page của Konsta là absolute → vùng nội dung chừa chỗ cho sidebar từ 768px */}
      <div className="relative h-full md:ml-72">
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/join/:code" element={<JoinPage />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/debts" element={<DebtsPage />} />
      <Route path="/activity" element={<ActivityPage />} />
      <Route path="/admin" element={<AdminPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/g/:gid" element={<GroupPage />} />
      <Route path="/g/:gid/expense/new" element={<ExpenseForm />} />
      <Route path="/g/:gid/expense/:eid" element={<ExpenseForm />} />
      <Route path="/g/:gid/pair/:mid" element={<PairPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
      </div>
    </>
  )
}

export default function App() {
  const theme = useKonstaTheme()
  useSystemDark()
  if (!isConfigured) {
    return (
      <div className="p-6">
        <h2 className="text-xl font-semibold">Chưa cấu hình Supabase</h2>
        <p className="opacity-60">Tạo file <code>.env</code> từ <code>.env.example</code> và điền VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY.</p>
      </div>
    )
  }
  return (
    <KonstaApp theme={theme} safeAreas dark>
      <ToastProvider>
        <DialogProvider>
          <AuthProvider>
            <HashRouter><Gate /></HashRouter>
          </AuthProvider>
        </DialogProvider>
      </ToastProvider>
    </KonstaApp>
  )
}
