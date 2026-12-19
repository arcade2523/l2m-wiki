-- 오락실의 리니지2M 백과사전 · 사냥터 지도 "사냥 기록" 수집
-- schema.sql, admin.sql 을 먼저 실행한 뒤, 이 파일 전체를 SQL Editor → New query 에 붙여 넣고 Run 한 번.
--
-- 누구나: 지도에서 지금 사냥하는 곳을 찍고 스펙·체감을 올림 (비밀번호 없음)
-- 올라온 기록은 바로 추천에 쓰인다. 단, 자동 점검에서 '의심'이 붙은 기록은 관리자가 승인하기 전까지 추천에서 빠진다.
-- 관리자: 사냥터 지도 아래 '관리자' → 목록 확인, 승인·지우기

create table if not exists public.hunt_logs (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  cls   text not null,                  -- 클래스
  lvl   int  not null,
  dmg   int  not null,                  -- 계열 대미지
  stun  numeric(6,1) not null,          -- 스턴 내성 %
  hit   int,
  amp   numeric(6,1),                   -- 스킬 대미지 증폭 %
  def   int,
  map   text not null check (map in ('aden', 'elmore')),
  x     int  not null,                  -- 지도 그림 픽셀 좌표 (사이트 지도 기준)
  y     int  not null,
  spot  text not null,                  -- 사냥터 이름
  zone  text not null default '',       -- 세부 구역 (예: 중앙, 주술사 주변)
  feel  text not null check (feel in ('쾌적', '할 만함', '힘듦')),
  nick  text not null default '익명',
  flag  text not null default '',       -- 자동 점검 결과 (비면 정상)
  ok    boolean                         -- 관리자 판단: null=안 봄, true=승인, false=보류(추천 제외)
);
create index if not exists hunt_logs_spot on public.hunt_logs (spot);
create index if not exists hunt_logs_created on public.hunt_logs (created_at desc);

alter table public.hunt_logs enable row level security;
drop policy if exists "read hunt logs" on public.hunt_logs;
create policy "read hunt logs" on public.hunt_logs for select to anon, authenticated using (true);
grant select on public.hunt_logs to anon, authenticated;
revoke insert, update, delete on public.hunt_logs from anon, authenticated;

-- 기록 올리기
create or replace function public.add_hunt_log(
  p_cls text, p_lvl int, p_dmg int, p_stun numeric, p_hit int, p_amp numeric, p_def int,
  p_map text, p_x int, p_y int, p_spot text, p_zone text, p_feel text, p_nick text)
