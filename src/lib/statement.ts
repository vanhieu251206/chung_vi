import type { Debt, Expense, Payment } from '@/data/types'

/** Một dòng sao kê giữa tôi và một người. delta > 0: làm họ nợ tôi thêm; < 0: làm tôi nợ họ thêm (hoặc họ nợ tôi bớt) */
export interface StatementLine {
  kind: 'debt' | 'payment'
  date: string
  title: string
  from: string
  to: string
  amount: number
  delta: number
}

/** Sao kê công nợ giữa `me` và `other` trong một nhóm: từng khoản chi tạo nợ + các lần trả đã xác nhận.
 *  net > 0: other còn nợ me; net < 0: me còn nợ other. Khớp `netOf(pairLedgers(...))`. */
export function pairStatement(
  me: string,
  other: string,
  debts: (Pick<Debt, 'expense_id' | 'from_member_id' | 'to_member_id' | 'amount' | 'created_at'> & { kind?: Debt['kind'] })[],
  payments: Pick<Payment, 'from_member_id' | 'to_member_id' | 'amount' | 'status' | 'created_at' | 'resolved_at'>[],
  expenses: Pick<Expense, 'id' | 'title' | 'expense_date'>[],
) {
  const exp = new Map(expenses.map((e) => [e.id, e]))
  const between = (a: string, b: string) => (a === me && b === other) || (a === other && b === me)
  const lines: StatementLine[] = []
  for (const d of debts) {
    // dòng trả dư không phải khoản chi: phần dư đã thể hiện qua các lần trả
    if (d.kind === 'overpay' || !d.amount || !between(d.from_member_id, d.to_member_id)) continue
    const e = d.expense_id ? exp.get(d.expense_id) : undefined
    lines.push({
      kind: 'debt', date: e?.expense_date || d.created_at.slice(0, 10), title: e?.title || 'Khoản chi',
      from: d.from_member_id, to: d.to_member_id, amount: d.amount,
      delta: d.from_member_id === other ? d.amount : -d.amount,
    })
  }
  for (const p of payments) {
    if (p.status !== 'confirmed' || !p.amount || !between(p.from_member_id, p.to_member_id)) continue
    lines.push({
      kind: 'payment', date: (p.resolved_at || p.created_at).slice(0, 10), title: 'Đã trả',
      from: p.from_member_id, to: p.to_member_id, amount: p.amount,
      delta: p.from_member_id === other ? -p.amount : p.amount,
    })
  }
  lines.sort((a, b) => a.date.localeCompare(b.date) || (a.kind === b.kind ? 0 : a.kind === 'debt' ? -1 : 1))
  const sum = (k: StatementLine['kind'], from: string) =>
    lines.filter((l) => l.kind === k && l.from === from).reduce((s, l) => s + l.amount, 0)
  return {
    lines,
    /** họ nợ tôi (tổng gốc) */ theyOwe: sum('debt', other),
    /** tôi nợ họ (tổng gốc) */ iOwe: sum('debt', me),
    /** họ đã trả tôi */ theyPaid: sum('payment', other),
    /** tôi đã trả họ */ iPaid: sum('payment', me),
    net: lines.reduce((s, l) => s + l.delta, 0),
  }
}
