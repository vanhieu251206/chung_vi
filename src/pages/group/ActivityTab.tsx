import { Inbox } from 'lucide-react'
import { type GroupData } from '@/data/group'
import { Empty } from '@/components/ui/base'
import { ActivityRow } from '@/components/ActivityRow'

/* ------------------------------ Hoạt động ------------------------------ */
export function ActivityTab({ data }: { data: GroupData }) {
  if (!data.activities.length) return <Empty icon={<Inbox className="h-8 w-8" />} text="Chưa có hoạt động" />
  return <>{data.activities.map((a) => <ActivityRow key={a.id} a={a} />)}</>
}
