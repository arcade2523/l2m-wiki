-- 오락실의 리니지2M 백과사전 · 게시판 DB (거래소 / 혈맹 모집 / 건의사항)
-- Supabase 대시보드 → SQL Editor → New query 에 전부 붙여 넣고 Run 한 번.
-- 여러 번 실행해도 안전합니다 (이미 있으면 건너뜀 / 함수는 새로 덮어씀).
--
-- 규칙
--  * 누구나 글과 답글을 읽을 수 있다 (글 비밀번호 해시는 읽을 수 없다).
--  * 쓰기·완료 표시·삭제는 아래 함수로만 한다. 표에 직접 쓰는 권한은 없다.
--  * 글과 답글은 닉네임 + 글 비밀번호로 쓰고, 같은 비밀번호로만 지우거나 완료 표시한다.
--  * 관리자는 대시보드 Table Editor에서 어떤 글이든 지운다.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.posts (
  id          bigint generated always as identity primary key,
  board       text not null check (board in ('trade', 'clan', 'suggest')),
  kind        text not null default '',          -- 팝니다/삽니다, 혈맹원 모집/혈맹 구함, 건의 분류
  server      text not null default '',
  title       text not null,
  price       text not null default '',
  style       text not null default '',
  play_time   text not null default '',
  contact     text not null default '',
  body        text not null default '',
  nick        text not null,
  done        boolean not null default false,
  reply_count integer not null default 0,
  created_at  timestamptz not null default now(),
  pw_hash     text not null
);
create index if not exists posts_board_created on public.posts (board, created_at desc);

create table if not exists public.replies (
  id         bigint generated always as identity primary key,
  post_id    bigint not null references public.posts (id) on delete cascade,
  nick       text not null,
  body       text not null,
  created_at timestamptz not null default now(),
  pw_hash    text not null
);
create index if not exists replies_post on public.replies (post_id, created_at);

-- 읽기: RLS로 모든 행 공개, 열 권한으로 pw_hash만 숨김
alter table public.posts   enable row level security;
alter table public.replies enable row level security;
drop policy if exists "read posts"   on public.posts;
drop policy if exists "read replies" on public.replies;
create policy "read posts"   on public.posts   for select to anon, authenticated using (true);
create policy "read replies" on public.replies for select to anon, authenticated using (true);

revoke all on public.posts, public.replies from anon, authenticated;
grant select (id, board, kind, server, title, price, style, play_time, contact, body, nick, done, reply_count, created_at)
  on public.posts to anon, authenticated;
grant select (id, post_id, nick, body, created_at) on public.replies to anon, authenticated;

-- 공통 검사: 길이, 링크 도배, 전체 속도 제한
create or replace function public._check_text(v text, label text, maxlen int, required boolean)
returns text language plpgsql immutable as $$
declare s text := btrim(coalesce(v, ''));
begin
  if required and s = '' then raise exception '%을(를) 입력해 주세요', label; end if;
  if char_length(s) > maxlen then raise exception '%은(는) %자까지 쓸 수 있어요', label, maxlen; end if;
  if (select count(*) from regexp_matches(s, 'https?://|www\.', 'gi')) > 1 then
    raise exception '링크는 하나까지만 넣을 수 있어요';
  end if;
  return s;
end $$;

create or replace function public._check_pw(pw text)
returns void language plpgsql immutable as $$
begin
  if char_length(coalesce(pw, '')) < 4 or char_length(pw) > 40 then
    raise exception '글 비밀번호는 4~40자로 정해 주세요';
  end if;
end $$;

create or replace function public._rate_limit()
returns void language plpgsql security definer set search_path = public as $$
begin
  -- 사이트 전체에서 1분에 글+답글 30개까지 (도배 방지)
  if (select count(*) from posts   where created_at > now() - interval '1 minute')
   + (select count(*) from replies where created_at > now() - interval '1 minute') >= 30 then
    raise exception '지금 글이 너무 많이 올라오고 있어요. 1분 뒤에 다시 시도해 주세요';
  end if;
end $$;

-- 글쓰기
create or replace function public.create_post(
  p_board text, p_kind text, p_server text, p_title text, p_price text, p_style text,
  p_play_time text, p_contact text, p_body text, p_nick text, p_pw text)
returns bigint language plpgsql security definer set search_path = public, extensions as $$
declare new_id bigint;
begin
  if p_board not in ('trade', 'clan', 'suggest') then raise exception '알 수 없는 게시판'; end if;
  perform _check_pw(p_pw);
  perform _rate_limit();
  insert into posts (board, kind, server, title, price, style, play_time, contact, body, nick, pw_hash)
  values (p_board,
          _check_text(p_kind, '구분', 20, false),
          _check_text(p_server, '서버', 20, false),
          _check_text(p_title, '제목', 60, true),
          _check_text(p_price, '가격', 30, false),
          _check_text(p_style, '성향', 30, false),
          _check_text(p_play_time, '활동 시간', 30, false),
          _check_text(p_contact, '연락 방법', 40, p_board <> 'suggest'),
          _check_text(p_body, '내용', case when p_board = 'suggest' then 1000 else 300 end, p_board = 'suggest'),
          _check_text(p_nick, '닉네임', 16, true),
          crypt(p_pw, gen_salt('bf')))
  returning id into new_id;
  return new_id;
end $$;

-- 답글쓰기
create or replace function public.add_reply(p_post_id bigint, p_nick text, p_body text, p_pw text)
returns bigint language plpgsql security definer set search_path = public, extensions as $$
declare new_id bigint;
begin
  perform _check_pw(p_pw);
  perform _rate_limit();
  if not exists (select 1 from posts where id = p_post_id) then raise exception '글이 지워졌거나 없어요'; end if;
  if (select count(*) from replies where post_id = p_post_id) >= 100 then raise exception '답글이 너무 많아요'; end if;
  insert into replies (post_id, nick, body, pw_hash)
  values (p_post_id, _check_text(p_nick, '닉네임', 16, true), _check_text(p_body, '답글', 300, true), crypt(p_pw, gen_salt('bf')))
  returning id into new_id;
  update posts set reply_count = reply_count + 1 where id = p_post_id;
  return new_id;
end $$;

-- 완료 표시 (팔렸어요 / 모집 끝 / 반영했어요)
create or replace function public.set_post_done(p_id bigint, p_pw text, p_done boolean)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  update posts set done = p_done where id = p_id and pw_hash = crypt(p_pw, pw_hash);
  if not found then raise exception '비밀번호가 맞지 않아요'; end if;
end $$;

-- 글 삭제 (답글도 같이 지워짐)
create or replace function public.delete_post(p_id bigint, p_pw text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from posts where id = p_id and pw_hash = crypt(p_pw, pw_hash);
  if not found then raise exception '비밀번호가 맞지 않아요'; end if;
end $$;

-- 답글 삭제
create or replace function public.delete_reply(p_id bigint, p_pw text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare pid bigint;
begin
  delete from replies where id = p_id and pw_hash = crypt(p_pw, pw_hash) returning post_id into pid;
  if pid is null then raise exception '비밀번호가 맞지 않아요'; end if;
  update posts set reply_count = greatest(reply_count - 1, 0) where id = pid;
end $$;

-- 함수 권한: 사이트에서 부르는 5개만 공개, 내부용(_로 시작)은 막음
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.create_post(text, text, text, text, text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.add_reply(bigint, text, text, text) to anon, authenticated;
grant execute on function public.set_post_done(bigint, text, boolean) to anon, authenticated;
grant execute on function public.delete_post(bigint, text) to anon, authenticated;
grant execute on function public.delete_reply(bigint, text) to anon, authenticated;
