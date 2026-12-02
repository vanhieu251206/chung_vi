import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { useMyGroups } from '../data'
import { rpc } from '../supabase'
import { Avatar, Empty, Sheet, Spinner, useAction } from '../components/ui'
import { fmt } from '../utils'

export default function Home() {
  const { profile } = useAuth()
  const { list, error, reload } = useMyGroups()
  const [sheet, setSheet] = useState<'create' | 'join' | null>(null)
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [code, setCode] = useState('')
  const { busy, run } = useAction()
  const nav = useNavigate()

  const totalOwe = list?.reduce((s, g) => s + g.iOwe, 0) ?? 0
  const totalOwed = list?.reduce((s, g) => s + g.owedToMe, 0) ?? 0
  const net = totalOwed - totalOwe

  const create = () => run(async () => {
    if (!name.trim()) throw new Error('Nhập tên nhóm')
    const gid = await rpc<string>('create_group', { p_name: name, p_description: desc })
    setSheet(null); setName(''); setDesc('')
    nav('/g/' + gid)
  }, 'Đã tạo nhóm')

  const join = () => {
    const c = code.trim().toUpperCase()
    if (c) { setSheet(null); nav('/join/' + c) }
  }

  return (
    <div className="page">
      <header className="topbar">
        <span className="icon-spacer" />
        <h1>Chung Ví</h1>
        <Link to="/profile" aria-label="Tài khoản" style={{ width: 40, display: 'flex', justifyContent: 'center' }}>
          <Avatar name={profile?.display_name || '?'} url={profile?.avatar_url} size={34} />
        </Link>
      </header>

      <div className="hero">
        <div className="label">Xin chào {profile?.display_name || ''} 👋</div>
        <div className="big">{net === 0 ? 'Không nợ ai' : (net > 0 ? '+' : '−') + fmt(Math.abs(net))}</div>
        <div className="split">
          <div><span className="small">Bạn nợ</span><b>{fmt(totalOwe)}</b></div>
          <div><span className="small">Người khác nợ bạn</span><b>{fmt(totalOwed)}</b></div>
        </div>
      </div>

      <div className="btn-row mt">
        <button className="btn" onClick={() => setSheet('create')}>＋ Tạo nhóm</button>
        <button className="btn secondary" onClick={() => setSheet('join')}>Nhập mã mời</button>
      </div>

      <div className="section-title">Nhóm của bạn</div>
      {error && <div className="card neg">{error} <button className="btn sm ghost" onClick={reload}>Thử lại</button></div>}
      {!list && !error && <Spinner />}
      {list && list.length === 0 && <Empty icon="👥" text="Chưa có nhóm nào. Tạo nhóm mới hoặc nhập mã mời từ bạn bè." />}
      {list && list.length > 0 && (
        <div className="list">
          {list.map((g) => {
            const n = g.owedToMe - g.iOwe
            return (
              <Link key={g.group.id} to={'/g/' + g.group.id} className="item">
                <Avatar name={g.group.name} size={44} />
                <div className="grow">
                  <div className="title ellipsis">{g.group.name}</div>
                  <div className="small muted">{g.memberCount} thành viên
                    {g.pendingForMe > 0 && <> · <span className="badge amber">{g.pendingForMe} chờ xác nhận</span></>}
                  </div>
                </div>
                <div className="right small">
                  {n === 0 ? <span className="muted">Đã cân</span>
                    : <><div className="muted">{n > 0 ? 'được nhận' : 'bạn nợ'}</div>
                      <b className={n > 0 ? 'pos' : 'neg'}>{fmt(Math.abs(n))}</b></>}
                </div>
              </Link>
            )
          })}
        </div>
      )}

      <Sheet open={sheet === 'create'} onClose={() => setSheet(null)} title="Tạo nhóm mới">
        <div className="gap">
          <label className="field"><span>Tên nhóm</span>
            <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Phòng trọ 302, Đi Đà Lạt…" /></label>
          <label className="field"><span>Mô tả (tuỳ chọn)</span>
            <input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
          <button className="btn" disabled={busy} onClick={create}>Tạo nhóm</button>
        </div>
      </Sheet>

      <Sheet open={sheet === 'join'} onClose={() => setSheet(null)} title="Tham gia nhóm">
        <form className="gap" onSubmit={(e) => { e.preventDefault(); join() }}>
          <input className="input code" autoFocus maxLength={12} value={code} placeholder="MÃ MỜI"
            onChange={(e) => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" />
          <button className="btn" disabled={!code.trim()}>Tiếp tục</button>
        </form>
      </Sheet>
    </div>
  )
}
