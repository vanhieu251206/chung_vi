-- 007: Tính công nợ theo SỐ DƯ giữa từng cặp — tự bù trừ nợ hai chiều
--   • debts.paid_amount được tính lại từ số dư (khoản đã trả + nợ chiều ngược lại), không cộng dồn nữa
--   • Bỏ khoá sửa/xoá khoản chi sau khi đã có người thanh toán (số dư tự tính lại)
--   • Chạy lại số dư cho toàn bộ dữ liệu cũ → nợ hai chiều hiện có được cấn ngay
-- Chạy trên Supabase SQL Editor sau patch 006 (an toàn khi chạy lại).

-- ---------------------------------------------------------------------
-- SỐ DƯ THEO CẶP (tự bù trừ hai chiều)
-- debts.paid_amount KHÔNG cộng dồn mà luôn được tính lại từ số dư giữa 2 người:
--   phần "đã xong" của x với y = x đã trả y + y nợ x − y đã trả x
-- rồi phủ dần lên các khoản x nợ y theo thứ tự cũ → mới. Nhờ vậy nợ 2 chiều tự cấn nhau,
-- khoản chi sửa/xoá được bất cứ lúc nào (số dư tính lại từ đầu).
-- ---------------------------------------------------------------------
create or replace function public._recalc_pair(g uuid, a uuid, b uuid)
returns void language plpgsql security definer set search_path = public as $$
declare x uuid; y uuid; credit bigint; d record; take bigint;
begin
  if a is null or b is null or a = b then return; end if;
  foreach x in array array[a, b] loop
    y := case when x = a then b else a end;
    credit := coalesce((select sum(amount) from payments where group_id = g and from_member_id = x and to_member_id = y and status = 'confirmed'), 0)
            + coalesce((select sum(amount) from debts where group_id = g and from_member_id = y and to_member_id = x), 0)
            - coalesce((select sum(amount) from payments where group_id = g and from_member_id = y and to_member_id = x and status = 'confirmed'), 0);
    if credit < 0 then
      raise exception 'Số tiền % đã trả cho % sẽ vượt quá số nợ giữa hai người — hãy kiểm tra lại khoản chi',
        (select display_name from members where id = y), (select display_name from members where id = x);
    end if;
    for d in select id, amount from debts where group_id = g and from_member_id = x and to_member_id = y
             order by created_at, id for update loop
      take := least(credit, d.amount);
      update debts set paid_amount = take where id = d.id and paid_amount <> take;
      credit := credit - take;
    end loop;
  end loop;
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

create or replace function public._apply_payment(p_payment uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p payments;
begin
  update payments set status = 'confirmed', resolved_at = now() where id = p_payment returning * into p;
  perform _recalc_pair(p.group_id, p.from_member_id, p.to_member_id);
end $$;

-- Hàm nội bộ: không cho client gọi trực tiếp
revoke execute on function public._recalc_pair(uuid, uuid, uuid), public._recalc_group(uuid) from public, anon, authenticated;

-- Tính lại số dư cho mọi nhóm hiện có
do $$
declare g uuid;
begin
  for g in select id from groups loop perform _recalc_group(g); end loop;
end $$;
