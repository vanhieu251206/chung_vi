-- 004: Số liệu sử dụng + màn quản trị + chuẩn bị gói trả phí
-- Chạy trên Supabase SQL Editor (an toàn khi chạy lại).
-- Sau khi chạy, tự cấp quyền admin (thay email):
--   insert into public.admins (user_id) select id from auth.users where email = 'email-cua-ban@gmail.com' on conflict do nothing;

-- ---------------------------------------------------------------------
-- BẢNG
-- ---------------------------------------------------------------------
-- Ai là admin (không ai đọc/ghi trực tiếp — chỉ qua is_admin())
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Thông tin phục vụ thống kê, tách khỏi profiles (profiles do user tự sửa được)
create table if not exists public.user_meta (
  user_id uuid primary key references auth.users(id) on delete cascade,
  src text,                                   -- nguồn đăng ký (?src= trên link)
  referred_by uuid references auth.users(id) on delete set null,  -- người mời (?ref=)
  installed boolean not null default false,   -- đã từng mở dạng PWA cài đặt
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

-- Mỗi ngày có mở app = 1 dòng (giờ Việt Nam) → retention, DAU/WAU/MAU
create table if not exists public.user_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  primary key (user_id, day)
);
create index if not exists user_days_day_idx on public.user_days(day);

