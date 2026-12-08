-- 수강 관리 · 환불·취소 처리 (/admin/orders, /admin/claims) — 0013 다음에 한 번 실행한다.
-- ops: 담당자 체크 { sheet_done: {at, by}, notice_sent: {at, by} } (체크 해제하면 키를 지운다)
-- edits: 주문 수정 이력 [{ at, by, reason, before, after }]
-- exclude_from_settle: 테스트 주문 등 정산에서 뺄 건
-- cancel_request 에는 처리 결과를 함께 적는다: state('pending'|'approved'|'rejected'), rejectReason, handledAt, handledBy

alter table orders add column if not exists ops jsonb not null default '{}'::jsonb;
alter table orders add column if not exists edits jsonb not null default '[]'::jsonb;
alter table orders add column if not exists exclude_from_settle boolean not null default false;
