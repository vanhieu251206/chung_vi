-- 005: Loại tài khoản test khỏi số liệu quản trị
-- Chạy trên Supabase SQL Editor sau patch 004 (an toàn khi chạy lại).
-- Tài khoản test = email 'chungvi.test.%' (script e2e) hoặc admin tự đánh dấu trên trang Quản trị.
-- Nhóm test = nhóm không có tài khoản thật nào (kể cả người đã rời nhóm).

-- ---------------------------------------------------------------------
-- BẢNG + HÀM NHẬN DIỆN
-- ---------------------------------------------------------------------
-- Đánh dấu tay (ghi đè quy tắc theo email). Không ai đọc/ghi trực tiếp.
create table if not exists public.test_flags (
  user_id uuid primary key references auth.users(id) on delete cascade,
  is_test boolean not null,
  updated_at timestamptz not null default now()
);
alter table public.test_flags enable row level security;

create or replace function public._is_test(u uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(
    (select f.is_test from test_flags f where f.user_id = u),
    (select au.email ilike 'chungvi.test.%' from auth.users au where au.id = u),
    false);
$$;

create or replace function public._test_uids()
returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(au.id), '{}'::uuid[]) from auth.users au
  left join test_flags f on f.user_id = au.id
  where coalesce(f.is_test, au.email ilike 'chungvi.test.%');
$$;

create or replace function public._test_gids(x uuid[])
returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(g.id), '{}'::uuid[]) from groups g
  where cardinality(x) > 0 and not exists (
    select 1 from members m where m.group_id = g.id and m.user_id is not null and not (m.user_id = any(x)));
$$;

-- ---------------------------------------------------------------------
-- GHI SỐ LIỆU: bỏ qua tài khoản test
-- ---------------------------------------------------------------------
create or replace function public.track_open(p_src text default null, p_ref uuid default null, p_installed boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); is_new boolean;
begin
  if u is null or _is_test(u) then return; end if;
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

