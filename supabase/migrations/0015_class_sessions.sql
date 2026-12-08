-- 수업 날짜 여러 개 — 0014 다음에 한 번 실행한다.
-- classes.sessions = [{date:'YYYY-MM-DD', capacity:int|null}] (capacity 가 null 이면 classes.capacity)
-- classes.date_mode: 'pick' = 날짜 중 하나를 골라 수강(날짜별 정원) · 'all' = 모든 날짜에 수업(여러 회차, 정원은 강의 하나)
-- classes.date 는 계속 첫 날짜 (예전 화면·알림 호환). orders.session_date = 'pick' 강의에서 고른 날짜

alter table classes add column if not exists sessions jsonb not null default '[]'::jsonb;
alter table classes add column if not exists date_mode text not null default 'pick' check (date_mode in ('pick','all'));
alter table orders add column if not exists session_date date;

-- 지금 있는 개강일을 첫 회차로
update classes set sessions = jsonb_build_array(jsonb_build_object('date', date::text, 'capacity', null))
where date is not null and sessions = '[]'::jsonb;

-- view 에 날짜별 신청 수(session_counts: {"2026-12-09": 3, ...})를 더한다 (나머지는 0011 과 같음)
drop view if exists class_with_counts;
create view class_with_counts as
select c.*,
  c.applied_base
  + coalesce((select count(*) from orders o where o.class_id = c.id and o.status in ('승인중','입금대기','수강확정','수강완료','취소신청')), 0)::int
  + case when c.type in ('waitlist','upcoming')
      then coalesce((select count(*) from waitlist_alerts w where w.class_id = c.id), 0)::int else 0 end
  as applied,
  coalesce((select jsonb_object_agg(x.d, x.n) from (
    select o.session_date::text d, count(*) n from orders o
    where o.class_id = c.id and o.session_date is not null and o.status in ('승인중','입금대기','수강확정','수강완료','취소신청')
    group by o.session_date) x), '{}'::jsonb) as session_counts,
  cc.detail, cc.thumbnail_url, cc.banner_url, cc.detail_image_url
from classes c
left join class_contents cc on cc.class_id = c.id;

-- 자리 잡기: 'pick' 강의에서 날짜를 고른 주문은 그 날짜의 정원으로 확인한다
create or replace function hold_seat(p_order uuid) returns text language plpgsql security definer as $$
declare
  v_class bigint;
  v_status text;
  v_session date;
  v_cap int;
  v_base int;
  v_sessions jsonb;
  v_mode text;
  v_taken int;
begin
  select class_id, status, session_date into v_class, v_status, v_session from orders where id = p_order for update;
  if v_status is distinct from '결제대기' then return 'not_pending'; end if;

  select capacity, applied_base, sessions, date_mode into v_cap, v_base, v_sessions, v_mode from classes where id = v_class for update;

  if v_session is not null and v_mode = 'pick' then
    if not exists (select 1 from jsonb_array_elements(v_sessions) s where s->>'date' = v_session::text) then return 'full'; end if;
    select coalesce((s->>'capacity')::int, v_cap) into v_cap from jsonb_array_elements(v_sessions) s where s->>'date' = v_session::text limit 1;
    if v_cap is not null then
      select count(*) into v_taken from orders
        where class_id = v_class and session_date = v_session and status in ('승인중','입금대기','수강확정','수강완료','취소신청');
      if v_taken >= v_cap then return 'full'; end if;
    end if;
  elsif v_cap is not null then
    select count(*) into v_taken from orders
      where class_id = v_class and status in ('승인중','입금대기','수강확정','수강완료','취소신청');
    if v_base + v_taken >= v_cap then return 'full'; end if;
  end if;

  update orders set status = '승인중', updated_at = now() where id = p_order;
  return 'ok';
end;
$$;
revoke execute on function hold_seat(uuid) from public, anon, authenticated;
