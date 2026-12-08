-- =====================================================================
-- ChungVi PWA — Supabase schema
-- Chạy toàn bộ file này trong Supabase Dashboard → SQL Editor → Run.
-- Có thể chạy lại nhiều lần (idempotent cho function/policy).
-- Tiền tệ: VND, lưu bigint (đồng).
-- =====================================================================


-- ---------------------------------------------------------------------
-- TABLES
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  avatar_url text,
  bank_bin text,
  bank_account_number text,
  bank_account_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  description text not null default '',
  invite_code text not null unique,
  owner_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Thành viên: user_id null = thành viên ảo
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  display_name text not null,
  role text not null default 'member' check (role in ('owner','member')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists members_group_user_uq
  on public.members(group_id, user_id) where user_id is not null;
create index if not exists members_user_idx on public.members(user_id);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  title text not null,
  amount bigint not null check (amount > 0),
  payer_member_id uuid not null references public.members(id) on delete cascade,
  split_type text not null default 'equal' check (split_type in ('equal','manual')),
  note text not null default '',
  expense_date date not null default current_date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists expenses_group_idx on public.expenses(group_id, expense_date desc);

create table if not exists public.expense_shares (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  share bigint not null check (share >= 0),
  primary key (expense_id, member_id)
);

-- Công nợ phát sinh từ mỗi khoản chi: from (người tham gia) nợ to (người trả)
create table if not exists public.debts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  expense_id uuid references public.expenses(id) on delete cascade,   -- null khi kind = 'overpay'
  kind text not null default 'expense',  -- 'expense': nợ từ khoản chi; 'overpay': trả dư → nợ ngược (server tự quản, patch 008)
  from_member_id uuid not null references public.members(id) on delete cascade,
  to_member_id uuid not null references public.members(id) on delete cascade,
  amount bigint not null check (amount > 0),
  paid_amount bigint not null default 0,
  created_at timestamptz not null default now(),
  constraint debts_kind_check check ((kind = 'expense' and expense_id is not null) or (kind = 'overpay' and expense_id is null))
);
create index if not exists debts_pair_idx on public.debts(group_id, from_member_id, to_member_id);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  from_member_id uuid not null references public.members(id) on delete cascade,
  to_member_id uuid not null references public.members(id) on delete cascade,
  amount bigint not null check (amount > 0),
  mode text not null check (mode in ('full','selected','custom')),
  debt_ids uuid[],
  status text not null default 'pending' check (status in ('pending','confirmed','rejected','cancelled')),
  payer_note text not null default '',
  receiver_note text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create unique index if not exists payments_one_pending_per_pair
  on public.payments(group_id, from_member_id, to_member_id) where status = 'pending';

create table if not exists public.payment_allocations (
  payment_id uuid not null references public.payments(id) on delete cascade,
  debt_id uuid not null references public.debts(id) on delete cascade,
  amount bigint not null,
  primary key (payment_id, debt_id)
);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  type text not null,
  title text not null,
  amount bigint,
  created_at timestamptz not null default now()
);
create index if not exists activities_group_idx on public.activities(group_id, created_at desc);

-- ---------------------------------------------------------------------
-- HELPERS
-- ---------------------------------------------------------------------
create or replace function public.is_group_member(g uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where group_id = g and user_id = auth.uid() and active);
$$;

