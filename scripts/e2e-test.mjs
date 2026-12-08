// Test end-to-end các RPC + RLS trên Supabase thật bằng 2 tài khoản giả.
// Yêu cầu: tắt "Confirm email". Chạy: node --env-file=.env scripts/e2e-test.mjs
import { createClient } from '@supabase/supabase-js'

const URL = process.env.VITE_SUPABASE_URL
const KEY = process.env.VITE_SUPABASE_ANON_KEY
const tag = Date.now().toString(36)
let pass = 0, fail = 0

const ok = (cond, msg) => { cond ? pass++ : fail++; console.log(`${cond ? '✓' : '✗'} ${msg}`) }
const client = () => createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } })

async function user(name) {
  const c = client()
  const { data, error } = await c.auth.signUp({
    email: `chungvi.test.${name.toLowerCase()}.${tag}@gmail.com`, password: 'Test-123456',
    options: { data: { display_name: name } },
  })
  if (error) throw new Error(`signUp ${name}: ${error.message}`)
  if (!data.session) throw new Error('Không có session → "Confirm email" vẫn đang bật')
  return c
}
async function call(c, fn, args) {
  const { data, error } = await c.rpc(fn, args)
  if (error) throw new Error(`${fn}: ${error.message}`)
  return data
}
async function expectErr(c, fn, args, msg) {
  const { error } = await c.rpc(fn, args)
  ok(!!error, `${msg}${error ? ` → "${error.message}"` : ' (KHÔNG báo lỗi!)'}`)
}
async function rows(c, table, q = (x) => x) {
  const { data, error } = await q(c.from(table).select('*'))
  if (error) throw new Error(`${table}: ${error.message}`)
  return data
}
const owed = (debts, from, to) =>
  debts.filter((d) => d.from_member_id === from && d.to_member_id === to).reduce((s, d) => s + (d.amount - d.paid_amount), 0)

const A = await user('An')
const B = await user('Binh')
console.log('— Đăng ký 2 tài khoản OK')

// Nhóm
const gid = await call(A, 'create_group', { p_name: 'Nhóm test ' + tag, p_description: '' })
const [g] = await rows(A, 'groups', (x) => x.eq('id', gid))
ok(g?.invite_code?.length === 8, 'A tạo nhóm, có mã mời ' + g?.invite_code)
const vC = await call(A, 'add_virtual_member', { p_group: gid, p_name: 'Cuong' })
const pv = await call(B, 'preview_group', { p_code: g.invite_code.toLowerCase() })
ok(pv.name === g.name && !pv.already_member && pv.virtual_members.length === 1, 'B xem trước nhóm (mã chữ thường vẫn được), thấy 1 thành viên ảo')
ok((await rows(B, 'expenses', (x) => x.eq('group_id', gid))).length === 0, 'B chưa vào nhóm → không đọc được dữ liệu (RLS)')
await call(B, 'join_group', { p_code: g.invite_code, p_claim_member: null })
const members = await rows(B, 'members', (x) => x.eq('group_id', gid))
const mA = members.find((m) => m.role === 'owner').id
const mB = members.find((m) => m.display_name === 'Binh').id
ok(members.length === 3, 'B tham gia → nhóm có 3 thành viên')

// Nhóm riêng của B: A không được thấy
const gB = await call(B, 'create_group', { p_name: 'Riêng B ' + tag })
ok((await rows(A, 'groups', (x) => x.eq('id', gB))).length === 0, 'A không thấy nhóm riêng của B (RLS)')
await expectErr(A, 'add_virtual_member', { p_group: gB, p_name: 'x' }, 'A không thêm được người vào nhóm của B')

// Khoản chi
const e1 = await call(A, 'save_expense', {
  p_id: null, p_group: gid, p_title: 'Ăn lẩu', p_amount: 300000, p_payer: mA, p_split_type: 'equal', p_note: '', p_date: null,
  p_shares: [{ member_id: mA, share: 100000 }, { member_id: mB, share: 100000 }, { member_id: vC, share: 100000 }],
})
const e2 = await call(B, 'save_expense', {
  p_id: null, p_group: gid, p_title: 'Cafe', p_amount: 90000, p_payer: mB, p_split_type: 'manual', p_note: '', p_date: '2026-12-01',
  p_shares: [{ member_id: mA, share: 50000 }, { member_id: mB, share: 40000 }],
})
await expectErr(A, 'save_expense', {
  p_id: null, p_group: gid, p_title: 'Sai', p_amount: 100, p_payer: mA, p_split_type: 'manual', p_note: '', p_date: null,
  p_shares: [{ member_id: mA, share: 30 }, { member_id: mB, share: 30 }],
}, 'Chặn khoản chi có tổng phần chia lệch')
let debts = await rows(A, 'debts', (x) => x.eq('group_id', gid))
ok(owed(debts, mB, mA) === 50000 && owed(debts, vC, mA) === 100000 && owed(debts, mA, mB) === 0,
  'Tự bù trừ 2 chiều: B→A 100k − A→B 50k = B nợ A 50k; C→A 100k')

