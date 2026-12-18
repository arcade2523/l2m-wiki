-- 거래소 시세 수집 목록 (관리자 화면에서 추가·주요 표시·숨기기). 12/18
-- 수집기(tools/fetch-prices.js)는 이 표의 active 줄을 읽고, 표를 못 읽으면 data/prices/watchlist.json 을 쓴다.
-- kind: 무기 = +7 이상, 방어구 = +5 이상, 장신구 = +0 이상 전부, 장비(+0) = +0만, 소모품 = 강화 없음
create table if not exists public.price_watch (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  keyword text not null unique check (char_length(keyword) between 1 and 60),
  grp text not null default '' check (char_length(grp) <= 30),
  kind text not null default '소모품' check (kind in ('무기','방어구','장신구','장비(+0)','소모품')),
  featured boolean not null default false,
  active boolean not null default true,
  sort int not null default 1000
);
alter table public.price_watch enable row level security;
drop policy if exists price_watch_read on public.price_watch;
create policy price_watch_read on public.price_watch for select using (true);
grant select on public.price_watch to anon, authenticated;

insert into public.price_watch (keyword, grp, kind, featured, sort) values
  ('축복받은 무기 강화 주문서', '강화 주문서', '소모품', false, 0),
  ('축복받은 방어구 강화 주문서', '강화 주문서', '소모품', false, 1),
  ('축복받은 장신구 강화 주문서', '강화 주문서', '소모품', false, 2),
  ('유물 강화 주문서', '강화 주문서', '소모품', false, 3),
  ('축복받은 유물 강화 주문서', '강화 주문서', '소모품', true, 4),
  ('무기 강화 주문서', '강화 주문서', '소모품', false, 5),
  ('방어구 강화 주문서', '강화 주문서', '소모품', false, 6),
  ('장신구 강화 주문서', '강화 주문서', '소모품', false, 7),
  ('제작 아크스톤 (영웅)', '제작 아크스톤', '소모품', false, 8),
  ('장비 제작 아크스톤 (영웅)', '제작 아크스톤', '소모품', false, 9),
  ('스킬북 제작 아크스톤 (영웅)', '제작 아크스톤', '소모품', false, 10),
  ('제작 아크스톤 (전설)', '제작 아크스톤', '소모품', true, 11),
  ('장비 제작 아크스톤 (전설)', '제작 아크스톤', '소모품', false, 12),
  ('제작 아크스톤 (신화)', '제작 아크스톤', '소모품', true, 13),
  ('상의 신성 부여 주문서 (에바의 수호)', '신성 부여 주문서', '소모품', false, 14),
  ('상의 신성 부여 주문서 (그랑카인의 돌풍)', '신성 부여 주문서', '소모품', false, 15),
  ('상의 신성 부여 주문서 (사이하의 은총)', '신성 부여 주문서', '소모품', false, 16),
  ('하의 신성 부여 주문서 (마프르의 제왕)', '신성 부여 주문서', '소모품', false, 17),
  ('상의 신성 부여 주문서 (에바의 가호)', '신성 부여 주문서', '소모품', false, 18),
  ('핸드 오브 카브리오', '장비', '장비(+0)', false, 19),
  ('다이너스티 소드', '다이너스티 무기', '무기', true, 20),
  ('다이너스티 듀얼 소드', '다이너스티 무기', '무기', true, 21),
  ('다이너스티 보우', '다이너스티 무기', '무기', true, 22),
  ('다이너스티 크로스보우', '다이너스티 무기', '무기', true, 23),
  ('다이너스티 오브', '다이너스티 무기', '무기', true, 24),
  ('다이너스티 스태프', '다이너스티 무기', '무기', true, 25),
  ('다이너스티 슬레이어', '다이너스티 무기', '무기', true, 26),
  ('다이너스티 버스터', '다이너스티 무기', '무기', true, 27),
  ('다이너스티 캐논', '다이너스티 무기', '무기', true, 28),
  ('다이너스티 체인소드', '다이너스티 무기', '무기', true, 29),
  ('다이너스티 레이피어', '다이너스티 무기', '무기', true, 30),
  ('다이너스티 핼버드', '다이너스티 무기', '무기', true, 31),
  ('다이너스티 트윈 액스', '다이너스티 무기', '무기', true, 32),
  ('다이너스티 소울 브레이커', '다이너스티 무기', '무기', true, 33),
  ('다이너스티 디스트로이어', '다이너스티 무기', '무기', true, 34),
  ('다이너스티 블래스트', '다이너스티 방어구', '방어구', true, 35),
  ('다이너스티 투구', '다이너스티 방어구', '방어구', true, 36),
  ('다이너스티 가이터', '다이너스티 방어구', '방어구', true, 37),
  ('다이너스티 건틀렛', '다이너스티 방어구', '방어구', true, 38),
  ('다이너스티 부츠', '다이너스티 방어구', '방어구', true, 39),
  ('크란벨 네크리스', '장신구', '장신구', true, 40),
  ('크란벨 링', '장신구', '장신구', true, 41),
  ('여왕의 하프', '장신구', '장신구', true, 42)
on conflict (keyword) do nothing;

create or replace function public.admin_watch_add(p_pw text, p_keyword text, p_grp text, p_kind text, p_featured boolean)
returns bigint language plpgsql security definer set search_path = public, extensions as $$
declare nid bigint;
begin
  if not _admin_ok(p_pw) then return -1; end if;
  insert into price_watch (keyword, grp, kind, featured, sort)
  values (btrim(p_keyword), btrim(coalesce(p_grp, '')), p_kind, coalesce(p_featured, false), (select coalesce(max(sort), 0) + 1 from price_watch))
  on conflict (keyword) do update set active = true, grp = excluded.grp, kind = excluded.kind, featured = excluded.featured
  returning id into nid;
  return nid;
end $$;

create or replace function public.admin_watch_set(p_pw text, p_id bigint, p_featured boolean, p_active boolean)
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare n integer;
begin
  if not _admin_ok(p_pw) then return -1; end if;
  update price_watch set featured = coalesce(p_featured, featured), active = coalesce(p_active, active) where id = p_id;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.admin_watch_delete(p_pw text, p_id bigint)
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare n integer;
begin
  if not _admin_ok(p_pw) then return -1; end if;
  delete from price_watch where id = p_id;
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.admin_watch_add(text, text, text, text, boolean), public.admin_watch_set(text, bigint, boolean, boolean), public.admin_watch_delete(text, bigint) from public;
grant execute on function public.admin_watch_add(text, text, text, text, boolean), public.admin_watch_set(text, bigint, boolean, boolean), public.admin_watch_delete(text, bigint) to anon, authenticated;
