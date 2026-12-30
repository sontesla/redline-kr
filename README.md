# 레드라인 (RedlineKR)

**Zero-Upload PDF Diff** — 계약서·견적서 PDF의 구버전과 수정본을 서버 업로드 없이 브라우저 메모리에서만 비교하는 한국어 레드라인 도구입니다.

## 주요 기능

- **로컬 PDF 텍스트 추출**: `pdfjs-dist` 워커를 로컬 번들로 포함해 외부 CDN·서버 호출 0건
- **한국어 어절·숫자 단위 diff**: 삭제(빨간 취소선 `del`) · 추가(초록 밑줄 `ins`)를 통합 보기 / 나란히 보기로 표시
- **고위험 변경 탐지**: 금액·부가세·날짜·지급기한·독소조항(손해배상, 위약금, 자동연장, 관할법원 등) 변경을 요약 카드로 즉시 분류
- **샘플 3종**: 프리랜서 용역 계약서 · 웹 개발 견적서 · 사무실 임대차 계약서
- **내보내기**: HTML/PDF 인쇄용 리포트 · CSV(엑셀) · Markdown 요약 (모두 브라우저에서 생성)
- **키보드 탐색**: `J`/`↓` 다음 변경, `K`/`↑` 이전 변경

## 보안 · 프라이버시

- 외부 API 호출·텔레메트리·`localStorage` 저장 없음. 모든 비교는 브라우저 메모리에서만 처리됩니다.
- `vercel.json`(및 빌드 산출물에 포함되는 `public/vercel.json`)에 SPA rewrite와 보안 헤더를 정의합니다.
  - `Content-Security-Policy` — `default-src 'self'`, `connect-src 'self' blob:`, `worker-src 'self' blob:`, `frame-ancestors 'none'`, `object-src 'none'`, `upgrade-insecure-requests`
  - `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`

## 브랜드 에셋

| 파일 | 용도 |
| --- | --- |
| `public/logo.svg` | 헤더·푸터·apple-touch-icon용 로고 마크 (슬레이트 타일 위 겹친 두 문서 + 빨간줄 삭제 + 초록줄 추가) |
| `public/favicon.svg` | 16~32px에 최적화한 단순화 파비콘 |
| `public/og-image.png` | 1200×630 OG/Twitter 카드 이미지 (`scripts/og.html`로 생성) |

브랜드 색상: Crimson `#DC2626` · Emerald `#059669` · Slate `#0F172A`

## 개발

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm test           # Vitest 16 tests
npm run typecheck  # tsc --noEmit
npm run build      # dist/
npm run preview
```

## 배포

- **Vercel**: 저장소를 연결하면 `vercel.json`의 rewrite·헤더가 그대로 적용됩니다.
- **Netlify Drop 등 정적 호스팅**: `dist/` 폴더(또는 그 zip)를 업로드합니다. `vercel.json` 헤더는 Vercel 전용이므로 다른 호스팅에서는 해당 플랫폼의 헤더 설정에 동일 값을 옮겨 주세요.

## 검증 스크립트 (`scripts/`)

| 스크립트 | 설명 |
| --- | --- |
| `og.mjs` + `og.html` | `public/og-image.png` 재생성 |
| `make_pdf_fixtures.mjs` | PDF 업로드 검증용 샘플 계약서 2종 생성 (`verify/fixtures/`) |
| `serve_secure.py` | `vercel.json` 헤더를 그대로 재현하는 로컬 정적 서버 (기본 포트 4185) |
| `verify.mjs` | Playwright 실화면 검증 — 보안 헤더·로고/OG·샘플 3종·필터·내보내기·PDF 업로드·콘솔 에러 0·외부 요청 0 |
| `shots.mjs` | 최종 스크린샷 생성 (`downloads/redline_desktop.png`, `redline_mobile.png`) |
| `verify-playwright.mjs` (루트) | 기존 통합 스모크 테스트 (샘플·필터·내보내기·스크린샷) |

Playwright 스크립트는 `playwright-core`를 사용하므로 Chromium이 설치되어 있어야 합니다.
