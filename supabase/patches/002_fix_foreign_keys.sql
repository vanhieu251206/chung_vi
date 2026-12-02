-- Cho phép xóa nhóm / xóa user: thêm ON DELETE cho các khóa ngoại
alter table public.groups alter column owner_id drop not null;
alter table public.groups drop constraint groups_owner_id_fkey,
  add constraint groups_owner_id_fkey foreign key (owner_id) references auth.users(id) on delete set null;

alter table public.expenses drop constraint expenses_payer_member_id_fkey,
  add constraint expenses_payer_member_id_fkey foreign key (payer_member_id) references public.members(id) on delete cascade;
alter table public.expenses drop constraint expenses_created_by_fkey,
  add constraint expenses_created_by_fkey foreign key (created_by) references auth.users(id) on delete set null;

alter table public.expense_shares drop constraint expense_shares_member_id_fkey,
  add constraint expense_shares_member_id_fkey foreign key (member_id) references public.members(id) on delete cascade;

alter table public.debts drop constraint debts_from_member_id_fkey,
  add constraint debts_from_member_id_fkey foreign key (from_member_id) references public.members(id) on delete cascade;
alter table public.debts drop constraint debts_to_member_id_fkey,
  add constraint debts_to_member_id_fkey foreign key (to_member_id) references public.members(id) on delete cascade;

alter table public.payments drop constraint payments_from_member_id_fkey,
  add constraint payments_from_member_id_fkey foreign key (from_member_id) references public.members(id) on delete cascade;
alter table public.payments drop constraint payments_to_member_id_fkey,
  add constraint payments_to_member_id_fkey foreign key (to_member_id) references public.members(id) on delete cascade;
alter table public.payments drop constraint payments_created_by_fkey,
  add constraint payments_created_by_fkey foreign key (created_by) references auth.users(id) on delete set null;

alter table public.activities drop constraint activities_actor_id_fkey,
  add constraint activities_actor_id_fkey foreign key (actor_id) references auth.users(id) on delete set null;

-- Dọn dữ liệu test còn sót (nhóm + tài khoản chungvi.test.*)
delete from public.groups where name like 'Nhóm test %' or name like 'Riêng B %';
delete from auth.users where email like 'chungvi.test.%@gmail.com';
