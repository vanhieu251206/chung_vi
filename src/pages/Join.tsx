import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Block, Button, Page, Radio } from 'konsta/react'
import { errMsg, rpc } from '@/lib/supabase'
import { Avatar, Loading, useAction, Wrap } from '@/components/ui/base'
import { MintTop, Row, Sub, WhiteCard, WhiteSheet } from '@/components/ui/rows'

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
    <Page className="max-md:!bg-white max-md:dark:!bg-neutral-950">
      <Wrap className="max-w-2xl">
      <MintTop title="Tham gia nhóm" onBack={() => nav('/')}>
        <WhiteCard className="flex min-h-[200px] flex-col items-center justify-center gap-2 px-6 py-7 text-center">
          {err && <>
            <p className="text-red-500">{err}</p>
            <Button rounded tonal inline className="mt-2 px-6" onClick={() => nav('/')}>Về trang chủ</Button>
          </>}
          {!pv && !err && <Loading />}
          {pv && <>
            <Avatar name={pv.name} size={76} />
            <h2 className="mt-2 text-[24px] leading-tight font-bold">{pv.name}</h2>
            {pv.description && <p className="opacity-60">{pv.description}</p>}
            <span className="text-[14px] opacity-50">{pv.member_count} thành viên · mã <b className="font-mono tracking-wider">{code}</b></span>
          </>}
        </WhiteCard>
      </MintTop>

      {pv && (
        <WhiteSheet className="px-2 pt-3 pb-2">
          {pv.virtual_members.length > 0 && <>
            <Sub>Bạn có phải là một trong số này?</Sub>
            <p className="px-3 pb-1 text-[13px] opacity-50">Chọn nếu ai đó đã thêm bạn dưới dạng thành viên ảo, để nhận lại các khoản chi / nợ cũ.</p>
            <Row onClick={() => setClaim(null)} chevron={false}
              media={<Radio component="div" checked={claim === null} onChange={() => setClaim(null)} />}
              title="Không, tôi là thành viên mới" />
            {pv.virtual_members.map((m) => (
              <Row key={m.id} onClick={() => setClaim(m.id)} chevron={false}
                media={<span className="flex items-center gap-3">
                  <Radio component="div" checked={claim === m.id} onChange={() => setClaim(m.id)} />
                  <Avatar name={m.display_name} size={36} virtual />
                </span>}
                title={m.display_name} />
            ))}
          </>}
          <Block><Button large rounded disabled={busy} onClick={join}>Tham gia nhóm</Button></Block>
        </WhiteSheet>
      )}
      </Wrap>
    </Page>
  )
}