// Thanh toán một phần: B báo trả A 30k → A xác nhận
const p1 = await call(B, 'create_payment', { p_group: gid, p_from: mB, p_to: mA, p_mode: 'custom', p_amount: 30000, p_debt_ids: null, p_note: 'ck' })
ok(p1.status === 'pending', 'B trả A 30k → chờ xác nhận')
await expectErr(B, 'create_payment', { p_group: gid, p_from: mB, p_to: mA, p_mode: 'full', p_amount: 0, p_debt_ids: null, p_note: '' },
  'Chặn tạo 2 yêu cầu chờ cùng lúc')
await expectErr(B, 'respond_payment', { p_payment: p1.id, p_accept: true, p_note: '' }, 'B không tự xác nhận được khoản mình trả')
await call(A, 'respond_payment', { p_payment: p1.id, p_accept: true, p_note: '' })
debts = await rows(A, 'debts', (x) => x.eq('group_id', gid))
ok(owed(debts, mB, mA) === 20000, 'A xác nhận → B còn nợ A 20k')

// Sửa khoản chi đã có thanh toán → số dư tự tính lại
await call(A, 'save_expense', {
  p_id: e1, p_group: gid, p_title: 'Ăn lẩu', p_amount: 330000, p_payer: mA, p_split_type: 'equal', p_note: '', p_date: null,
  p_shares: [{ member_id: mA, share: 110000 }, { member_id: mB, share: 110000 }, { member_id: vC, share: 110000 }],
})
debts = await rows(A, 'debts', (x) => x.eq('group_id', gid))
ok(owed(debts, mB, mA) === 30000, 'Sửa Ăn lẩu sau khi đã trả → B còn nợ A 30k (110 − 50 − 30)')

// A ghi nhận C (ảo) đã trả hết → xác nhận luôn
const p2 = await call(A, 'create_payment', { p_group: gid, p_from: vC, p_to: mA, p_mode: 'full', p_amount: 0, p_debt_ids: null, p_note: '' })
debts = await rows(A, 'debts', (x) => x.eq('group_id', gid))
ok(p2.status === 'confirmed' && owed(debts, vC, mA) === 0, 'A ghi nhận C (ảo) trả hết → xác nhận ngay, C hết nợ')
await expectErr(B, 'create_payment', { p_group: gid, p_from: vC, p_to: mA, p_mode: 'full', p_amount: 0, p_debt_ids: null, p_note: '' },
  'B không được ghi nhận thanh toán giữa người khác')

// B trả A theo khoản đã chọn → A từ chối
const dBA = debts.find((d) => d.from_member_id === mB && d.to_member_id === mA)
const p3 = await call(B, 'create_payment', { p_group: gid, p_from: mB, p_to: mA, p_mode: 'selected', p_amount: 0, p_debt_ids: [dBA.id], p_note: '' })
ok(p3.status === 'pending' && p3.amount === 30000, 'B trả A khoản Ăn lẩu (còn 30k) → chờ xác nhận')
await call(A, 'respond_payment', { p_payment: p3.id, p_accept: false, p_note: '' })
debts = await rows(A, 'debts', (x) => x.eq('group_id', gid))
ok(owed(debts, mB, mA) === 30000, 'A từ chối → B vẫn nợ A 30k')

// Sửa khoản Cafe
await call(B, 'save_expense', {
  p_id: e2, p_group: gid, p_title: 'Cafe sửa', p_amount: 80000, p_payer: mB, p_split_type: 'equal', p_note: '', p_date: '2026-12-01',
  p_shares: [{ member_id: mA, share: 40000 }, { member_id: mB, share: 40000 }],
})
debts = await rows(A, 'debts', (x) => x.eq('group_id', gid))
ok(owed(debts, mB, mA) === 40000 && owed(debts, mA, mB) === 0, 'Sửa Cafe → B nợ A 40k (110 − 40 − 30)')

