import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { errMsg, rpc } from '../supabase'
import { Avatar, Header, Spinner, useAction } from '../components/ui'

interface Preview {
  id: string
  name: string
  description: string
  already_member: boolean
  member_count: number
  virtual_members: { id: string; display_name: string }[]
}

export default function JoinPage() {
  const { code = '' } = useParams()
  const nav = useNavigate()
  const [pv, setPv] = useState<Preview | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [claim, setClaim] = useState<string | null>(null)
  const { busy, run } = useAction()

  useEffect(() => {
    rpc<Preview>('preview_group', { p_code: code })
      .then((p) => (p.already_member ? nav('/g/' + p.id, { replace: true }) : setPv(p)))
      .catch((e) => setErr(errMsg(e)))
  }, [code, nav])

  const join = () => run(async () => {
    const gid = await rpc<string>('join_group', { p_code: code, p_claim_member: claim })
    nav('/g/' + gid, { replace: true })
  }, 'Đã tham gia nhóm')

  return (
    <div className="page">
      <Header title="Tham gia nhóm" back="/" />
      {err && <div className="card"><p className="neg">{err}</p><button className="btn secondary" onClick={() => nav('/')}>Về trang chủ</button></div>}
      {!pv && !err && <Spinner />}
      {pv && (
        <div className="gap">
          <div className="card center" style={{ flexDirection: 'column', gap: 8 }}>
            <Avatar name={pv.name} size={64} />
            <h2 style={{ margin: 0 }}>{pv.name}</h2>
            {pv.description && <p className="muted" style={{ margin: 0 }}>{pv.description}</p>}
            <span className="small muted">{pv.member_count} thành viên</span>
          </div>

          {pv.virtual_members.length > 0 && <>
            <div className="section-title">Bạn có phải là một trong số này?</div>
            <p className="small muted" style={{ margin: '-4px 4px 4px' }}>
              Chọn nếu ai đó đã thêm bạn dưới dạng thành viên ảo, để nhận lại các khoản chi/nợ cũ.
            </p>
            <div className="list">
              <label className="item">
                <input type="radio" className="check" checked={claim === null} onChange={() => setClaim(null)} />
                <div className="grow">Không, tôi là thành viên mới</div>
              </label>
              {pv.virtual_members.map((m) => (
                <label key={m.id} className="item">
                  <input type="radio" className="check" checked={claim === m.id} onChange={() => setClaim(m.id)} />
                  <Avatar name={m.display_name} size={32} virtual />
                  <div className="grow">{m.display_name}</div>
                </label>
              ))}
            </div>
          </>}

          <button className="btn" disabled={busy} onClick={join}>Tham gia nhóm</button>
        </div>
      )}
    </div>
  )
}
