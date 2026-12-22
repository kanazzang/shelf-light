# 불 켜진 칸

편의점 진열대를 찍으면 AI 6곳의 추천 답변에 한 번도 나오지 않은 제품에만 불이 켜집니다.

## 실행
```
npm install
copy .env.example .env      # GENRANK_API_KEY를 넣는다
npm run data                # 이번 주 답변 원문을 받는다 (주 1회)
npm run cards               # 공유 이미지를 만든다 (자료를 받은 뒤)
npm run dev                 # http://localhost:4173
```
사진 읽기는 Claude를 씁니다: `ant auth login   # or set ANTHROPIC_API_KEY`, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart

## 배포 (Vercel)
1. 이 저장소를 Vercel 프로젝트로 가져온다. 빌드 설정은 `vercel.json`에 있다.
2. 환경 변수 `GENRANK_API_KEY`, `ANTHROPIC_API_KEY`, `SITE_URL`을 넣는다.
3. Vercel의 Deploy Hook 주소를 GitHub 저장소의 Actions secret `DEPLOY_HOOK_URL`로, 사이트 주소를 Actions variable `SITE_URL`로 넣는다.

배포할 때마다 답변 원문을 받고 공유 이미지를 만든다. 새 주가 되면 `.github/workflows/weekly.yml`이 다시 배포한다.
사진은 한 사람이 10분에 6장, 서버 한 대가 하루 `DAILY_PHOTO_LIMIT`장까지 읽는다. 전체 비용은 Claude Console의 월 사용 한도로 막는다.

## 쓰는 GenRank.com API
- `GET /api/v2/runs` (새 주가 나왔는지 확인)
- `GET /api/v2/categories/{key}/questions`
- `GET /api/v2/questions/results`

## 주소
- `/p` 확인한 제품 목록, `/p/{제품 이름}` 제품별 결과, `/sitemap.xml`
- 제품 목록은 `data/products.json`에 직접 골라 적은 것입니다.

## 판정 방법
Claude는 사진에서 제품 이름과 위치만 읽습니다. 불렸는지는 `lib/match.js`가 답변 원문과 글자를 대조해 정합니다.
글자를 확신하지 못한 제품과 질문이 없는 종류에는 불을 켜지 않습니다.

`data/sample.json`은 화면 시험용입니다. 답변 원문이 아니어서 판정 근거로 쓸 수 없습니다.

글꼴: Pretendard (SIL OFL 1.1, `assets/Pretendard-LICENSE.txt`)

출처: GenRank.com