create or replace function public.track_event(p_type text, p_group uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_type not in ('invite_share', 'invite_copy') or _is_test(auth.uid()) then return; end if;
  if p_group is not null and not is_group_member(p_group) then return; end if;
  insert into events(user_id, type, group_id) values (auth.uid(), p_type, p_group);
end $$;

-- ---------------------------------------------------------------------
-- RPC QUẢN TRỊ: thêm p_include_test (mặc định loại dữ liệu test)
-- ---------------------------------------------------------------------
drop function if exists public.admin_overview();
drop function if exists public.admin_daily(int);
drop function if exists public.admin_retention(int);

create or replace function public.admin_overview(p_include_test boolean default false)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  t date := _vn_today(); v json;
  xu uuid[] := case when p_include_test then '{}'::uuid[] else _test_uids() end;
  xg uuid[];
begin
  perform _require_admin();
  xg := _test_gids(xu);
  with
  pr as (select * from profiles where not (id = any(xu))),
  ud as (select * from user_days where not (user_id = any(xu))),
  um as (select * from user_meta where not (user_id = any(xu))),
  ev as (select * from events where user_id is null or not (user_id = any(xu))),
  gr as (select * from groups where not (id = any(xg))),
  mb as (select * from members where not (group_id = any(xg))),
  ex as (select * from expenses where not (group_id = any(xg))),
  db as (select * from debts where not (group_id = any(xg))),
  pm as (select * from payments where not (group_id = any(xg))),
  -- tài khoản thật trong nhóm (không tính thành viên ảo / tài khoản test)
  rm as (select * from mb where user_id is not null and not (user_id = any(xu))),
  -- nhóm "thật": ít nhất 2 tài khoản thật
  real_groups as (select group_id from rm group by group_id having count(distinct user_id) >= 2),
  -- user đã kích hoạt: ở trong nhóm thật có ít nhất 1 khoản chi
  activated as (
    select distinct m.user_id from rm m
    join real_groups rg on rg.group_id = m.group_id
    where exists (select 1 from ex e where e.group_id = m.group_id)
  ),
  in_group as (select distinct user_id from rm),
  cohort as (select id, created_at from pr where created_at > now() - interval '30 days'),
  cohort_act as (
    select c.id from cohort c where exists (
      select 1 from rm m join real_groups rg on rg.group_id = m.group_id
      join ex e on e.group_id = m.group_id
      where m.user_id = c.id and e.created_at <= c.created_at + interval '7 days'
    )
  )
  select json_build_object(
    'include_test', p_include_test,
    'test_users', cardinality(_test_uids()),
    'users_total', (select count(*) from pr),
    'users_new_7d', (select count(*) from pr where created_at > now() - interval '7 days'),
    'users_new_30d', (select count(*) from cohort),
    'dau', (select count(*) from ud where day = t),
    'wau', (select count(distinct user_id) from ud where day > t - 7),
    'mau', (select count(distinct user_id) from ud where day > t - 30),
    'tracked_since', (select min(day) from user_days),
    'groups_total', (select count(*) from gr),
    'groups_real', (select count(*) from real_groups),
    'groups_active_7d', (select count(distinct group_id) from ex where created_at > now() - interval '7 days'),
    'expenses_total', (select count(*) from ex),
    'expenses_7d', (select count(*) from ex where created_at > now() - interval '7 days'),
    'amount_total', (select coalesce(sum(amount), 0) from ex),
    'funnel', json_build_object(
      'signed_up', (select count(*) from pr),
      'in_group', (select count(*) from in_group),
      'in_real_group', (select count(distinct m.user_id) from rm m join real_groups rg using (group_id)),
      'activated', (select count(*) from activated)
    ),
    'activation_30d', json_build_object('cohort', (select count(*) from cohort), 'activated', (select count(*) from cohort_act)),
    'debt_total', (select coalesce(sum(amount), 0) from db),
    'debt_paid', (select coalesce(sum(least(paid_amount, amount)), 0) from db),
    'payments_confirmed', (select count(*) from pm where status = 'confirmed'),
    'payments_pending', (select count(*) from pm where status = 'pending'),
    'settle_hours_avg', (select round(avg(extract(epoch from resolved_at - created_at)) / 3600, 1)
                          from pm where status = 'confirmed' and resolved_at is not null),
    'bank_ready', (select count(*) from pr where bank_bin is not null and bank_account_number is not null),
    'virtual_now', (select count(*) from mb where user_id is null and active),
    'virtual_claimed', (select count(*) from ev where type = 'group_joined' and (props->>'claimed')::boolean),
    'invites_30d', (select count(*) from ev where type in ('invite_share', 'invite_copy') and created_at > now() - interval '30 days'),
    'inviters_30d', (select count(distinct user_id) from ev where type in ('invite_share', 'invite_copy') and created_at > now() - interval '30 days'),
    'referred_30d', (select count(*) from um join pr p on p.id = um.user_id
                      where um.referred_by is not null and p.created_at > now() - interval '30 days'),
    'installed', (select count(*) from um where installed),
    'sources', coalesce((select json_agg(json_build_object('src', src, 'n', n) order by n desc) from (
       select coalesce(um.src, case when um.referred_by is not null then 'loi-moi' else '(trực tiếp)' end) src, count(*) n
       from um join pr p on p.id = um.user_id
       where p.created_at > now() - interval '30 days' group by 1) s), '[]'::json)
  ) into v;
  return v;
end $$;

create or replace function public.admin_daily(p_days int default 30, p_include_test boolean default false)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  t date := _vn_today(); v json;
  xu uuid[] := case when p_include_test then '{}'::uuid[] else _test_uids() end;
  xg uuid[];
begin
  perform _require_admin();
  xg := _test_gids(xu);
  select json_agg(json_build_object(
    'day', d,
    'new_users', (select count(*) from profiles where (created_at at time zone 'Asia/Ho_Chi_Minh')::date = d and not (id = any(xu))),
    'active', (select count(*) from user_days where day = d and not (user_id = any(xu))),
    'expenses', (select count(*) from expenses where (created_at at time zone 'Asia/Ho_Chi_Minh')::date = d and not (group_id = any(xg))),
    'new_groups', (select count(*) from groups where (created_at at time zone 'Asia/Ho_Chi_Minh')::date = d and not (id = any(xg)))
  ) order by d) into v
  from generate_series((t - (least(greatest(p_days, 7), 180) - 1))::timestamp, t::timestamp, interval '1 day') g(d0), lateral (select d0::date d) x;
  return v;
end $$;

create or replace function public.admin_retention(p_weeks int default 8, p_include_test boolean default false)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  t date := _vn_today(); v json;
  xu uuid[] := case when p_include_test then '{}'::uuid[] else _test_uids() end;
begin
  perform _require_admin();
  with u as (
    select id, (created_at at time zone 'Asia/Ho_Chi_Minh')::date sd from profiles
    where created_at > now() - make_interval(weeks => least(greatest(p_weeks, 1), 26)) and not (id = any(xu))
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

-- Danh sách người dùng (kèm cờ is_test)
create or replace function public.admin_users(p_q text default '', p_limit int default 50, p_offset int default 0)
returns json language plpgsql stable security definer set search_path = public as $$
declare q text := '%' || lower(coalesce(trim(p_q), '')) || '%'; xu uuid[] := _test_uids(); v json;
begin
  perform _require_admin();
  with base as (
    select p.id, p.display_name, p.avatar_url, u.email::text email, p.created_at,
      um.last_seen_at, um.src, um.installed, um.referred_by,
      (select count(*) from members m where m.user_id = p.id and m.active) groups,
      (select count(*) from user_days d where d.user_id = p.id) days_active,
      exists (select 1 from admins a where a.user_id = p.id) is_admin,
      p.id = any(xu) is_test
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

-- Danh sách nhóm (kèm cờ is_test)
create or replace function public.admin_groups(p_q text default '', p_limit int default 50, p_offset int default 0)
returns json language plpgsql stable security definer set search_path = public as $$
declare q text := '%' || lower(coalesce(trim(p_q), '')) || '%'; xg uuid[] := _test_gids(_test_uids()); v json;
begin
  perform _require_admin();
  with base as (
    select g.id, g.name, g.created_at, o.display_name owner,
      (select count(*) from members m where m.group_id = g.id and m.active) members,
      (select count(*) from members m where m.group_id = g.id and m.active and m.user_id is null) virtual,
      (select count(*) from expenses e where e.group_id = g.id) expenses,
      (select coalesce(sum(amount), 0) from expenses e where e.group_id = g.id) amount,
      (select max(created_at) from activities a where a.group_id = g.id) last_activity,
      g.id = any(xg) is_test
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

-- Admin đánh dấu / bỏ đánh dấu tài khoản test
create or replace function public.admin_set_test(p_user uuid, p_test boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform _require_admin();
  insert into test_flags(user_id, is_test) values (p_user, p_test)
  on conflict (user_id) do update set is_test = excluded.is_test, updated_at = now();
end $$;

-- ---------------------------------------------------------------------
-- QUYỀN GỌI
-- ---------------------------------------------------------------------
revoke execute on function public._is_test(uuid), public._test_uids(), public._test_gids(uuid[]) from public, anon, authenticated;
grant execute on function
  public.admin_overview(boolean), public.admin_daily(int, boolean), public.admin_retention(int, boolean),
  public.admin_set_test(uuid, boolean)
to authenticated;
