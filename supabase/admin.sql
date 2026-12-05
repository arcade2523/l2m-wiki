-- 오락실의 리니지2M 백과사전 · 게시판 관리자 기능
-- schema.sql을 먼저 실행한 뒤, 이 파일을 SQL Editor → New query 에 붙여 넣고
-- 맨 아래 '여기에_관리자_비밀번호' 를 내 관리자 비밀번호로 바꾼 다음 Run 한 번.
-- 비밀번호를 바꾸고 싶을 때도 맨 아래 한 줄만 바꿔서 다시 실행하면 됩니다.
--
-- 사이트 게시판 아래 '관리자' 버튼 → 이 비밀번호 입력 → 글마다 체크 상자가 생기고
-- 어떤 글이든 선택해서 지우거나 완료로 표시할 수 있습니다. 답글도 비밀번호 없이 지웁니다.

create table if not exists public.admin_secret (
  id      int primary key default 1 check (id = 1),
  pw_hash text not null
);
create table if not exists public.admin_fail (at timestamptz not null default now());
alter table public.admin_secret enable row level security;
alter table public.admin_fail   enable row level security;
revoke all on public.admin_secret, public.admin_fail from anon, authenticated;

-- 관리자 비밀번호 확인 (틀리면 기록, 10분에 10번 넘게 틀리면 잠시 막음).
-- 틀렸을 때 오류를 내면 실패 기록까지 취소되므로, 틀리면 false / -1을 돌려준다.
create or replace function public._admin_ok(pw text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if (select count(*) from admin_fail where at > now() - interval '10 minutes') >= 10 then
    raise exception '비밀번호를 너무 많이 틀렸어요. 10분 뒤에 다시 시도해 주세요';
  end if;
  if coalesce(pw, '') in ('', '여기에_관리자_비밀번호') then raise exception '관리자 비밀번호가 아직 정해지지 않았어요'; end if;
  if exists (select 1 from admin_secret where pw_hash = crypt(pw, pw_hash)) then return true; end if;
  delete from admin_fail where at < now() - interval '1 day';
  insert into admin_fail default values;
  return false;
end $$;

create or replace function public.admin_check(p_pw text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  return _admin_ok(p_pw);
end $$;

create or replace function public.admin_delete_posts(p_ids bigint[], p_pw text)
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare n integer;
begin
  if not _admin_ok(p_pw) then return -1; end if;
  delete from posts where id = any(p_ids);
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.admin_set_done(p_ids bigint[], p_pw text, p_done boolean)
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare n integer;
begin
  if not _admin_ok(p_pw) then return -1; end if;
  update posts set done = p_done where id = any(p_ids);
  get diagnostics n = row_count;
  return n;
end $$;

drop function if exists public.admin_delete_reply(bigint, text);
create or replace function public.admin_delete_reply(p_id bigint, p_pw text)
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare pid bigint;
begin
  if not _admin_ok(p_pw) then return -1; end if;
  delete from replies where id = p_id returning post_id into pid;
  if pid is null then return 0; end if;
  update posts set reply_count = greatest(reply_count - 1, 0) where id = pid;
  return 1;
end $$;

revoke execute on function public._admin_ok(text) from public, anon, authenticated;
revoke execute on function public.admin_check(text), public.admin_delete_posts(bigint[], text),
  public.admin_set_done(bigint[], text, boolean), public.admin_delete_reply(bigint, text) from public;
grant execute on function public.admin_check(text) to anon, authenticated;
grant execute on function public.admin_delete_posts(bigint[], text) to anon, authenticated;
grant execute on function public.admin_set_done(bigint[], text, boolean) to anon, authenticated;
grant execute on function public.admin_delete_reply(bigint, text) to anon, authenticated;

-- ▼ 여기만 바꾸세요: 따옴표 안을 내 관리자 비밀번호로 (8자 이상, 다른 곳에서 안 쓰는 것)
insert into public.admin_secret (id, pw_hash)
values (1, extensions.crypt('여기에_관리자_비밀번호', extensions.gen_salt('bf')))
on conflict (id) do update set pw_hash = excluded.pw_hash;
