import { describe, expect, it } from 'vitest'
import type { Debt } from '@/data/types'
import { fmt, moneyInput, parseMoney, remain, splitEqual, sumPairs } from './money'


describe('parseMoney', () => {
  it.each([
    ['120000', 120000],
    ['120.000', 120000],
    ['1.500.000', 1500000],
    ['1,500,000', 1500000],
    ['120k', 120000],
    ['120K', 120000],
    ['1,5k', 1500],
    ['2.25k', 2250],
    [' 50 000 ', 50000],
    ['', 0],
    ['abc', 0],
  ])('%s → %d', (s, n) => expect(parseMoney(s)).toBe(n))

  it('luôn trả số nguyên', () => expect(Number.isInteger(parseMoney('1.333k'))).toBe(true))
})

describe('fmt / moneyInput', () => {
  it('định dạng kiểu Việt Nam', () => {
    expect(fmt(1500000)).toBe('1.500.000đ')
    expect(fmt(0)).toBe('0đ')
  })
  it('làm tròn số lẻ', () => expect(fmt(999.6)).toBe('1.000đ'))
  it('moneyInput để trống khi 0', () => {
    expect(moneyInput(0)).toBe('')
    expect(moneyInput(25000)).toBe('25.000')
  })
})

describe('splitEqual', () => {
  it('chia hết', () => expect(splitEqual(300000, ['a', 'b', 'c'])).toEqual({ a: 100000, b: 100000, c: 100000 }))

  it('đồng lẻ dồn cho người đầu, tổng không đổi', () => {
    const r = splitEqual(100000, ['a', 'b', 'c'])
    expect(r).toEqual({ a: 33334, b: 33333, c: 33333 })
    expect(Object.values(r).reduce((s, x) => s + x, 0)).toBe(100000)
  })

  it('tổng luôn khớp với số tiền (nhiều trường hợp)', () => {
    for (const amount of [1, 7, 99999, 1234567]) for (let n = 1; n <= 9; n++) {
      const ids = Array.from({ length: n }, (_, i) => 'm' + i)
      const r = Object.values(splitEqual(amount, ids))
      expect(r.reduce((s, x) => s + x, 0)).toBe(amount)
      expect(Math.max(...r) - Math.min(...r)).toBeLessThanOrEqual(1)
    }
  })

  it('không có ai → rỗng', () => expect(splitEqual(1000, [])).toEqual({}))
})

const debt = (from: string, to: string, amount: number, paid = 0): Debt =>
  ({ id: from + to + amount, group_id: 'g', expense_id: 'e', from_member_id: from, to_member_id: to, amount, paid_amount: paid, created_at: '' }) as Debt

describe('remain', () => {
  it('còn lại = amount - paid', () => expect(remain(debt('a', 'b', 100, 30))).toBe(70))
  it('không âm khi trả dư', () => expect(remain(debt('a', 'b', 100, 150))).toBe(0))
})

describe('sumPairs', () => {
  it('cộng dồn theo cặp, sắp giảm dần, bỏ khoản đã trả hết', () => {
    const r = sumPairs([
      debt('a', 'b', 100, 0),
      debt('a', 'b', 50, 20),
      debt('c', 'b', 500),
      debt('b', 'a', 40), // chiều ngược là cặp khác
      debt('a', 'c', 10, 10), // đã trả hết
    ])
    expect(r).toEqual([
      { from: 'c', to: 'b', total: 500 },
      { from: 'a', to: 'b', total: 130 },
      { from: 'b', to: 'a', total: 40 },
    ])
  })
})
