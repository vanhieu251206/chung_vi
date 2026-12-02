import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Block, BlockFooter, Button, List, ListItem, Navbar, Page, Radio } from 'konsta/react'
import { errMsg, rpc } from '../supabase'
import { Avatar, Back, Loading, SectionTitle, useAction, Wrap } from '../components/ui'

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
    <Page>
      <Navbar title="Tham gia nhóm" left={<Back to="/" />} />
      <Wrap className="max-w-2xl">
      {err && (
        <Block strong inset className="text-center">
          <p className="text-red-500">{err}</p>
          <Button rounded tonal className="mt-3" onClick={() => nav('/')}>Về trang chủ</Button>
        </Block>
      )}
      {!pv && !err && <Loading />}
      {pv && (
        <div className="fade-up">
          <div className="flex flex-col items-center gap-2 px-6 pt-8 pb-4 text-center">
            <Avatar name={pv.name} size={80} />
            <h2 className="mt-2 text-2xl font-bold">{pv.name}</h2>
            {pv.description && <p className="opacity-60">{pv.description}</p>}
            <span className="text-[14px] opacity-50">{pv.member_count} thành viên · mã {code}</span>
          </div>

          {pv.virtual_members.length > 0 && <>
            <SectionTitle>Bạn có phải là một trong số này?</SectionTitle>
            <List strongIos insetIos dividersIos className="!mb-2">
              <ListItem label title="Không, tôi là thành viên mới"
                media={<Radio component="div" checked={claim === null} onChange={() => setClaim(null)} />} />
              {pv.virtual_members.map((m) => (
                <ListItem key={m.id} label title={m.display_name}
                  media={<div className="flex items-center gap-3">
                    <Radio component="div" checked={claim === m.id} onChange={() => setClaim(m.id)} />
                    <Avatar name={m.display_name} size={32} virtual />
                  </div>} />
              ))}
            </List>
            <BlockFooter>Chọn nếu ai đó đã thêm bạn dưới dạng thành viên ảo, để nhận lại các khoản chi / nợ cũ.</BlockFooter>
          </>}

          <Block><Button large rounded disabled={busy} onClick={join}>Tham gia nhóm</Button></Block>
        </div>
      )}
      </Wrap>
    </Page>
  )
}
