// Chạy 1 lần trước bộ test: đăng nhập sẵn các tài khoản pool (cache session) + dọn nhóm còn sót từ lần chạy trước.
import { createUser } from './helpers'

export const POOL = ['A', 'B', 'C', 'An', 'Binh']

export default async function globalSetup() {
  const users = []
  for (const n of POOL) users.push(await createUser(n)) // tuần tự để không dồn request đăng nhập
  // 1) chủ nhóm xoá nhóm của mình  2) rời các nhóm còn lại
  for (const pass of ['owner', 'member'] as const) {
    for (const u of users) {
      const uid = u.session.user.id
      const { data } = await u.client.from('members').select('group_id, role').eq('user_id', uid).eq('active', true)
      for (const m of data ?? []) {
        if (pass === 'owner' && m.role === 'owner') await u.client.rpc('delete_group', { p_group: m.group_id })
        if (pass === 'member' && m.role !== 'owner') await u.client.rpc('leave_group', { p_group: m.group_id })
      }
    }
  }
}
