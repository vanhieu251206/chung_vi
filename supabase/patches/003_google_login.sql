-- 003: Đăng nhập Google — lấy tên + ảnh đại diện từ Google khi tạo profile
-- Chạy trên Supabase SQL Editor (an toàn khi chạy lại).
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
