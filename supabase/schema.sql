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
  expense_id uuid not null references public.expenses(id) on delete cascade,
  from_member_id uuid not null references public.members(id) on delete cascade,
  to_member_id uuid not null references public.members(id) on delete cascade,
  amount bigint not null check (amount > 0),
  paid_amount bigint not null default 0,
  created_at timestamptz not null default now()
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
    if exists (select 1 from debts where expense_id = e and paid_amount > 0) then
      raise exception 'Khoản chi đã có người thanh toán, không thể sửa'; end if;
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
  if exists (select 1 from debts where expense_id = p_id and paid_amount > 0) then
    raise exception 'Khoản chi đã có người thanh toán, không thể xóa'; end if;
  delete from expenses where id = p_id;
  perform _log(ex.group_id, 'expense_deleted', _my_name() || ' xóa khoản chi: ' || ex.title, ex.amount);
end $$;

-- ---------------------------------------------------------------------
-- RPC: THANH TOÁN
-- ---------------------------------------------------------------------
-- Áp tiền vào các khoản nợ: ưu tiên debt_ids đã chọn, phần dư trả khoản cũ nhất
create or replace function public._apply_payment(p_payment uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p payments; d record; left_amt bigint; take bigint;
begin
  select * into p from payments where id = p_payment for update;
  left_amt := p.amount;
  for d in
    select id, amount - paid_amount as remain from debts
    where group_id = p.group_id and from_member_id = p.from_member_id and to_member_id = p.to_member_id
      and paid_amount < amount
    order by (case when p.debt_ids is not null and id = any(p.debt_ids) then 0 else 1 end), created_at
    for update
  loop
    exit when left_amt <= 0;
    take := least(left_amt, d.remain);
    update debts set paid_amount = paid_amount + take where id = d.id;
    insert into payment_allocations(payment_id, debt_id, amount) values (p.id, d.id, take);
    left_amt := left_amt - take;
  end loop;
  update payments set status = 'confirmed', resolved_at = now(), amount = p.amount - left_amt where id = p.id;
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
  public.is_group_member(uuid), public.my_member_id(uuid), public.shares_group_with(uuid)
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
