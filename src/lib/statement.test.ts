import { describe, expect, it } from 'vitest'
import { netOf, pairLedgers } from './money'
import { pairStatement } from './statement'

const debt = (expense_id: string, from: string, to: string, amount: number) =>
  ({ expense_id, from_member_id: from, to_member_id: to, amount, created_at: '2026-12-01T00:00:00Z' })
const pay = (from: string, to: string, amount: number, status: 'confirmed' | 'pending' = 'confirmed') =>
  ({ from_member_id: from, to_member_id: to, amount, status, created_at: '2026-12-05T10:00:00Z', resolved_at: null })
const expenses = [
  { id: 'e1', title: 'Ăn tối', expense_date: '2026-12-02' },
  { id: 'e2', title: 'Taxi', expense_date: '2026-12-03' },
  { id: 'e3', title: 'Cafe', expense_date: '2026-12-01' },
]

describe('pairStatement', () => {
  const debts = [debt('e1', 'B', 'A', 120000), debt('e2', 'A', 'B', 50000), debt('e3', 'C', 'A', 99000), debt('e3', 'B', 'C', 1000)]
  const payments = [pay('B', 'A', 20000), pay('B', 'A', 5000, 'pending'), pay('C', 'A', 10000)]

  it('chỉ lấy khoản giữa hai người, sắp theo ngày, bỏ trả chưa xác nhận', () => {
    const s = pairStatement('A', 'B', debts, payments, expenses)
    expect(s.lines.map((l) => [l.title, l.delta])).toEqual([['Ăn tối', 120000], ['Taxi', -50000], ['Đã trả', -20000]])
    expect(s).toMatchObject({ theyOwe: 120000, iOwe: 50000, theyPaid: 20000, iPaid: 0, net: 50000 })
  })

  it('đổi góc nhìn thì net đổi dấu', () => {
    expect(pairStatement('B', 'A', debts, payments, expenses).net).toBe(-50000)
  })

  it('khớp netOf của pairLedgers', () => {
    const l = pairLedgers(debts, payments).find((x) => x.a === 'A' && x.b === 'B')!
    expect(pairStatement('A', 'B', debts, payments, expenses).net).toBe(-netOf(l))
  })

  it('không có gì → rỗng, net 0', () => {
    const s = pairStatement('A', 'Z', debts, payments, expenses)
    expect(s.lines).toEqual([])
    expect(s.net).toBe(0)
  })
})
