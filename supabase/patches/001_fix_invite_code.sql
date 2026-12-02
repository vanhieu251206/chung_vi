-- Sửa create_group: gen_random_bytes không có trong search_path của Supabase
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
