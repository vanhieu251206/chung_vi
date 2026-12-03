import { createUser, login, rpc, track, expect, test } from './helpers'

test('2 người: B tham gia bằng mã mời, A thêm chi 100k chia đều → B nợ A 50k', async ({ browser }) => {
  const A = await createUser('An')
  const B = await createUser('Binh')

  // Chuẩn bị qua API: A tạo nhóm
  const gid = await rpc<string>(A, 'create_group', { p_name: 'Đi Đà Lạt', p_description: '' })
  track(A, gid)
  const { data: g, error } = await A.client.from('groups').select('invite_code').eq('id', gid).single()
  if (error) throw error

  // Mỗi người một trình duyệt riêng
  const pa = await (await browser.newContext()).newPage()
  const pb = await (await browser.newContext()).newPage()
  await Promise.all([login(pa, A), login(pb, B)])

  // B mở link mời → tham gia
  await pb.goto(`./#/join/${g.invite_code}`)
  await expect(pb.getByRole('heading', { name: 'Đi Đà Lạt' })).toBeVisible()
  await pb.getByRole('button', { name: 'Tham gia nhóm' }).click()
  await expect(pb).toHaveURL(new RegExp(`#/g/${gid}$`))

  // A thêm khoản chi qua giao diện
  await pa.goto(`./#/g/${gid}`)
  await pa.getByRole('button', { name: 'Thêm chi', exact: true }).filter({ visible: true }).first().click()
  await pa.getByLabel('Số tiền', { exact: true }).fill('100k')
  await pa.getByLabel('Nội dung', { exact: true }).fill('Ăn lẩu')
  // chia đều: An 50.000đ, Binh 50.000đ (exact để không khớp dòng "mẹo: gõ 150k = 150.000đ")
  await expect(pa.getByText('50.000đ', { exact: true }).filter({ visible: true })).toHaveCount(2)
  await pa.getByRole('button', { name: 'Lưu khoản chi' }).click()
  await expect(pa).toHaveURL(new RegExp(`#/g/${gid}$`))

  // Đối chiếu dữ liệu thật: B nợ A 50.000đ
  const { data: debts, error: e2 } = await B.client.from('debts').select('amount, paid_amount').eq('group_id', gid)
  if (e2) throw e2
  expect(debts.reduce((s, d) => s + d.amount - d.paid_amount, 0)).toBe(50000)

  await pb.goto('./#/debts')
  await expect(pb.getByText('Bạn cần trả').filter({ visible: true }).first()).toBeVisible()
  await expect(pb.getByText('An').filter({ visible: true }).first()).toBeVisible()
})
