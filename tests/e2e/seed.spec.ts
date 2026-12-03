// Seed cho Playwright test agents (planner/generator/healer):
// tạo 1 tài khoản test, 1 nhóm có 1 thành viên ảo, đăng nhập sẵn rồi mở trang nhóm.
import { createUser, login, rpc, expect, test } from './helpers'

test('seed', async ({ page }) => {
  const u = await createUser('A')
  const gid = await rpc<string>(u, 'create_group', { p_name: 'Nhóm seed', p_description: 'Dữ liệu test' })
  await rpc(u, 'add_virtual_member', { p_group: gid, p_name: 'Nam' })
  await login(page, u)
  await page.goto(`./#/g/${gid}`)
})
