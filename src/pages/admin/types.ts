/* ---------------- Kiểu dữ liệu trả về từ RPC ---------------- */
export interface Overview {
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
export interface Day { day: string; new_users: number; active: number; expenses: number; new_groups: number }
export interface Cohort { week_start: string; size: number; n1: number; d1: number; n7: number; d7: number; n30: number; d30: number }
export interface UserRow {
  id: string; display_name: string; avatar_url: string | null; email: string; created_at: string
  last_seen_at: string | null; src: string | null; installed: boolean | null; referred_by: string | null
  groups: number; days_active: number; is_admin: boolean; is_test: boolean
}
export interface FeedbackRow {
  id: string; kind: 'bug' | 'idea' | 'other'; message: string; page: string | null; user_agent: string | null
  status: 'new' | 'done'; created_at: string; display_name: string | null; avatar_url: string | null; email: string | null; is_test: boolean
}
export interface GroupRow { id: string; name: string; created_at: string; owner: string | null; members: number; virtual: number; expenses: number; amount: number; last_activity: string | null; is_test: boolean }

export const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0)
export const num = (n: number) => new Intl.NumberFormat('vi-VN').format(n)