returns bigint language plpgsql security definer set search_path = public, extensions as $$
declare new_id bigint; f text[] := '{}'; med_dmg numeric; med_stun numeric; n int; same int; recent int;
begin
  -- 도배 방지: 사이트 전체 1분 20건, 같은 사냥터 1분 5건
  select count(*) into recent from hunt_logs where created_at > now() - interval '1 minute';
  if recent >= 20 then raise exception '지금 기록이 너무 많이 올라오고 있어요. 1분 뒤에 다시 시도해 주세요'; end if;
  if (select count(*) from hunt_logs where spot = p_spot and created_at > now() - interval '1 minute') >= 5 then
    raise exception '같은 사냥터 기록이 방금 여러 번 올라왔어요. 잠시 뒤에 다시 시도해 주세요';
  end if;

  -- 말이 안 되는 값은 받지 않음
  if p_lvl is null or p_lvl not between 1 and 99 then raise exception '레벨은 1~99로 넣어 주세요'; end if;
  if p_dmg is null or p_dmg not between 10 and 3000 then raise exception '대미지 값을 확인해 주세요'; end if;
  if p_stun is null or p_stun not between 0 and 1000 then raise exception '스턴 내성 값을 확인해 주세요'; end if;
  if p_hit is not null and p_hit not between 10 and 3000 then raise exception '명중 값을 확인해 주세요'; end if;
  if p_amp is not null and p_amp not between 0 and 3000 then raise exception '스킬 대미지 증폭 값을 확인해 주세요'; end if;
  if p_def is not null and p_def not between 10 and 3000 then raise exception '방어력 값을 확인해 주세요'; end if;
  if p_map not in ('aden', 'elmore') then raise exception '대륙을 확인해 주세요'; end if;
  if p_x not between 0 and 4000 or p_y not between 0 and 3000 then raise exception '지도 위치를 다시 찍어 주세요'; end if;
  if p_feel not in ('쾌적', '할 만함', '힘듦') then raise exception '사냥 체감을 골라 주세요'; end if;

  -- 자동 점검 (막지는 않고 '의심' 표시 → 관리자 승인 전까지 추천에서 제외)
  if p_amp is not null and p_amp > p_dmg * 3 then f := array_append(f, '스증폭이 대미지에 비해 너무 큼'::text); end if;
  if p_lvl < 60 and p_dmg > 400 then f := array_append(f, '레벨에 비해 대미지가 너무 높음'::text); end if;
  -- (12/19 삭제) 레벨은 높고 대미지는 낮은 경우: 신서버 레벨 부스팅 캐릭터라 정상. 사이트도 이 표시는 무시함.
  select count(*), percentile_cont(0.5) within group (order by dmg), percentile_cont(0.5) within group (order by stun)
    into n, med_dmg, med_stun
    from hunt_logs where spot = p_spot and flag = '' and coalesce(ok, true);
  if n >= 3 then
    if p_dmg > med_dmg * 1.8 or p_dmg < med_dmg * 0.5 then f := array_append(f, format('이 사냥터 대미지 중간값(%s)과 차이 큼', round(med_dmg))); end if;
    if p_stun > med_stun * 1.8 or p_stun < med_stun * 0.5 then f := array_append(f, format('이 사냥터 스턴 내성 중간값(%s)과 차이 큼', round(med_stun))); end if;
    if p_feel = '쾌적' and p_dmg < med_dmg * 0.7 then f := array_append(f, '중간값보다 많이 낮은데 쾌적'::text); end if;
  end if;
  select count(*) into same from hunt_logs
    where spot = p_spot and dmg = p_dmg and stun = p_stun and lvl = p_lvl and created_at > now() - interval '1 day';
  if same > 0 then f := array_append(f, '하루 안에 같은 스펙·같은 사냥터 기록이 또 올라옴'::text); end if;

  insert into hunt_logs (cls, lvl, dmg, stun, hit, amp, def, map, x, y, spot, zone, feel, nick, flag)
  values (_check_text(p_cls, '클래스', 16, true), p_lvl, p_dmg, p_stun, p_hit, p_amp, p_def, p_map, p_x, p_y,
          _check_text(p_spot, '사냥터', 30, true), _check_text(p_zone, '세부 구역', 30, false), p_feel,
          coalesce(nullif(_check_text(p_nick, '닉네임', 16, false), ''), '익명'),
          array_to_string(f, ' · '))
  returning id into new_id;
  return new_id;
end $$;

-- 관리자: 지우기
create or replace function public.admin_hunt_delete(p_ids bigint[], p_pw text)
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare n integer;
begin
  if not _admin_ok(p_pw) then return -1; end if;
  delete from hunt_logs where id = any(p_ids);
  get diagnostics n = row_count;
  return n;
end $$;

-- 관리자: 승인(true) / 보류(false) / 다시 미확인(null)
create or replace function public.admin_hunt_ok(p_ids bigint[], p_pw text, p_ok boolean)
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare n integer;
begin
  if not _admin_ok(p_pw) then return -1; end if;
  update hunt_logs set ok = p_ok where id = any(p_ids);
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.add_hunt_log(text, int, int, numeric, int, numeric, int, text, int, int, text, text, text, text),
  public.admin_hunt_delete(bigint[], text), public.admin_hunt_ok(bigint[], text, boolean) from public;
grant execute on function public.add_hunt_log(text, int, int, numeric, int, numeric, int, text, int, int, text, text, text, text) to anon, authenticated;
grant execute on function public.admin_hunt_delete(bigint[], text) to anon, authenticated;
grant execute on function public.admin_hunt_ok(bigint[], text, boolean) to anon, authenticated;
