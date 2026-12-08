-- 카카오톡 채널(비주얼아카데미 _bipxhn) 친구 여부 — 카카오 로그인 때 talk/channels 로 확인해 둔다 (plusfriends 동의 항목이 켜져 있을 때만)
-- ADDED · NONE · BLOCKED, 확인 못 했으면 null (강의 화면이 채널 추가 버튼을 보여 준다)
alter table profiles add column if not exists kakao_channel text check (kakao_channel in ('ADDED', 'NONE', 'BLOCKED'));
alter table profiles add column if not exists kakao_channel_at timestamptz;
