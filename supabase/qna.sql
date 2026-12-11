-- 오락실의 리니지2M 백과사전 · "궁금한것" 질문 게시판
-- schema.sql, admin.sql 을 먼저 실행한 뒤, 이 파일 전체를 SQL Editor → New query 에 붙여 넣고 Run 한 번.
--
-- 질문: 누구나 한두 줄로 올림 (비밀번호 없음, 지우기는 관리자만)
-- 답변: 관리자 비밀번호로만 달 수 있고, 답변을 달면 그 질문은 자동으로 "답변완료"가 됨

-- 1) posts.board 에 'qna' 허용
alter table public.posts drop constraint if exists posts_board_check;
alter table public.posts add constraint posts_board_check check (board in ('trade', 'clan', 'suggest', 'qna'));

-- 2) 질문 올리기
create or replace function public.ask_question(p_body text, p_nick text)
returns bigint language plpgsql security definer set search_path = public, extensions as $$
declare new_id bigint; b text; n text;
begin
  perform _rate_limit();
  b := _check_text(p_body, '질문', 300, true);
  n := coalesce(nullif(_check_text(p_nick, '닉네임', 16, false), ''), '익명');
  insert into posts (board, kind, title, body, nick, pw_hash)
  values ('qna', '질문', left(split_part(b, E'\n', 1), 60), b, n, crypt(gen_random_uuid()::text, gen_salt('bf')))
  returning id into new_id;
  return new_id;
end $$;

-- 3) 관리자 답변 (답변 달면 답변완료)
create or replace function public.admin_answer(p_id bigint, p_pw text, p_body text)
returns integer language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pw) then return -1; end if;
  if not exists (select 1 from posts where id = p_id) then raise exception '질문이 지워졌거나 없어요'; end if;
  insert into replies (post_id, nick, body, pw_hash)
  values (p_id, '오락실', _check_text(p_body, '답변', 1000, true), crypt(gen_random_uuid()::text, gen_salt('bf')));
  update posts set reply_count = reply_count + 1, done = true where id = p_id;
  return 1;
end $$;

-- 4) 일반 답글은 질문 게시판에 못 달게 (답변은 오락실만)
create or replace function public.add_reply(p_post_id bigint, p_nick text, p_body text, p_pw text)
returns bigint language plpgsql security definer set search_path = public, extensions as $$
declare new_id bigint;
begin
  perform _check_pw(p_pw);
  perform _rate_limit();
  if not exists (select 1 from posts where id = p_post_id) then raise exception '글이 지워졌거나 없어요'; end if;
  if (select board from posts where id = p_post_id) = 'qna' then raise exception '질문 답변은 오락실만 달 수 있어요'; end if;
  if (select count(*) from replies where post_id = p_post_id) >= 100 then raise exception '답글이 너무 많아요'; end if;
  insert into replies (post_id, nick, body, pw_hash)
  values (p_post_id, _check_text(p_nick, '닉네임', 16, true), _check_text(p_body, '답글', 300, true), crypt(p_pw, gen_salt('bf')))
  returning id into new_id;
  update posts set reply_count = reply_count + 1 where id = p_post_id;
  return new_id;
end $$;

revoke execute on function public.ask_question(text, text), public.admin_answer(bigint, text, text) from public;
grant execute on function public.ask_question(text, text) to anon, authenticated;
grant execute on function public.admin_answer(bigint, text, text) to anon, authenticated;
grant execute on function public.add_reply(bigint, text, text, text) to anon, authenticated;
