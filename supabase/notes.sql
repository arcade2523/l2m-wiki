-- 오락실의 리니지2M 백과사전 · 아이디어 노트 (나만 보는 메모)
-- admin.sql을 먼저 실행한 뒤 SQL Editor → New snippet 에 붙여 넣고 Run 한 번.
-- 메모와 사진은 관리자 비밀번호로만 읽고 쓸 수 있습니다. 표를 직접 읽는 권한은 아무에게도 없습니다.

create table if not exists public.notes (
  id         text primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.note_images (
  id         text primary key,
  data       text not null,              -- data:image/jpeg;base64,...
  created_at timestamptz not null default now()
);
alter table public.notes       enable row level security;
alter table public.note_images enable row level security;
revoke all on public.notes, public.note_images from anon, authenticated;

-- 비밀번호가 틀리면 오류 대신 null / -1을 돌려준다 (실패 기록이 남도록)
create or replace function public.notes_list(p_pw text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pw) then return null; end if;
  return coalesce((select jsonb_agg(data order by data->>'created' desc) from notes), '[]'::jsonb);
end $$;

create or replace function public.notes_put(p_pw text, p_notes jsonb)
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare n jsonb; c integer := 0;
begin
  if not _admin_ok(p_pw) then return -1; end if;
  for n in select * from jsonb_array_elements(p_notes) loop
    if coalesce(n->>'id', '') = '' then continue; end if;
    insert into notes (id, data, updated_at) values (n->>'id', n, now())
    on conflict (id) do update set data = excluded.data, updated_at = now();
    c := c + 1;
  end loop;
  return c;
end $$;

create or replace function public.notes_remove(p_pw text, p_ids text[])
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare c integer;
begin
  if not _admin_ok(p_pw) then return -1; end if;
  delete from notes where id = any(p_ids);
  get diagnostics c = row_count;
  return c;
end $$;

create or replace function public.note_image_put(p_pw text, p_id text, p_data text)
returns integer language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pw) then return -1; end if;
  if char_length(p_data) > 4000000 then raise exception '사진이 너무 커요'; end if;
  insert into note_images (id, data) values (p_id, p_data) on conflict (id) do update set data = excluded.data;
  return 1;
end $$;

create or replace function public.note_image_get(p_pw text, p_id text)
returns text language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pw) then return null; end if;
  return (select data from note_images where id = p_id);
end $$;

revoke execute on function public.notes_list(text), public.notes_put(text, jsonb), public.notes_remove(text, text[]),
  public.note_image_put(text, text, text), public.note_image_get(text, text) from public;
grant execute on function public.notes_list(text) to anon, authenticated;
grant execute on function public.notes_put(text, jsonb) to anon, authenticated;
grant execute on function public.notes_remove(text, text[]) to anon, authenticated;
grant execute on function public.note_image_put(text, text, text) to anon, authenticated;
grant execute on function public.note_image_get(text, text) to anon, authenticated;