-- Sự kiện gọn nhẹ (chỉ đếm, không lưu nội dung khoản chi)
create table if not exists public.events (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete set null,
  type text not null,
  group_id uuid references public.groups(id) on delete set null,
  props jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists events_type_idx on public.events(type, created_at desc);

-- Gói sử dụng (chuẩn bị bán gói). Chưa có dòng nào = miễn phí. App chỉ đọc.
create table if not exists public.entitlements (
  id uuid primary key default gen_random_uuid(),
  subject_type text not null check (subject_type in ('user', 'group')),
  subject_id uuid not null,
  plan text not null default 'free',
  valid_until timestamptz,
  source text not null default 'manual',
  created_at timestamptz not null default now()
);
create index if not exists entitlements_subject_idx on public.entitlements(subject_type, subject_id);

alter table public.admins enable row level security;
alter table public.user_meta enable row level security;
alter table public.user_days enable row level security;
alter table public.events enable row level security;
alter table public.entitlements enable row level security;

grant select on public.entitlements to authenticated;
drop policy if exists entitlements_select on public.entitlements;
create policy entitlements_select on public.entitlements for select to authenticated using (
  (subject_type = 'user' and subject_id = auth.uid()) or (subject_type = 'group' and is_group_member(subject_id))
);

-- ---------------------------------------------------------------------
-- GHI SỐ LIỆU
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

create or replace function public._vn_today()
returns date language sql stable as $$ select (now() at time zone 'Asia/Ho_Chi_Minh')::date $$;

-- Gọi mỗi lần mở app (client tự giới hạn 1 lần/ngày). Nguồn + người mời chỉ ghi cho user mới (≤ 2 ngày).
create or replace function public.track_open(p_src text default null, p_ref uuid default null, p_installed boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); is_new boolean;
begin
  if u is null then return; end if;
  select created_at > now() - interval '2 days' into is_new from profiles where id = u;
  insert into user_meta(user_id, src, referred_by, installed)
  values (
    u,
    case when is_new then left(nullif(trim(p_src), ''), 40) end,
    case when is_new and p_ref is not null and p_ref <> u and exists (select 1 from profiles where id = p_ref) then p_ref end,
    coalesce(p_installed, false)
  )
  on conflict (user_id) do update set
    last_seen_at = now(),
    installed = user_meta.installed or excluded.installed,
    src = coalesce(user_meta.src, excluded.src),
    referred_by = coalesce(user_meta.referred_by, excluded.referred_by);
  insert into user_days(user_id, day) values (u, _vn_today()) on conflict do nothing;
end $$;

-- Sự kiện từ app (danh sách cho phép cố định)
create or replace function public.track_event(p_type text, p_group uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_type not in ('invite_share', 'invite_copy') then return; end if;
  if p_group is not null and not is_group_member(p_group) then return; end if;
  insert into events(user_id, type, group_id) values (auth.uid(), p_type, p_group);
end $$;

-- Tham gia nhóm: ghi thêm sự kiện (có nhận thành viên ảo hay không)
create or replace function public.join_group(p_code text, p_claim_member uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare g uuid; old_m members;
begin
  if auth.uid() is null then raise exception 'Chưa đăng nhập'; end if;
  select id into g from groups where invite_code = upper(trim(p_code));
  if g is null then raise exception 'Mã mời không đúng'; end if;
  if is_group_member(g) then return g; end if;

  select * into old_m from members where group_id = g and user_id = auth.uid();
  if p_claim_member is not null then
    if old_m.id is not null then raise exception 'Bạn đã từng ở nhóm này, không thể nhận thành viên ảo'; end if;
    update members set user_id = auth.uid(), display_name = _my_name()
      where id = p_claim_member and group_id = g and user_id is null and active;
    if not found then raise exception 'Thành viên ảo không hợp lệ'; end if;
  elsif old_m.id is not null then
    update members set active = true, display_name = _my_name() where id = old_m.id;
  else
    insert into members(group_id, user_id, display_name) values (g, auth.uid(), _my_name());
  end if;
  perform _log(g, 'member_joined', _my_name() || ' tham gia nhóm');
  insert into events(user_id, type, group_id, props)
    values (auth.uid(), 'group_joined', g, jsonb_build_object('claimed', p_claim_member is not null, 'rejoin', old_m.id is not null));
  return g;
end $$;

-- ---------------------------------------------------------------------
-- RPC QUẢN TRỊ (mỗi hàm tự kiểm tra is_admin)
-- ---------------------------------------------------------------------
create or replace function public._require_admin()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Bạn không có quyền quản trị'; end if;
end $$;

-- Thẻ số liệu tổng quan
create or replace function public.admin_overview()
returns json language plpgsql stable security definer set search_path = public as $$
declare t date := _vn_today(); v json;
begin
  perform _require_admin();
  with
  -- nhóm "thật": ít nhất 2 tài khoản thật
  real_groups as (
    select group_id from members where user_id is not null group by group_id having count(distinct user_id) >= 2
  ),
  -- user đã kích hoạt: ở trong nhóm thật có ít nhất 1 khoản chi
  activated as (
    select distinct m.user_id from members m
    join real_groups rg on rg.group_id = m.group_id
    where m.user_id is not null and exists (select 1 from expenses e where e.group_id = m.group_id)
  ),
  in_group as (select distinct user_id from members where user_id is not null),
  -- kích hoạt trong 7 ngày đầu (cohort 30 ngày gần nhất, đã đủ 7 ngày tuổi… hoặc chưa)
  cohort as (select id, created_at from profiles where created_at > now() - interval '30 days'),
  cohort_act as (
    select c.id from cohort c where exists (
      select 1 from members m join real_groups rg on rg.group_id = m.group_id
      join expenses e on e.group_id = m.group_id
      where m.user_id = c.id and e.created_at <= c.created_at + interval '7 days'
    )
  )
  select json_build_object(
    'users_total', (select count(*) from profiles),
    'users_new_7d', (select count(*) from profiles where created_at > now() - interval '7 days'),
    'users_new_30d', (select count(*) from cohort),
    'dau', (select count(*) from user_days where day = t),
    'wau', (select count(distinct user_id) from user_days where day > t - 7),
    'mau', (select count(distinct user_id) from user_days where day > t - 30),
    'tracked_since', (select min(day) from user_days),
    'groups_total', (select count(*) from groups),
    'groups_real', (select count(*) from real_groups),
    'groups_active_7d', (select count(distinct group_id) from expenses where created_at > now() - interval '7 days'),
    'expenses_total', (select count(*) from expenses),
    'expenses_7d', (select count(*) from expenses where created_at > now() - interval '7 days'),
    'amount_total', (select coalesce(sum(amount), 0) from expenses),
    'funnel', json_build_object(
      'signed_up', (select count(*) from profiles),
      'in_group', (select count(*) from in_group),
      'in_real_group', (select count(distinct m.user_id) from members m join real_groups rg using (group_id) where m.user_id is not null),
      'activated', (select count(*) from activated)
    ),
    'activation_30d', json_build_object('cohort', (select count(*) from cohort), 'activated', (select count(*) from cohort_act)),
    'debt_total', (select coalesce(sum(amount), 0) from debts),
    'debt_paid', (select coalesce(sum(least(paid_amount, amount)), 0) from debts),
    'payments_confirmed', (select count(*) from payments where status = 'confirmed'),
    'payments_pending', (select count(*) from payments where status = 'pending'),
    'settle_hours_avg', (select round(avg(extract(epoch from resolved_at - created_at)) / 3600, 1)
                          from payments where status = 'confirmed' and resolved_at is not null),
    'bank_ready', (select count(*) from profiles where bank_bin is not null and bank_account_number is not null),
    'virtual_now', (select count(*) from members where user_id is null and active),
    'virtual_claimed', (select count(*) from events where type = 'group_joined' and (props->>'claimed')::boolean),
    'invites_30d', (select count(*) from events where type in ('invite_share', 'invite_copy') and created_at > now() - interval '30 days'),
    'inviters_30d', (select count(distinct user_id) from events where type in ('invite_share', 'invite_copy') and created_at > now() - interval '30 days'),
    'referred_30d', (select count(*) from user_meta um join profiles p on p.id = um.user_id
                      where um.referred_by is not null and p.created_at > now() - interval '30 days'),
    'installed', (select count(*) from user_meta where installed),
    'sources', coalesce((select json_agg(json_build_object('src', src, 'n', n) order by n desc) from (
       select coalesce(um.src, case when um.referred_by is not null then 'loi-moi' else '(trực tiếp)' end) src, count(*) n
       from user_meta um join profiles p on p.id = um.user_id
       where p.created_at > now() - interval '30 days' group by 1) s), '[]'::json)
  ) into v;
  return v;
end $$;

-- Chuỗi theo ngày: user mới, user hoạt động, khoản chi, nhóm mới
create or replace function public.admin_daily(p_days int default 30)
returns json language plpgsql stable security definer set search_path = public as $$
declare t date := _vn_today(); v json;
begin
  perform _require_admin();
  select json_agg(json_build_object(
    'day', d,
    'new_users', (select count(*) from profiles where (created_at at time zone 'Asia/Ho_Chi_Minh')::date = d),
    'active', (select count(*) from user_days where day = d),
    'expenses', (select count(*) from expenses where (created_at at time zone 'Asia/Ho_Chi_Minh')::date = d),
    'new_groups', (select count(*) from groups where (created_at at time zone 'Asia/Ho_Chi_Minh')::date = d)
  ) order by d) into v
  from generate_series((t - (least(greatest(p_days, 7), 180) - 1))::timestamp, t::timestamp, interval '1 day') g(d0), lateral (select d0::date d) x;
  return v;
end $$;

-- Retention theo cohort tuần đăng ký: D1 = mở app ngày +1, D7 = trong ngày +7..+13, D30 = trong ngày +30..+36
create or replace function public.admin_retention(p_weeks int default 8)
returns json language plpgsql stable security definer set search_path = public as $$
declare t date := _vn_today(); v json;
begin
  perform _require_admin();
  with u as (
    select id, (created_at at time zone 'Asia/Ho_Chi_Minh')::date sd from profiles
    where created_at > now() - make_interval(weeks => least(greatest(p_weeks, 1), 26))
  ),
  c as (
    select date_trunc('week', sd)::date wk, u.id, u.sd,
      exists (select 1 from user_days x where x.user_id = u.id and x.day = u.sd + 1) r1,
      exists (select 1 from user_days x where x.user_id = u.id and x.day between u.sd + 7 and u.sd + 13) r7,
      exists (select 1 from user_days x where x.user_id = u.id and x.day between u.sd + 30 and u.sd + 36) r30
    from u
  )
  select json_agg(row_to_json(r) order by r.week_start desc) into v from (
    select wk week_start, count(*) size,
      count(*) filter (where sd + 1 <= t) n1,  count(*) filter (where r1) d1,
      count(*) filter (where sd + 7 <= t) n7,  count(*) filter (where r7) d7,
      count(*) filter (where sd + 30 <= t) n30, count(*) filter (where r30) d30
    from c group by wk
  ) r;
  return coalesce(v, '[]'::json);
end $$;

-- Danh sách người dùng
create or replace function public.admin_users(p_q text default '', p_limit int default 50, p_offset int default 0)
returns json language plpgsql stable security definer set search_path = public as $$
declare q text := '%' || lower(coalesce(trim(p_q), '')) || '%'; v json;
begin
  perform _require_admin();
  with base as (
    select p.id, p.display_name, p.avatar_url, u.email::text email, p.created_at,
      um.last_seen_at, um.src, um.installed, um.referred_by,
      (select count(*) from members m where m.user_id = p.id and m.active) groups,
      (select count(*) from user_days d where d.user_id = p.id) days_active,
      exists (select 1 from admins a where a.user_id = p.id) is_admin
    from profiles p join auth.users u on u.id = p.id
    left join user_meta um on um.user_id = p.id
    where lower(p.display_name) like q or lower(u.email) like q
  )
  select json_build_object(
    'total', (select count(*) from base),
    'rows', coalesce((select json_agg(b) from (select * from base order by created_at desc
      limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)) b), '[]'::json)
  ) into v;
  return v;
end $$;

-- Danh sách nhóm
create or replace function public.admin_groups(p_q text default '', p_limit int default 50, p_offset int default 0)
returns json language plpgsql stable security definer set search_path = public as $$
declare q text := '%' || lower(coalesce(trim(p_q), '')) || '%'; v json;
begin
  perform _require_admin();
  with base as (
    select g.id, g.name, g.created_at, o.display_name owner,
      (select count(*) from members m where m.group_id = g.id and m.active) members,
      (select count(*) from members m where m.group_id = g.id and m.active and m.user_id is null) virtual,
      (select count(*) from expenses e where e.group_id = g.id) expenses,
      (select coalesce(sum(amount), 0) from expenses e where e.group_id = g.id) amount,
      (select max(created_at) from activities a where a.group_id = g.id) last_activity
    from groups g left join profiles o on o.id = g.owner_id
    where lower(g.name) like q
  )
  select json_build_object(
    'total', (select count(*) from base),
    'rows', coalesce((select json_agg(b) from (select * from base order by last_activity desc nulls last
      limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)) b), '[]'::json)
  ) into v;
  return v;
end $$;

-- ---------------------------------------------------------------------
-- QUYỀN GỌI
-- ---------------------------------------------------------------------
revoke execute on function public._vn_today(), public._require_admin() from public, anon, authenticated;
grant execute on function
  public.is_admin(), public.track_open(text, uuid, boolean), public.track_event(text, uuid),
  public.join_group(text, uuid),
  public.admin_overview(), public.admin_daily(int), public.admin_retention(int),
  public.admin_users(text, int, int), public.admin_groups(text, int, int)
to authenticated;
