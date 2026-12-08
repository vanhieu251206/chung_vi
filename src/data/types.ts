export interface Profile {
  id: string
  display_name: string
  avatar_url: string | null
  bank_bin: string | null
  bank_account_number: string | null
  bank_account_name: string | null
}
export interface Group {
  id: string
  name: string
  description: string
  invite_code: string
  owner_id: string
  created_at: string
}
export interface Member {
  id: string
  group_id: string
  user_id: string | null
  display_name: string
  role: 'owner' | 'member'
  active: boolean
}
export interface Expense {
  id: string
  group_id: string
  title: string
  amount: number
  payer_member_id: string
  split_type: 'equal' | 'manual'
  note: string
  expense_date: string
  created_by: string | null
  created_at: string
}
export interface Share {
  expense_id: string
  member_id: string
  share: number
}
export interface Debt {
  id: string
  group_id: string
  /** null khi kind = 'overpay' */
  expense_id: string | null
  /** 'overpay': phần trả dư → nợ ngược, server tự tạo/xoá (patch 008) */
  kind: 'expense' | 'overpay'
  from_member_id: string
  to_member_id: string
  amount: number
  paid_amount: number
  created_at: string
}
export interface Payment {
  id: string
  group_id: string
  from_member_id: string
  to_member_id: string
  amount: number
  mode: 'full' | 'selected' | 'custom'
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled'
  payer_note: string
  receiver_note: string
  created_at: string
  resolved_at: string | null
}
export interface Activity {
  id: string
  group_id: string
  actor_id: string | null
  type: string
  title: string
  amount: number | null
  created_at: string
}
