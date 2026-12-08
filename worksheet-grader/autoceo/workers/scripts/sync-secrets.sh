#!/usr/bin/env bash
# autoceo-worksheet 워커의 시크릿을 .dev.vars 값으로 배포에 재등록한다.
# 배포 시 시크릿이 통째로 비어버리는 재발 이슈 복구용 (증상: 500 제출오류 / 메일 안옴 / 401).
#   사용법:  cd autoceo/workers && npm run sync:secrets
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f .dev.vars ]; then
  echo "✗ .dev.vars 파일이 없습니다. 시크릿 원본이 있어야 재등록할 수 있어요." >&2
  exit 1
fi

# .dev.vars 로드
set -a; . ./.dev.vars; set +a

KEYS="SUPABASE_URL SUPABASE_SERVICE_KEY ANTHROPIC_API_KEY RESEND_API_KEY FROM_EMAIL"
for k in $KEYS; do
  v="$(eval "printf %s \"\${$k-}\"")"
  if [ -z "$v" ]; then
    echo "✗ $k 값이 .dev.vars 에 비어있음 — 건너뜀 (원본 확인 필요)" >&2
    continue
  fi
  printf %s "$v" | npx wrangler secret put "$k" >/dev/null 2>&1 \
    && echo "✓ $k 재등록 완료 (len=${#v})" \
    || echo "✗ $k 재등록 실패" >&2
done

echo "— 검증: 배포된 시크릿 목록 —"
npx wrangler secret list 2>/dev/null | grep -o '"name": "[^"]*"' || true
echo "— 헬스체크 —"
curl -sS https://autoceo-worksheet.visual-f2e.workers.dev/ || true
echo
