-- 008: Cho phép "nợ ngược" khi trả dư
--   Trước đây: sửa/xoá khoản chi làm số đã trả vượt số nợ → báo lỗi, không sửa được.
--   Giờ: phần trả dư tự thành một dòng nợ chiều ngược lại (debts.kind = 'overpay', không gắn khoản chi),
--        ví dụ Hải trả Hiếu dư 30k → "Hiếu nợ Hải 30k (trả dư)". Hiếu trả lại như trả nợ bình thường.
--   Dòng 'overpay' do server tự tạo/xoá mỗi lần tính lại số dư, không bao giờ tính vào phần bù trừ.
-- Chạy trên Supabase SQL Editor sau patch 007 (an toàn khi chạy lại).

alter table public.debts alter column expense_id drop not null;
alter table public.debts add column if not exists kind text not null default 'expense';
alter table public.debts drop constraint if exists debts_kind_check;
alter table public.debts add constraint debts_kind_check
  check ((kind = 'expense' and expense_id is not null) or (kind = 'overpay' and expense_id is null));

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
