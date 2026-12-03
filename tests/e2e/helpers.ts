import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { test as base, expect, type Browser, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

/*
 * Supabase giới hạn ~30 lần đăng ký/đăng nhập mỗi 5 phút / IP → không tạo user mới cho mỗi test.
 * Dùng POOL tài khoản cố định (email 'chungvi.test.pool.*' → patch 005 tự loại khỏi số liệu);
 * session cache ở playwright/.auth/<tên>.json, dùng lại tới khi còn < 15 phút.
 * Mỗi test tạo nhóm riêng → dữ liệu không đụng nhau; nhóm tự xoá sau test (fixture `test` bên dưới).
 */
export const PASSWORD = 'Test-123456'
const SB_URL = process.env.VITE_SUPABASE_URL!
const SB_KEY = process.env.VITE_SUPABASE_ANON_KEY!
const AUTH_DIR = 'playwright/.auth'
export const STORAGE_KEY = `sb-${new URL(SB_URL).hostname.split('.')[0]}-auth-token`

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]/g, '')
const tag = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
export const uniq = (s: string) => `${s} ${Math.random().toString(36).slice(2, 6)}`
export const testEmail = (name: string) => `chungvi.test.${slug(name)}.${tag()}@gmail.com`
export const poolEmail = (name: string) => `chungvi.test.pool.${slug(name)}@gmail.com`

export interface TestUser { name: string; email: string; client: SupabaseClient; session: Session }

const newClient = () => createClient(SB_URL, SB_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
const cache = new Map<string, Promise<TestUser>>()

/** Lấy tài khoản test theo tên (tạo 1 lần duy nhất, sau đó dùng lại session cache) */
export function createUser(name: string): Promise<TestUser> {
  if (!cache.has(name)) cache.set(name, loadUser(name))
  return cache.get(name)!
}

async function loadUser(name: string): Promise<TestUser> {
  const email = poolEmail(name)
  const file = `${AUTH_DIR}/${slug(name)}.json`
  const client = newClient()
  if (existsSync(file)) {
    const s = JSON.parse(readFileSync(file, 'utf8')) as Session
    if ((s.expires_at ?? 0) * 1000 - Date.now() > 15 * 60_000) {
      const { data, error } = await client.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token })
      if (!error && data.session) return { name, email, client, session: data.session }
    }
  }
  const r = await client.auth.signInWithPassword({ email, password: PASSWORD })
  let session = r.data.session
  let err = r.error
  if (err?.message.includes('Invalid login credentials')) {
    const s = await client.auth.signUp({ email, password: PASSWORD, options: { data: { display_name: name } } })
    session = s.data.session
    err = s.error
    if (!err && !session) throw new Error('Không có session → "Confirm email" vẫn đang bật')
  }
  if (err || !session) throw new Error(`Đăng nhập ${name}: ${err?.message}`)
  mkdirSync(AUTH_DIR, { recursive: true })
  writeFileSync(file, JSON.stringify(session))
  return { name, email, client, session }
}

export async function rpc<T = unknown>(u: TestUser, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await u.client.rpc(fn, args)
  if (error) throw new Error(`${fn}: ${error.message}`)
  return data as T
}

/** Đăng nhập: gắn sẵn session vào localStorage (không tốn lượt đăng nhập) */
export async function login(page: Page, u: TestUser) {
  await page.addInitScript(([k, v]) => { if (!sessionStorage.getItem('pw-init')) { sessionStorage.setItem('pw-init', '1'); localStorage.setItem(k, v) } },
    [STORAGE_KEY, JSON.stringify(u.session)])
  await page.goto('./')
  await expect(page.getByText('Nhóm của bạn').filter({ visible: true }).first()).toBeVisible()
}

/** Đăng nhập thật qua form (chỉ dùng cho test màn đăng nhập) */
export async function loginForm(page: Page, email: string, password = PASSWORD) {
  await page.goto('./')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
}

/* ---------------- Dọn dữ liệu: nhóm tạo trong test tự xoá khi test xong ---------------- */
const created: { owner: TestUser; gid: string }[] = []
export const track = (owner: TestUser, gid: string) => { created.push({ owner, gid }) }