create or replace function public.my_member_id(g uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select id from members where group_id = g and user_id = auth.uid() and active limit 1;
$$;

create or replace function public.shares_group_with(u uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select u = auth.uid() or exists (
    select 1 from members a join members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and a.active and b.user_id = u
  );
$$;

create or replace function public._require_member(g uuid)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare m uuid;
begin
  if auth.uid() is null then raise exception 'Chưa đăng nhập'; end if;
  m := my_member_id(g);
  if m is null then raise exception 'Bạn không thuộc nhóm này'; end if;
  return m;
end $$;

create or replace function public._is_owner(g uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from groups where id = g and owner_id = auth.uid());
$$;

create or replace function public._log(g uuid, t text, ttl text, amt bigint default null)
returns void language sql security definer set search_path = public as $$
  insert into activities(group_id, actor_id, type, title, amount) values (g, auth.uid(), t, ttl, amt);
$$;

create or replace function public._my_name()
returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(display_name, ''), 'Thành viên') from profiles where id = auth.uid();
$$;

-- Tạo profile khi user đăng ký (email hoặc Google: lấy tên + ảnh từ metadata)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into profiles(id, display_name, avatar_url)
  values (
    new.id,
    left(coalesce(
      nullif(trim(m->>'display_name'), ''),
      nullif(trim(m->>'full_name'), ''),
      nullif(trim(m->>'name'), ''),
      split_part(new.email, '@', 1)
    ), 50),
    coalesce(m->>'avatar_url', m->>'picture')
  )
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Đổi tên profile → đồng bộ tên trong các nhóm
create or replace function public.sync_member_names()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.display_name is distinct from old.display_name and length(trim(new.display_name)) > 0 then
    update members set display_name = new.display_name where user_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists on_profile_name_change on public.profiles;
create trigger on_profile_name_change after update on public.profiles
  for each row execute function public.sync_member_names();

-- ---------------------------------------------------------------------
-- RLS: đọc theo nhóm, ghi qua RPC (security definer)
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.members enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_shares enable row level security;
alter table public.debts enable row level security;
alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;
alter table public.activities enable row level security;

-- Grant tường minh (project tạo với "Grant API access automatically" tắt)
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.groups, public.members, public.expenses, public.expense_shares,
  public.debts, public.payments, public.payment_allocations, public.activities to authenticated;
grant update (display_name, avatar_url, bank_bin, bank_account_number, bank_account_name)
  on public.profiles to authenticated;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (shares_group_with(id));
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists groups_select on public.groups;
create policy groups_select on public.groups for select to authenticated using (is_group_member(id));
drop policy if exists members_select on public.members;
create policy members_select on public.members for select to authenticated using (is_group_member(group_id));
drop policy if exists expenses_select on public.expenses;
create policy expenses_select on public.expenses for select to authenticated using (is_group_member(group_id));
drop policy if exists shares_select on public.expense_shares;
create policy shares_select on public.expense_shares for select to authenticated
  using (exists (select 1 from expenses e where e.id = expense_id and is_group_member(e.group_id)));
drop policy if exists debts_select on public.debts;
create policy debts_select on public.debts for select to authenticated using (is_group_member(group_id));
drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments for select to authenticated using (is_group_member(group_id));
drop policy if exists alloc_select on public.payment_allocations;
create policy alloc_select on public.payment_allocations for select to authenticated
  using (exists (select 1 from payments p where p.id = payment_id and is_group_member(p.group_id)));
drop policy if exists activities_select on public.activities;
create policy activities_select on public.activities for select to authenticated using (is_group_member(group_id));

-- ---------------------------------------------------------------------
-- RPC: NHÓM & THÀNH VIÊN
-- ---------------------------------------------------------------------
create or replace function public.create_group(p_name text, p_description text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare g uuid; code text;
begin
  if auth.uid() is null then raise exception 'Chưa đăng nhập'; end if;
  loop
    code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from groups where invite_code = code);
  end loop;
  insert into groups(name, description, invite_code, owner_id)
    values (trim(p_name), coalesce(p_description, ''), code, auth.uid()) returning id into g;
  insert into members(group_id, user_id, display_name, role) values (g, auth.uid(), _my_name(), 'owner');
  perform _log(g, 'group_created', _my_name() || ' tạo nhóm');
  return g;
end $$;

-- Xem trước nhóm theo mã mời (trước khi tham gia)
create or replace function public.preview_group(p_code text)
returns json language plpgsql stable security definer set search_path = public as $$
declare g groups; v json;
begin
  select * into g from groups where invite_code = upper(trim(p_code));
  if g.id is null then raise exception 'Mã mời không đúng'; end if;
  select json_build_object(
    'id', g.id, 'name', g.name, 'description', g.description,
    'already_member', is_group_member(g.id),
    'member_count', (select count(*) from members where group_id = g.id and active),
    'virtual_members', coalesce((select json_agg(json_build_object('id', id, 'display_name', display_name))
       from members where group_id = g.id and active and user_id is null), '[]'::json)
  ) into v;
  return v;
end $$;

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

create or replace function public.add_virtual_member(p_group uuid, p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare m uuid;
begin
  perform _require_member(p_group);
  if length(trim(p_name)) = 0 then raise exception 'Tên không được trống'; end if;
  insert into members(group_id, display_name) values (p_group, trim(p_name)) returning id into m;
  perform _log(p_group, 'virtual_member_created', _my_name() || ' thêm thành viên ảo ' || trim(p_name));
  return m;
end $$;

create or replace function public._has_open_debts(p_member uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from debts where (from_member_id = p_member or to_member_id = p_member) and paid_amount < amount);
$$;

create or replace function public.remove_member(p_member uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m members;
begin
  select * into m from members where id = p_member and active;
  if m.id is null then raise exception 'Không tìm thấy thành viên'; end if;
  if not _is_owner(m.group_id) then raise exception 'Chỉ chủ nhóm được xóa thành viên'; end if;
  if m.role = 'owner' then raise exception 'Không thể xóa chủ nhóm'; end if;
  if _has_open_debts(m.id) then raise exception 'Thành viên còn công nợ chưa thanh toán'; end if;
  update members set active = false where id = m.id;
  update payments set status = 'cancelled', resolved_at = now()
    where status = 'pending' and (from_member_id = m.id or to_member_id = m.id);
  perform _log(m.group_id, 'member_removed', _my_name() || ' xóa ' || m.display_name || ' khỏi nhóm');
end $$;

create or replace function public.leave_group(p_group uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m uuid;
begin
  m := _require_member(p_group);
  if _is_owner(p_group) then raise exception 'Chủ nhóm không thể rời nhóm (hãy xóa nhóm)'; end if;
  if _has_open_debts(m) then raise exception 'Bạn còn công nợ chưa thanh toán'; end if;
  update members set active = false where id = m;
  update payments set status = 'cancelled', resolved_at = now()
    where status = 'pending' and (from_member_id = m or to_member_id = m);
  perform _log(p_group, 'member_left', _my_name() || ' rời nhóm');
end $$;

create or replace function public.update_group(p_group uuid, p_name text, p_description text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_owner(p_group) then raise exception 'Chỉ chủ nhóm được sửa nhóm'; end if;
  update groups set name = trim(p_name), description = coalesce(p_description, '') where id = p_group;
end $$;

create or replace function public.delete_group(p_group uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_owner(p_group) then raise exception 'Chỉ chủ nhóm được xóa nhóm'; end if;
  delete from groups where id = p_group;
end $$;

-- ---------------------------------------------------------------------
-- SỐ DƯ THEO CẶP (tự bù trừ hai chiều)
-- debts.paid_amount KHÔNG cộng dồn mà luôn được tính lại từ số dư giữa 2 người:
--   phần "đã xong" của x với y = x đã trả y + y nợ x − y đã trả x
-- rồi phủ dần lên các khoản x nợ y theo thứ tự cũ → mới. Nhờ vậy nợ 2 chiều tự cấn nhau,
-- khoản chi sửa/xoá được bất cứ lúc nào (số dư tính lại từ đầu).
-- Trả dư (sau khi sửa/xoá khoản chi) → tự thành dòng nợ ngược kind = 'overpay' (patch 008).
-- ---------------------------------------------------------------------
create or replace function public._recalc_pair(g uuid, a uuid, b uuid)
returns void language plpgsql security definer set search_path = public as $$
declare x uuid; y uuid; credit bigint; d record; take bigint; ox uuid; oy uuid; oamt bigint := 0;
begin
  if a is null or b is null or a = b then return; end if;
  foreach x in array array[a, b] loop
    y := case when x = a then b else a end;
    credit := coalesce((select sum(amount) from payments where group_id = g and from_member_id = x and to_member_id = y and status = 'confirmed'), 0)
            + coalesce((select sum(amount) from debts where group_id = g and kind = 'expense' and from_member_id = y and to_member_id = x), 0)
            - coalesce((select sum(amount) from payments where group_id = g and from_member_id = y and to_member_id = x and status = 'confirmed'), 0);
    -- y đã trả x nhiều hơn số y nợ x → x nợ ngược y phần dư
    if credit < 0 then ox := x; oy := y; oamt := -credit; credit := 0; end if;
    for d in select id, amount from debts where group_id = g and kind = 'expense' and from_member_id = x and to_member_id = y
             order by created_at, id for update loop
      take := least(credit, d.amount);
      update debts set paid_amount = take where id = d.id and paid_amount <> take;
      credit := credit - take;
    end loop;
  end loop;
  -- Giữ đúng 1 dòng trả dư (nếu có) cho cặp này
  delete from debts where group_id = g and kind = 'overpay'
    and ((from_member_id = a and to_member_id = b) or (from_member_id = b and to_member_id = a))
    and not (oamt > 0 and from_member_id = ox and amount = oamt and paid_amount = 0);
  if oamt > 0 and not exists (select 1 from debts where group_id = g and kind = 'overpay' and from_member_id = ox and to_member_id = oy) then
    insert into debts(group_id, expense_id, kind, from_member_id, to_member_id, amount) values (g, null, 'overpay', ox, oy, oamt);
  end if;
end $$;

create or replace function public._recalc_group(g uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select distinct least(from_member_id, to_member_id) a, greatest(from_member_id, to_member_id) b
           from debts where group_id = g union
           select distinct least(from_member_id, to_member_id), greatest(from_member_id, to_member_id)
           from payments where group_id = g and status = 'confirmed' loop
    perform _recalc_pair(g, r.a, r.b);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- RPC: KHOẢN CHI
-- p_shares: [{"member_id": "...", "share": 12345}, ...]  (tổng = p_amount)
-- ---------------------------------------------------------------------
create or replace function public.save_expense(
  p_id uuid, p_group uuid, p_title text, p_amount bigint, p_payer uuid,
  p_split_type text, p_note text, p_date date, p_shares jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare e uuid; total bigint; s record; is_new boolean := p_id is null;
begin
  perform _require_member(p_group);
  if length(trim(coalesce(p_title, ''))) = 0 then raise exception 'Nhập tên khoản chi'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Số tiền phải lớn hơn 0'; end if;
  if not exists (select 1 from members where id = p_payer and group_id = p_group and active) then
    raise exception 'Người trả không hợp lệ'; end if;
  if jsonb_array_length(coalesce(p_shares, '[]'::jsonb)) = 0 then raise exception 'Chọn ít nhất 1 người tham gia'; end if;

  select coalesce(sum((x->>'share')::bigint), 0) into total from jsonb_array_elements(p_shares) x;
  if total <> p_amount then raise exception 'Tổng phần chia (%) khác số tiền (%)', total, p_amount; end if;
  if exists (select 1 from jsonb_array_elements(p_shares) x
             where not exists (select 1 from members m where m.id = (x->>'member_id')::uuid and m.group_id = p_group and m.active)
                or (x->>'share')::bigint < 0) then
    raise exception 'Người tham gia không hợp lệ'; end if;

  if is_new then
    insert into expenses(group_id, title, amount, payer_member_id, split_type, note, expense_date, created_by)
      values (p_group, trim(p_title), p_amount, p_payer, p_split_type, coalesce(p_note, ''), coalesce(p_date, current_date), auth.uid())
      returning id into e;
  else
    e := p_id;
    if not exists (select 1 from expenses where id = e and group_id = p_group) then raise exception 'Không tìm thấy khoản chi'; end if;
    update expenses set title = trim(p_title), amount = p_amount, payer_member_id = p_payer, split_type = p_split_type,
      note = coalesce(p_note, ''), expense_date = coalesce(p_date, current_date) where id = e;
    delete from expense_shares where expense_id = e;
    delete from debts where expense_id = e;
  end if;

  for s in select (x->>'member_id')::uuid as mid, (x->>'share')::bigint as sh from jsonb_array_elements(p_shares) x loop
    insert into expense_shares(expense_id, member_id, share) values (e, s.mid, s.sh);
    if s.mid <> p_payer and s.sh > 0 then
      insert into debts(group_id, expense_id, from_member_id, to_member_id, amount) values (p_group, e, s.mid, p_payer, s.sh);
    end if;
  end loop;
  perform _recalc_group(p_group);

  perform _log(p_group, case when is_new then 'expense_created' else 'expense_updated' end,
    _my_name() || case when is_new then ' thêm khoản chi: ' else ' sửa khoản chi: ' end || trim(p_title), p_amount);
  return e;
end $$;

create or replace function public.delete_expense(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare ex expenses;
begin
  select * into ex from expenses where id = p_id;
  if ex.id is null then raise exception 'Không tìm thấy khoản chi'; end if;
  perform _require_member(ex.group_id);
  delete from expenses where id = p_id;
  perform _recalc_group(ex.group_id);
  perform _log(ex.group_id, 'expense_deleted', _my_name() || ' xóa khoản chi: ' || ex.title, ex.amount);
end $$;

-- ---------------------------------------------------------------------
-- RPC: THANH TOÁN
-- ---------------------------------------------------------------------
-- Xác nhận khoản thanh toán rồi tính lại số dư của cặp (tiền trừ dần vào khoản cũ nhất)
create or replace function public._apply_payment(p_payment uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p payments;
begin
  update payments set status = 'confirmed', resolved_at = now() where id = p_payment returning * into p;
  perform _recalc_pair(p.group_id, p.from_member_id, p.to_member_id);
end $$;

create or replace function public.create_payment(
  p_group uuid, p_from uuid, p_to uuid, p_mode text, p_amount bigint, p_debt_ids uuid[], p_note text
) returns json language plpgsql security definer set search_path = public as $$
declare me uuid; to_m members; from_m members; total bigint; amt bigint; pid uuid; auto boolean;
begin
  me := _require_member(p_group);
  select * into from_m from members where id = p_from and group_id = p_group and active;
  select * into to_m from members where id = p_to and group_id = p_group and active;
  if from_m.id is null or to_m.id is null or p_from = p_to then raise exception 'Thành viên không hợp lệ'; end if;

  -- Ai được ghi nhận thanh toán?
  if me = p_to then auto := true;                                   -- người nhận tự ghi "đã nhận"
  elsif me = p_from then auto := to_m.user_id is null;              -- trả cho thành viên ảo → xác nhận luôn
  elsif _is_owner(p_group) and from_m.user_id is null and to_m.user_id is null then auto := true;
  else raise exception 'Bạn không có quyền ghi nhận khoản thanh toán này'; end if;

  select coalesce(sum(amount - paid_amount), 0) into total from debts
    where group_id = p_group and from_member_id = p_from and to_member_id = p_to and paid_amount < amount;
  if total <= 0 then raise exception 'Không có khoản nợ nào cần trả'; end if;

  if p_mode = 'full' then amt := total; p_debt_ids := null;
  elsif p_mode = 'selected' then
    if p_debt_ids is null or cardinality(p_debt_ids) = 0 then raise exception 'Chọn ít nhất 1 khoản'; end if;
    select coalesce(sum(amount - paid_amount), 0) into amt from debts
      where id = any(p_debt_ids) and group_id = p_group and from_member_id = p_from and to_member_id = p_to;
  elsif p_mode = 'custom' then
    amt := p_amount; p_debt_ids := null;
    if amt is null or amt <= 0 then raise exception 'Số tiền phải lớn hơn 0'; end if;
    if amt > total then raise exception 'Số tiền vượt quá tổng nợ (%)', total; end if;
  else raise exception 'Kiểu thanh toán không hợp lệ'; end if;
  if amt <= 0 then raise exception 'Số tiền không hợp lệ'; end if;

  if exists (select 1 from payments where group_id = p_group and from_member_id = p_from and to_member_id = p_to and status = 'pending') then
    raise exception 'Đang có một khoản thanh toán chờ xác nhận'; end if;

  insert into payments(group_id, from_member_id, to_member_id, amount, mode, debt_ids, payer_note, created_by)
    values (p_group, p_from, p_to, amt, p_mode, p_debt_ids, coalesce(p_note, ''), auth.uid()) returning id into pid;

  if auto then
    perform _apply_payment(pid);
    perform _log(p_group, 'payment_confirmed', from_m.display_name || ' đã trả ' || to_m.display_name, amt);
  else
    perform _log(p_group, 'payment_created', from_m.display_name || ' báo đã trả ' || to_m.display_name || ' (chờ xác nhận)', amt);
  end if;
  return json_build_object('id', pid, 'status', case when auto then 'confirmed' else 'pending' end, 'amount', amt);
end $$;

create or replace function public.respond_payment(p_payment uuid, p_accept boolean, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare p payments; me uuid; fm text; tm text;
begin
  select * into p from payments where id = p_payment;
  if p.id is null or p.status <> 'pending' then raise exception 'Khoản thanh toán không còn chờ xác nhận'; end if;
  me := _require_member(p.group_id);
  if me <> p.to_member_id then raise exception 'Chỉ người nhận được xác nhận'; end if;
  select display_name into fm from members where id = p.from_member_id;
  select display_name into tm from members where id = p.to_member_id;
  update payments set receiver_note = coalesce(p_note, '') where id = p.id;
  if p_accept then
    perform _apply_payment(p.id);
    perform _log(p.group_id, 'payment_confirmed', tm || ' xác nhận đã nhận tiền từ ' || fm, p.amount);
  else
    update payments set status = 'rejected', resolved_at = now() where id = p.id;
    perform _log(p.group_id, 'payment_rejected', tm || ' từ chối khoản thanh toán của ' || fm, p.amount);
  end if;
end $$;

create or replace function public.cancel_payment(p_payment uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p payments;
begin
  select * into p from payments where id = p_payment;
  if p.id is null or p.status <> 'pending' then raise exception 'Khoản thanh toán không còn chờ xác nhận'; end if;
  if _require_member(p.group_id) <> p.from_member_id then raise exception 'Chỉ người trả được hủy'; end if;
  update payments set status = 'cancelled', resolved_at = now() where id = p.id;
end $$;

-- ---------------------------------------------------------------------
-- SỐ LIỆU & QUẢN TRỊ (patch 004)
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

-- Sự kiện từ app (danh sách cho phép cố định)
create or replace function public.track_event(p_type text, p_group uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_type not in ('invite_share', 'invite_copy', 'settle_share', 'qr_share')
    or _is_test(auth.uid()) then return; end if;
  if p_group is not null and not is_group_member(p_group) then return; end if;
  insert into events(user_id, type, group_id) values (auth.uid(), p_type, p_group);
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

-- Chuỗi theo ngày: user mới, user hoạt động, khoản chi, nhóm mới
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

-- Retention theo cohort tuần đăng ký: D1 = mở app ngày +1, D7 = trong ngày +7..+13, D30 = trong ngày +30..+36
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

-- Danh sách người dùng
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

-- Danh sách nhóm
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

-- ---------------------------------------------------------------------
-- TÀI KHOẢN TEST (patch 005)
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

-- Admin đánh dấu / bỏ đánh dấu tài khoản test
create or replace function public.admin_set_test(p_user uuid, p_test boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform _require_admin();
  insert into test_flags(user_id, is_test) values (p_user, p_test)
  on conflict (user_id) do update set is_test = excluded.is_test, updated_at = now();
end $$;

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
-- QUYỀN GỌI RPC
-- ---------------------------------------------------------------------
-- Supabase mặc định grant mọi function cho anon/authenticated → thu hồi hết rồi chỉ mở các RPC công khai
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.create_group(text, text), public.preview_group(text), public.join_group(text, uuid),
  public.add_virtual_member(uuid, text), public.remove_member(uuid), public.leave_group(uuid),
  public.update_group(uuid, text, text), public.delete_group(uuid),
  public.save_expense(uuid, uuid, text, bigint, uuid, text, text, date, jsonb), public.delete_expense(uuid),
  public.create_payment(uuid, uuid, uuid, text, bigint, uuid[], text),
  public.respond_payment(uuid, boolean, text), public.cancel_payment(uuid),
  public.is_group_member(uuid), public.my_member_id(uuid), public.shares_group_with(uuid),
  public.is_admin(), public.track_open(text, uuid, boolean), public.track_event(text, uuid),
  public.admin_overview(boolean), public.admin_daily(int, boolean), public.admin_retention(int, boolean),
  public.admin_set_test(uuid, boolean),
  public.submit_feedback(text, text, text, text), public.admin_feedback(text, int, int), public.admin_set_feedback(uuid, text),
  public.admin_users(text, int, int), public.admin_groups(text, int, int)
to authenticated;

-- ---------------------------------------------------------------------
-- REALTIME
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['expenses','debts','payments','activities','members'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- STORAGE: avatar (bucket public, mỗi user chỉ ghi vào thư mục của mình)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true) on conflict (id) do nothing;
drop policy if exists avatars_write on storage.objects;
create policy avatars_write on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists avatars_update on storage.objects;
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists avatars_delete on storage.objects;
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
