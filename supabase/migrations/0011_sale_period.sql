-- 기간 할인 (가격 옵션 없는 클래스) — SQL Editor 에서 0010 다음에 한 번 실행한다.
-- price 는 늘 정가로 두고, 오늘(KST)이 sale_from ~ sale_until(둘 다 그날 포함) 안이면 sale_price 로 보여주고 결제한다.
-- 마감 다음 날 자동으로 정가가 되므로 되돌리는 작업(크론)은 없다.
alter table classes add column if not exists sale_price int check (sale_price is null or sale_price >= 0);
alter table classes add column if not exists sale_from date;
alter table classes add column if not exists sale_until date;
alter table classes add column if not exists sale_label text;
alter table classes drop constraint if exists classes_sale_period_check;
alter table classes add constraint classes_sale_period_check check (
  sale_price is null
  or (sale_until is not null and (sale_from is null or sale_from <= sale_until) and (price is null or sale_price < price))
);

-- view 의 c.* 는 만들 때 컬럼이 고정되므로 새 컬럼이 보이게 다시 만든다 (내용은 0005 와 같음)
drop view if exists class_with_counts;
create view class_with_counts as
select c.*,
  c.applied_base
  + coalesce((select count(*) from orders o where o.class_id = c.id and o.status in ('승인중','입금대기','수강확정','수강완료','취소신청')), 0)::int
  + case when c.type in ('waitlist','upcoming')
      then coalesce((select count(*) from waitlist_alerts w where w.class_id = c.id), 0)::int else 0 end
  as applied,
  cc.detail, cc.thumbnail_url, cc.banner_url, cc.detail_image_url
from classes c
left join class_contents cc on cc.class_id = c.id;
