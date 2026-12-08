-- 구매평(후기) + 적립금 — 0015 다음에 한 번 실행한다.
-- 구매평은 주문 1건에 1개. 작성하면 적립금(글 1,000원 / 사진 포함 1,500원)을 point_ledger 에 쌓는다.
-- 아임웹에서 옮겨 온 구매평은 지금처럼 class_contents.detail.reviews 에 그대로 둔다.

create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  class_id bigint not null references classes(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  order_id uuid not null unique references orders(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text not null check (char_length(body) between 10 and 1000),
  images text[] not null default '{}',
  display_name text not null,                       -- 김○○ (작성 시점에 가려서 저장)
  hidden boolean not null default false,            -- 관리자가 숨김
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reviews_class_idx on reviews (class_id, created_at desc) where not hidden;
alter table reviews enable row level security;

-- 적립금 장부 — 잔액은 delta 합계. 지급(+)·차감(-)은 사유 필수
create table if not exists point_ledger (
  id bigint generated always as identity primary key,
  profile_id uuid not null references profiles(id) on delete cascade,
  delta int not null check (delta <> 0),
  reason text not null,
  actor text not null default 'system',             -- system · 관리자 이름
  order_id uuid references orders(id) on delete set null,
  review_id uuid references reviews(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists point_ledger_profile_idx on point_ledger (profile_id, created_at desc);
-- 구매평 적립은 구매평 하나에 한 번만
create unique index if not exists point_ledger_review_once on point_ledger (review_id) where review_id is not null and delta > 0;
alter table point_ledger enable row level security;

create or replace view profile_points as
select profile_id, sum(delta)::int as balance from point_ledger group by profile_id;

-- 잔액보다 많이 차감하지 못하게 (동시에 두 번 눌러도) — 회원 행을 잠그고 확인 후 기록
create or replace function add_points(p_profile uuid, p_delta int, p_reason text, p_actor text, p_order uuid default null, p_review uuid default null)
returns int language plpgsql security definer set search_path = public as $$
declare v_balance int;
begin
  perform 1 from profiles where id = p_profile for update;
  select coalesce(sum(delta), 0) into v_balance from point_ledger where profile_id = p_profile;
  if v_balance + p_delta < 0 then raise exception 'insufficient_points'; end if;
  insert into point_ledger (profile_id, delta, reason, actor, order_id, review_id) values (p_profile, p_delta, p_reason, p_actor, p_order, p_review);
  return v_balance + p_delta;
end $$;
revoke execute on function add_points(uuid, int, text, text, uuid, uuid) from public, anon, authenticated;
