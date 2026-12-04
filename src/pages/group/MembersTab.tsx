import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Block, Button, List } from 'konsta/react'
import { Copy, DoorOpen, Pencil, Share2, Trash2, UserPlus } from 'lucide-react'
import { type GroupData } from '@/data/group'
import { trackEvent } from '@/lib/analytics'
import { rpc } from '@/lib/supabase'
import { ListInput, Avatar, Sheet, useAction, useDialog, useToast } from '@/components/ui/base'
import { Row, Sub } from '@/components/ui/rows'
import type { Member } from '@/data/types'
import { type View } from './shared'

/* ------------------------------ Thành viên ------------------------------ */
export function MembersTab({ data, v, reload, share }: { data: GroupData; v: View; reload: () => void; share: () => void }) {
  const nav = useNavigate()
  const toast = useToast()
  const dialog = useDialog()
  const { busy, run } = useAction()
  const [addOpen, setAddOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [vname, setVname] = useState('')
  const [gname, setGname] = useState(data.group.name)
  const [gdesc, setGdesc] = useState(data.group.description)
  const active = data.members.filter((m) => m.active)

  const copyCode = async () => { await navigator.clipboard.writeText(data.group.invite_code); trackEvent('invite_copy', data.group.id); toast('Đã copy mã') }

  const addVirtual = () => run(async () => {
    await rpc('add_virtual_member', { p_group: data.group.id, p_name: vname })
    setVname(''); setAddOpen(false); reload()
  }, 'Đã thêm')
  const remove = async (m: Member) => {
    if (!(await dialog.confirm({ title: `Xóa ${m.display_name}?`, text: 'Thành viên sẽ bị xóa khỏi nhóm.', ok: 'Xóa', danger: true }))) return
    run(async () => { await rpc('remove_member', { p_member: m.id }); reload() }, 'Đã xóa thành viên')
  }
  const leave = async () => {
    if (!(await dialog.confirm({ title: 'Rời khỏi nhóm?', text: data.group.name, ok: 'Rời nhóm', danger: true }))) return
    run(async () => { await rpc('leave_group', { p_group: data.group.id }); nav('/', { replace: true }) }, 'Đã rời nhóm')
  }
  const delGroup = async () => {
    const t = await dialog.prompt({
      title: 'Xóa vĩnh viễn nhóm?',
      text: `Toàn bộ dữ liệu của "${data.group.name}" sẽ mất. Gõ XOA để xác nhận.`,
      ok: 'Xóa nhóm', danger: true, input: { placeholder: 'XOA' },
    })
    if (t?.trim().toUpperCase() !== 'XOA') return
    run(async () => { await rpc('delete_group', { p_group: data.group.id }); nav('/', { replace: true }) }, 'Đã xóa nhóm')
  }
  const saveGroup = () => run(async () => {
    await rpc('update_group', { p_group: data.group.id, p_name: gname, p_description: gdesc })
    setEditOpen(false); reload()
  }, 'Đã lưu')

  return (
    <>
      <div className="mx-1 mt-1 rounded-3xl bg-primary/[.07] p-4 text-center">
        <div className="text-[13px] opacity-55">Mã mời nhóm</div>
        <button onClick={copyCode}
          className="my-2 w-full rounded-2xl bg-white py-3 font-mono text-[30px] font-bold tracking-[0.25em] text-primary active:opacity-70 dark:bg-neutral-900">
          {data.group.invite_code}
        </button>
        <div className="grid grid-cols-2 gap-2">
          <Button rounded tonal onClick={copyCode}><Copy className="mr-1.5 h-4 w-4" />Copy mã</Button>
          <Button rounded onClick={share}><Share2 className="mr-1.5 h-4 w-4" />Gửi link</Button>
        </div>
      </div>

      <Sub right={<button onClick={() => setAddOpen(true)} className="flex items-center gap-1 text-[14px] font-medium text-primary">
        <UserPlus className="h-4 w-4" />Thành viên ảo</button>}>
        {active.length} thành viên
      </Sub>
      {active.map((m) => (
        <Row key={m.id}
          media={<Avatar name={m.display_name} url={v.avatarOf(m)} size={40} virtual={!m.user_id} />}
          title={<>{m.display_name}{m.id === v.me?.id && <span className="font-normal opacity-50"> (bạn)</span>}</>}
          sub={m.role === 'owner' ? 'Chủ nhóm' : m.user_id ? 'Thành viên' : 'Thành viên ảo'}
          right={v.isOwner && m.role !== 'owner' &&
            <button disabled={busy} onClick={() => remove(m)} aria-label="Xóa"
              className="rounded-full p-2 text-red-500 active:bg-red-500/10"><Trash2 className="h-5 w-5" /></button>} />
      ))}
      <p className="px-3 pt-1 pb-2 text-[13px] opacity-50">Thành viên ảo dùng cho người chưa cài app. Khi họ tham gia bằng mã mời, họ có thể chọn "nhận" thành viên ảo để giữ nguyên lịch sử.</p>

      <Sub>Nhóm</Sub>
      {v.isOwner && <Row onClick={() => setEditOpen(true)} title="Sửa tên / mô tả nhóm"
        media={<span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10"><Pencil className="h-5 w-5 text-primary" /></span>} />}
      {v.isOwner
        ? <Row onClick={delGroup} chevron={false} title={<span className="text-red-500">Xóa nhóm</span>}
          media={<span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-500/10"><Trash2 className="h-5 w-5 text-red-500" /></span>} />
        : <Row onClick={leave} chevron={false} title={<span className="text-red-500">Rời nhóm</span>}
          media={<span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-500/10"><DoorOpen className="h-5 w-5 text-red-500" /></span>} />}

      <Sheet opened={addOpen} onClose={() => setAddOpen(false)} title="Thêm thành viên ảo">
        <form onSubmit={(e) => { e.preventDefault(); addVirtual() }}>
          <List strongIos insetIos>
            <ListInput label="Tên" type="text" placeholder="VD: Nam" value={vname} onChange={(e) => setVname(e.target.value)} />
          </List>
          <Block><Button large rounded type="submit" disabled={busy || !vname.trim()}>Thêm</Button></Block>
        </form>
      </Sheet>
      <Sheet opened={editOpen} onClose={() => setEditOpen(false)} title="Sửa nhóm">
        <List strongIos insetIos>
          <ListInput label="Tên nhóm" type="text" value={gname} onChange={(e) => setGname(e.target.value)} />
          <ListInput label="Mô tả" type="text" value={gdesc} onChange={(e) => setGdesc(e.target.value)} />
        </List>
        <Block><Button large rounded disabled={busy || !gname.trim()} onClick={saveGroup}>Lưu</Button></Block>
      </Sheet>
    </>
  )
}
