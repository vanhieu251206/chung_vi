-- 006: Góp ý / báo lỗi gửi ngay trong app + xem trên trang Quản trị
--      + thêm sự kiện 'settle_share' (Chốt sổ) và 'qr_share' (Mã QR) vào track_event
-- Chạy trên Supabase SQL Editor sau patch 005 (an toàn khi chạy lại).

-- ---------------------------------------------------------------------
-- BẢNG GÓP Ý (không ai đọc/ghi trực tiếp — chỉ qua RPC)
-- ---------------------------------------------------------------------
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  kind text not null default 'other' check (kind in ('bug', 'idea', 'other')),
  message text not null check (char_length(message) between 1 and 2000),
  page text,
  user_agent text,
  status text not null default 'new' check (status in ('new', 'done')),
  created_at timestamptz not null default now()
);
create index if not exists feedback_created_idx on public.feedback (created_at desc);
alter table public.feedback enable row level security;

-- Người dùng gửi góp ý (tối đa 10 lần / 24 giờ để chống spam)
create or replace function public.submit_feedback(p_kind text, p_message text, p_page text default null, p_ua text default null)
returns void language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); m text := trim(coalesce(p_message, ''));
begin
  if u is null then raise exception 'Cần đăng nhập'; end if;
  if m = '' then raise exception 'Nhập nội dung góp ý'; end if;
  if char_length(m) > 2000 then raise exception 'Nội dung quá dài (tối đa 2000 ký tự)'; end if;
  if (select count(*) from feedback where user_id = u and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'Bạn đã gửi nhiều góp ý hôm nay, thử lại sau nhé';
  end if;
  insert into feedback(user_id, kind, message, page, user_agent)
  values (u, case when p_kind in ('bug', 'idea') then p_kind else 'other' end, m, left(p_page, 200), left(p_ua, 300));
end $$;

-- Admin: danh sách góp ý (mới nhất trước) + số chưa xử lý
create or replace function public.admin_feedback(p_status text default null, p_limit int default 50, p_offset int default 0)
returns json language plpgsql stable security definer set search_path = public as $$
declare xu uuid[] := _test_uids(); v json;
begin
  perform _require_admin();
  with base as (
    select f.id, f.kind, f.message, f.page, f.user_agent, f.status, f.created_at,
      f.user_id, p.display_name, p.avatar_url, u.email::text email,
      coalesce(f.user_id = any(xu), false) is_test
    from feedback f
    left join profiles p on p.id = f.user_id
    left join auth.users u on u.id = f.user_id
    where p_status is null or f.status = p_status
  )
  select json_build_object(
    'total', (select count(*) from base),
    'new', (select count(*) from feedback where status = 'new'),
    'rows', coalesce((select json_agg(b) from (select * from base order by created_at desc
      limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)) b), '[]'::json)
  ) into v;
  return v;
end $$;

-- Admin: đánh dấu đã xử lý / mở lại
create or replace function public.admin_set_feedback(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform _require_admin();
  if p_status not in ('new', 'done') then raise exception 'Trạng thái không hợp lệ'; end if;
  update feedback set status = p_status where id = p_id;
end $$;

-- ---------------------------------------------------------------------
-- SỰ KIỆN: thêm Chốt sổ + Mã QR
-- ---------------------------------------------------------------------
create or replace function public.track_event(p_type text, p_group uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_type not in ('invite_share', 'invite_copy', 'settle_share', 'qr_share')
    or _is_test(auth.uid()) then return; end if;
  if p_group is not null and not is_group_member(p_group) then return; end if;
  insert into events(user_id, type, group_id) values (auth.uid(), p_type, p_group);
end $$;

-- ---------------------------------------------------------------------
-- QUYỀN GỌI
-- ---------------------------------------------------------------------
revoke execute on function public.submit_feedback(text, text, text, text), public.admin_feedback(text, int, int),
  public.admin_set_feedback(uuid, text) from public, anon;
grant execute on function public.submit_feedback(text, text, text, text), public.admin_feedback(text, int, int),
  public.admin_set_feedback(uuid, text) to authenticated;