// Rời nhóm khi còn nợ
await expectErr(B, 'leave_group', { p_group: gid }, 'B còn nợ → không rời nhóm được')
await expectErr(B, 'delete_group', { p_group: gid }, 'B không phải chủ nhóm → không xóa nhóm được')

// B trả nốt, A xác nhận → B rời nhóm
const p4 = await call(B, 'create_payment', { p_group: gid, p_from: mB, p_to: mA, p_mode: 'full', p_amount: 0, p_debt_ids: null, p_note: '' })
ok(p4.amount === 40000, 'Trả hết = đúng số dư ròng 40k')
await call(A, 'respond_payment', { p_payment: p4.id, p_accept: true, p_note: '' })
debts = await rows(A, 'debts', (x) => x.eq('group_id', gid))
ok(debts.every((d) => d.paid_amount === d.amount), 'Toàn nhóm hết nợ')

// Trả dư: sửa giảm khoản chi sau khi B và C đã trả hết → tự thành nợ ngược (patch 008)
await call(A, 'save_expense', {
  p_id: e1, p_group: gid, p_title: 'Ăn lẩu', p_amount: 300000, p_payer: mA, p_split_type: 'equal', p_note: '', p_date: null,
  p_shares: [{ member_id: mA, share: 100000 }, { member_id: mB, share: 100000 }, { member_id: vC, share: 100000 }],
})
debts = await rows(A, 'debts', (x) => x.eq('group_id', gid))
const over = debts.filter((d) => d.kind === 'overpay')
ok(owed(debts, mA, mB) === 10000 && owed(debts, mA, vC) === 10000 && owed(debts, mB, mA) === 0 && over.length === 2 && over.every((d) => !d.expense_id),
  'Sửa giảm Ăn lẩu sau khi đã trả hết → A nợ ngược B 10k và C 10k (dòng overpay)')
await expectErr(B, 'leave_group', { p_group: gid }, 'B còn được A trả lại → chưa rời nhóm được')
const p5 = await call(A, 'create_payment', { p_group: gid, p_from: mA, p_to: mB, p_mode: 'full', p_amount: 0, p_debt_ids: null, p_note: 'hoàn' })
ok(p5.status === 'pending' && p5.amount === 10000, 'A hoàn lại B 10k → chờ B xác nhận')
await call(B, 'respond_payment', { p_payment: p5.id, p_accept: true, p_note: '' })
const p6 = await call(A, 'create_payment', { p_group: gid, p_from: mA, p_to: vC, p_mode: 'full', p_amount: 0, p_debt_ids: null, p_note: '' })
ok(p6.status === 'confirmed' && p6.amount === 10000, 'A hoàn lại C (ảo) 10k → xác nhận ngay')
debts = await rows(A, 'debts', (x) => x.eq('group_id', gid))
ok(!debts.some((d) => d.kind === 'overpay') && debts.every((d) => d.paid_amount === d.amount), 'Hoàn xong → dòng trả dư tự mất, toàn nhóm hết nợ')
await call(B, 'leave_group', { p_group: gid })
ok((await rows(B, 'expenses', (x) => x.eq('group_id', gid))).length === 0, 'B rời nhóm → không còn đọc được dữ liệu nhóm')
const acts = await rows(A, 'activities', (x) => x.eq('group_id', gid))
ok(acts.length >= 10, `Lịch sử hoạt động ghi đủ (${acts.length} mục)`)

// Profile
const { error: pe } = await B.from('profiles').update({ bank_bin: '970436', bank_account_number: '0123456789' }).eq('id', (await B.auth.getUser()).data.user.id)
ok(!pe, 'B cập nhật thông tin ngân hàng')

// Dọn dẹp
await call(A, 'delete_group', { p_group: gid })
await call(B, 'delete_group', { p_group: gB })
ok((await rows(A, 'groups')).length === 0, 'Dọn dẹp: xóa 2 nhóm test')

console.log(`\nKết quả: ${pass} đạt, ${fail} lỗi`)
console.log(`Tài khoản test: chungvi.test.*.${tag}@gmail.com (xóa trong Authentication → Users)`)
process.exit(fail ? 1 : 0)