export const test = base.extend<{ cleanup: void }>({
  cleanup: [async ({}, use) => {
    created.length = 0
    await use()
    for (const { owner, gid } of created.splice(0)) await owner.client.rpc('delete_group', { p_group: gid })
  }, { auto: true }],
})
export { expect }

/* ---------------- Chuẩn bị dữ liệu qua API (nhanh, chỉ kiểm tra phần cần test bằng UI) ---------------- */
export interface Member { id: string; user_id: string | null; display_name: string; role: string; active: boolean }

/** owner tạo nhóm, các user còn lại tham gia bằng mã mời. Tên nhóm thêm hậu tố để không trùng giữa các test chạy song song. */
export async function setupGroup(owner: TestUser, others: TestUser[] = [], name = 'Nhóm test') {
  const gname = uniq(name)
  const gid = await rpc<string>(owner, 'create_group', { p_name: gname, p_description: '' })
  track(owner, gid)
  const { data, error } = await owner.client.from('groups').select('invite_code').eq('id', gid).single()
  if (error) throw error
  for (const u of others) await rpc(u, 'join_group', { p_code: data.invite_code, p_claim_member: null })
  return { gid, code: data.invite_code as string, name: gname }
}

export async function members(u: TestUser, gid: string): Promise<Member[]> {
  const { data, error } = await u.client.from('members').select('id, user_id, display_name, role, active').eq('group_id', gid)
  if (error) throw error
  return data
}
export const memberOf = (ms: Member[], name: string) => {
  const m = ms.find((x) => x.display_name === name)
  if (!m) throw new Error(`Không thấy thành viên ${name}`)
  return m
}

/** Thêm khoản chi chia đều qua API; payer = tên thành viên trả */
export async function addExpense(u: TestUser, gid: string, title: string, amount: number, payer: string, parts?: string[]) {
  const ms = (await members(u, gid)).filter((m) => m.active)
  const ps = parts ? parts.map((n) => memberOf(ms, n)) : ms
  const each = Math.floor(amount / ps.length)
  const shares = ps.map((m, i) => ({ member_id: m.id, share: each + (i < amount - each * ps.length ? 1 : 0) }))
  return rpc<string>(u, 'save_expense', {
    p_id: null, p_group: gid, p_title: title, p_amount: amount, p_payer: memberOf(ms, payer).id,
    p_split_type: 'equal', p_note: '', p_date: new Date().toISOString().slice(0, 10), p_shares: shares,
  })
}

/** Tổng nợ còn lại from → to (theo tên) trong nhóm, đọc từ DB */
export async function owed(u: TestUser, gid: string, from: string, to: string) {
  const ms = await members(u, gid)
  const { data, error } = await u.client.from('debts').select('amount, paid_amount, from_member_id, to_member_id').eq('group_id', gid)
  if (error) throw error
  const f = memberOf(ms, from).id, t = memberOf(ms, to).id
  return data.filter((d) => d.from_member_id === f && d.to_member_id === t).reduce((s, d) => s + d.amount - d.paid_amount, 0)
}

/** Locator chỉ lấy phần tử đang hiện (trang cũ / sheet đóng vẫn nằm trong DOM) */
export const visible = (page: Page, text: string | RegExp, exact = false) =>
  page.getByText(text, { exact }).filter({ visible: true }).first()
export const button = (page: Page, name: string | RegExp, exact = true) =>
  page.getByRole('button', { name, exact }).filter({ visible: true }).first()

/** Mở trang trong một context mới đã đăng nhập (context tự kế thừa thiết bị của project) */
export async function pageFor(browser: Browser, u: TestUser) {
  const page = await (await browser.newContext()).newPage()
  await login(page, u)
  return page
}

/** Số phần tử chứa đúng text đang nằm TRONG màn hình (sheet đóng của Konsta vẫn giữ nội dung ở ngoài màn hình) */
export const onScreen = (page: Page, text: string) =>
  page.getByText(text, { exact: true }).evaluateAll((els) => els.filter((e) => {
    const r = e.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
      && getComputedStyle(e).visibility !== 'hidden'
  }).length)
