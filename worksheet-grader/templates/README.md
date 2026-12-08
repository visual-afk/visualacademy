# 콘텐츠 입력 템플릿 (구글시트용 CSV)

유경팀이 채우는 칸. 각 CSV의 **1~몇 행은 파트1-1강 작성 예시**라서, 그 형식 그대로 따라 채우면 된다.

| 파일 | 무엇을 | Supabase 표 |
|------|--------|-------------|
| `1_worksheets.csv` | 강의별 문항 + 채점포인트 | `worksheets.questions` |
| `2_scripts.csv` | 강의 제목·채점 시스템 프롬프트·대본 | `worksheets` |
| `3_benchmarks.csv` | 이천 기준 숫자 | `benchmarks` |
| `4_types.csv` | 7유형 정의 | `types` |
| `5a_personas.csv` | 교안 속 인물 | `personas` |
| `5b_lectures.csv` | 강의 카탈로그 | `lectures` |

## 쓰는 법

1. 각 CSV를 **구글시트로 업로드** (또는 구글시트 새 탭에 붙여넣기)
2. 유경팀이 예시 행 형식대로 칸 채우기
3. 다 채우면 **다시 CSV로 내보내기** → 성연 님에게 전달
4. 성연 님: 클로드에게 주면 **시트→SQL 변환** 후 Supabase에 임포트
   - 또는 Supabase 대시보드 → Table editor → Import data from CSV

## 작성 규칙

- **JSON 칸**(`stats`, `topic_tags`, `criteria` 일부): 예시처럼 큰따옴표 형식 유지. 헷갈리면 그냥 글로 적어주면 클로드가 변환.
- **type 칸**: `text`(서술형) 또는 `number`(숫자). 숫자면 `unit`(단위)과 `benchmark_key`(어느 벤치마크와 비교할지)를 채운다.
- **benchmark_key**: `3_benchmarks.csv`의 `metric_key`와 똑같이 적어야 연결됨.
- **min_len**: 최소 글자수(대충 쓰기 방지). 서술형은 40~60 권장.

## 작성 순서

1. (공통 1회) `3_benchmarks` → `4_types` → `5a_personas` → `5b_lectures`
2. (먼저 끝까지) `1_worksheets` + `2_scripts` 의 **파트1 1강**
3. (롤링) 파트1 2~8강 → 파트2~6
