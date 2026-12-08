#!/usr/bin/env bash
# 실제 사이트(www.visualacademy.co.kr) 배포는 반드시 이 스크립트로만 한다.
#
# 왜: Vercel 이 깃허브와 연결돼 있지 않아 `vercel --prod` 는 "지금 내 폴더"를 그대로 올린다.
#     내 폴더가 깃허브보다 뒤처져 있으면 다른 사람(디자이너)이 머지한 작업이 사이트에서 사라진다.
#     (2026-12-08: 로컬 deploy/dev 가 50커밋 뒤처진 채 배포돼 12.07~12.08 디자인이 통째로 빠짐)
#
# 하는 일: 깃허브의 origin/deploy/dev 를 받아 빈 임시 폴더에 꺼내고, 그걸 그대로 배포한다.
#          내 폴더의 커밋 안 한 수정·푸시 안 한 커밋은 절대 올라가지 않는다.
#          → 배포하고 싶은 커밋은 먼저 origin/deploy/dev 에 푸시(또는 PR 머지)할 것.
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
BRANCH="deploy/dev"

git -C "$ROOT" fetch -q origin "$BRANCH"
SHA="$(git -C "$ROOT" rev-parse "origin/$BRANCH")"

# 내 로컬 deploy/dev 에 깃허브에 없는 커밋이 있으면 알려 준다 (그건 배포되지 않는다)
if git -C "$ROOT" rev-parse -q --verify "$BRANCH" >/dev/null; then
  AHEAD="$(git -C "$ROOT" rev-list --count "origin/$BRANCH..$BRANCH")"
  if [ "$AHEAD" != "0" ]; then
    echo "⚠️  로컬 $BRANCH 에 깃허브에 안 올린 커밋 ${AHEAD}개가 있어요. 이번 배포에는 들어가지 않아요:"
    git -C "$ROOT" log --oneline "origin/$BRANCH..$BRANCH"
    echo "   넣으려면: git merge origin/$BRANCH && git push origin $BRANCH  후 다시 실행"
    read -r -p "그래도 깃허브 버전($SHA)으로 배포할까요? [y/N] " ok
    [ "$ok" = "y" ] || exit 1
  fi
fi

WT="$(mktemp -d)/deploy"
trap 'git -C "$ROOT" worktree remove --force "$WT" >/dev/null 2>&1 || true' EXIT
git -C "$ROOT" worktree add -q --detach "$WT" "$SHA"
cp -R "$ROOT/.vercel" "$WT/"

echo "▶ 배포: origin/$BRANCH $(git -C "$ROOT" log -1 --format='%h %s' "$SHA")"
(cd "$WT" && vercel --prod --yes)
