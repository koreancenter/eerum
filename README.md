# 이룸 (eerum) · Korean Center Global Network
> **Zero-AI, Quiet Luxury & Local-First Digital Business Card Studio**  
> 서버에 남지 않는 온디바이스 암호화(AES-GCM) 기반의 프라이빗 명함 제작·스캔·관리·공유 웹 애플리케이션

[![React](https://img.shields.io/badge/React-19.0-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/TailwindCSS-4.0-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Vite](https://img.shields.io/badge/Vite-6.x-646C9F?logo=vite&logoColor=white)](https://vite.dev/)
[![PWA Ready](https://img.shields.io/badge/PWA-Installable-5A0FC8?logo=pwa&logoColor=white)](https://web.dev/progressive-web-apps/)
[![Lighthouse](https://img.shields.io/badge/Lighthouse-100%20SEO-00CC66?logo=lighthouse&logoColor=white)](https://developer.chrome.com/docs/lighthouse/)

---

## 1. 프로젝트 개요 (Overview)

**이룸 (eerum)**은 개인 전문가, 비즈니스 리더, 글로벌 네트워크 구성원을 위한 **오프라인 우선(Local-First)** 디지털 명함 스튜디오입니다. 무거운 서버·회원가입·구독·복잡한 CRM 없이 가볍고 단순하게, **데이터 주권은 온전히 사용자에게** 남기는 것을 원칙으로 합니다.

사용자의 명함 정보와 연락처는 기본적으로 **기기 내 브라우저 저장소(IndexedDB/localStorage)**에만 저장되며, **AES-GCM 256-bit 암호화**, **PBKDF2 PIN 잠금**, **하드웨어 생체 인증(WebAuthn)**, **로컬 폴더 백업**으로 안전하게 관리합니다.

관련 문서: [기능·보안 명세서 (`SPEC.md`)](./SPEC.md) · [디자인 가이드 (`DESIGN.md`)](./DESIGN.md) · [로드맵 (`roadmap.md`)](./roadmap.md) · [보안 점검 기록 (`walkthrough.md`)](./walkthrough.md)

---

## 2. 핵심 기능 (Key Features)

### 2.1 Quiet Luxury 명함 스튜디오 & 편집 UX
- **3모드 명함 제작**: 디자인 템플릿(6종 가로·세로 레이아웃), 실물 사진 아카이빙, DOMPurify·Sandboxed iframe 격리 커스텀 HTML 모드.
- **가로·세로 비율 자동 대응**: 가로(9:5)·세로(5:8) 레이아웃 및 편집기 미리보기 비례 스케일링(잘림 방지).
- **통일된 소재·서체 UI**:
  - 지류·메탈릭·텍스처 샘플을 동일한 원형 스와치로 통일해 탭 전환 시 레이아웃 출렁임 제거.
  - 서체 선택기를 한 줄형 2열 버튼 + `더보기/접기` 토글로 압축해 편집 스크롤 축소.
  - 이름·본문 글자 크기, 강조색/잉크 미세 조정, 뒷면 레이아웃 및 표시 항목 제어.
- **배경 이미지 가독성 자동 보정**:
  - 방향성 그라데이션 스크림, 은은한 블러, 보조 텍스트 대비 보정 및 미세 텍스트 그림자 적용.
  - 이미지 업로드 시 평균 밝기를 자동 분석해 글자색을 선택하고, 배경 이미지가 있을 때만 1줄 토글(`약함 / 보통 / 강함`, `어두운 글자 / 밝은 글자`) 노출.
- **3D 양면 인터랙션**: 포인터·틸트에 반응하는 양면 플립 및 메탈릭 반사 효과.

### 2.2 온디바이스 실물 명함 스캔 (1~3단계 완료)
- **촬영·보정 (1단계)**: 인앱 카메라 가이드라인, 4모서리 원근 보정, 90° 회전, 그림자 제거 및 어두운 명함 색감 보호 필터.
- **자동 인식·연속 촬영 (2단계)**: 실시간 윤곽 감지, 품질 안내(흐림·반사·저조도), 자동 촬영 카운트다운, 크롭 자동 인식, 앞→뒷면 연속 스캔.
- **전처리·QR·일괄 등록 (3단계)**:
  - 원본 저장 사진은 유지한 채 **OCR 전용 전처리**(업스케일·그림자 평탄화·어두운 명함 반전·선명화) 분리 적용.
  - 명함 속 QR(vCard/MECARD/URL/이메일/전화번호) 감지 및 1탭 빈 항목 자동 채우기.
  - 브라우저 내장 `BarcodeDetector` 우선 사용 + 미지원 환경(iOS Safari 등)용 경량 지연 로딩(`jsQR`) 폴백.
  - 신규 등록 시 연속 스캔 대기열(`다음 명함`) 및 저장 전 전화번호·이메일 중복 의심 안내.

### 2.3 명함 보관함 · 내보내기 · 공유 생태계
- **내 명함 / 보관함 완전 분리**: 본인 명함은 독립 관리하고, 받은 명함은 카테고리별 관리.
- **보관함 효율 기능**: 초성·음성 검색(Web Speech API), 중복 명함 감지 및 병합, 다중 선택 일괄 삭제·카테고리 이동.
- **소셜·공유**: LinkedIn·Instagram·KakaoTalk 링크, 오프라인 고해상도 QR 코드, Web NFC, Web Share API, 공유 카드 방문자용 1탭 **`내 연락처 회신`**(메일·문자 양식 자동 입력).
- **출력·내보내기**:
  - 한국 표준(90×50mm) / 국제 표준(85×55mm) 재단선 포함 A4 인쇄/PDF(현재 카드 배경·강조색·뒷면 구성 자동 반영).
  - 개별·선택 일괄 vCard(`.vcf`), CSV/Excel(UTF-8 BOM 한글 깨짐 방지), 잠금화면 배경화면 테마·레이아웃 선택, 앞·뒷면 합성 PNG 1장, 이메일 서명, 단일 HTML 내보내기.

### 2.4 Local-First 보안 · 백업 · 멀티 기기 이동
- **제로 트러스트 온디바이스 보안**:
  - **PIN 잠금**: `PBKDF2-SHA256`(100,000회 반복 + 솔트) 검증, 레거시 약한 SHA-256 해시 완전 제거, 5회 연속 실패 시 5분 냉각.
  - **하드웨어 생체 인증**: WebAuthn `v2 PRF(HKDF)` 또는 IndexedDB 내 비추출 `AES-GCM` `CryptoKey` 래핑만 허용(시뮬레이션 우회 제거).
  - **API·미디어 하드닝**: `GET /api/cards` 디렉터리 열거 차단, `/api/sync` 16~64자 Sync ID·레이트 리밋·카드 살균, CORS 도메인 제한, 이미지/vCard 살균, 서비스 워커 `no-store` 캐시 방어.
- **백업 및 원격 이동 (현재 & 예정)**:
  - **자동 로컬 폴더 백업**: 사용자 지정 폴더에 **`eerum-auto-backup.eerum`** 자동 갱신(`File System Access API`) + 보관함 1줄 백업 리마인드.
  - **수동 암호화/일반 백업**: **`eerum-vault-backup-YYYY-MM-DD.eerum`**(또는 `.json`) 내보내기/가져오기.
  - **기기 간 직접 전송**: WebRTC P2P 직접 전송 및 익명 지갑 동기화(`/api/sync`).
  - *(예정)* **Local-First Workspace Bundle & Tailscale 원격 연동**: USB/폴더 번들(`manifest.json`·`SHA-256`·`.lock`·원자적 쓰기)과 OS 레벨 `sshfs` 마운트·`Tailscale Serve`(HTTPS/WebDAV)·`Syncthing` 선택 확장을 [roadmap.md](./roadmap.md)에 설계.

### 2.5 SSR SEO & 검색 엔진 대응
- **서버/엣지 SSR 프리렌더 (`server/seoHtml.ts`)**: 루트, 공개 안내 5종(`/about`, `/privacy`, `/terms`, `/licenses`, `/business`), 공개 명함(`/card/:slug`·맞춤 도메인)에 시맨틱 HTML과 메타·소셜 카드(`og:*`, `twitter:image:alt`)를 사전 주입.
- **구조화 데이터(JSON-LD)**: `WebSite`, `Organization`, `WebApplication`, `AboutPage`, `FAQPage`, `ProfilePage`, `Person`(`sameAs`에 `website`·`linkedinUrl`·`instagramUrl` 중복 제거 포함), `BreadcrumbList`.
- **크롤러 최적화**: 동적 `/robots.txt`·`/sitemap.xml`(공개 명함 최대 1,000건, 24시간 캐시), 없는 경로 실제 HTTP `404` + `noindex`, 비공개 앱 경로(`/vault`, `/scan`, `/my-card`, `/settings`) `noindex`, Google Search Console 소유권 메타 태그 인증 지원.

---

## 3. 기술 스택 (Tech Stack)

| 영역 | 사용 기술 | 설명 |
| :--- | :--- | :--- |
| **프론트엔드** | React 19, TypeScript 5, Vite 6 | 컴포넌트 기반 SPA 및 코드 스플리팅 |
| **스타일링** | Tailwind CSS v4, Motion | 모던 CSS 및 3D 물리 기반 애니메이션 |
| **스캔·QR** | Tesseract.js, `BarcodeDetector`, `jsQR` (지연 로딩) | 온디바이스 명함 OCR 및 QR 자동 감지 |
| **PWA** | vite-plugin-pwa, Workbox | 오프라인 캐싱, 서비스 워커, 홈 화면 설치 |
| **보안·암호화** | Web Crypto API (SubtleCrypto), WebAuthn, DOMPurify | AES-GCM 256, PBKDF2 SHA-256, 생체 인증, XSS 차단 |
| **백엔드 (Node.js)** | Express 4, tsx, SQLite | 개발/프로덕션 SSR, API, 로컬 저장소 어댑터 |
| **엣지 런타임** | Cloudflare Workers, D1 (SQLite), R2 | 글로벌 엣지 배포용 서버리스 아키텍처 |

---

## 4. 폴더 구조 (Project Structure)

```text
├── public/                         # 정적 애셋, PWA 아이콘, 크롤러 파일
│   ├── icon.svg, favicon.ico       # 브랜드 파비콘
│   ├── og-card.png                 # 기본 OpenGraph 소셜 카드 이미지
│   ├── pwa-192x192.png 등          # PWA 마스커블 아이콘
│   ├── _headers                    # Cloudflare 정적 헤더 정책
│   ├── robots.txt, sitemap.xml     # 정적 폴백 SEO 파일
│   └── google*.html                # Google Search Console 검증 파일
├── server/                         # 백엔드 공통/어댑터 모듈
│   ├── seoHtml.ts                  # SSR 메타·JSON-LD·robots/sitemap 생성기
│   ├── d1Storage.ts                # Cloudflare D1 저장소 어댑터
│   ├── sqliteStorage.ts            # Node SQLite 저장소 어댑터
│   └── storageTypes.ts             # 저장소 타입 및 데이터 살균
├── src/
│   ├── components/                 # UI 컴포넌트
│   │   ├── BusinessCardFront.tsx   # 명함 앞면 렌더러 (배경 가독성 포함)
│   │   ├── BusinessCardBack.tsx    # 명함 뒷면 렌더러
│   │   ├── CardContainer.tsx       # 3D 양면 플립 컨테이너
│   │   ├── CardScannerModal.tsx    # 온디바이스 실물 명함 스캐너 (1~3단계)
│   │   ├── VaultView.tsx           # 명함 보관함 그리드/리스트·백업 알림
│   │   ├── ActionButtons.tsx       # 전화/문자/회신/지도/소셜/공유 액션 바
│   │   ├── PrintSheet.tsx          # 인쇄용 A4 조판 시트
│   │   ├── SandboxedCardRenderer.tsx # 커스텀 HTML 샌드박스
│   │   ├── editor/                 # 템플릿·사진·HTML 편집기 모듈
│   │   └── AppModals.tsx           # 코드 스플리팅된 통합 모달 레이어
│   ├── constants/                  # 템플릿, 공개 안내 SEO 메타, 샘플 명함
│   ├── hooks/                      # 커스텀 훅 (로케일, 자동 잠금, 모달, PWA)
│   ├── types/                      # TypeScript 인터페이스 (card.ts, api.ts)
│   ├── utils/                      # 암호화, 폴더백업, OCR, QR, vCard, 내보내기, P2P
│   ├── App.tsx                     # 최상위 뷰·라우팅·메타 동기화 오케스트레이터
│   └── index.css                   # Tailwind CSS v4 및 카드 가독성 스타일
├── server.ts                       # Node.js Express 백엔드 (SSR, API, 동적 SEO)
├── worker.ts                       # Cloudflare Workers 엣지 라우터 (D1 & R2)
├── schema.sql                      # D1 SQLite 데이터베이스 스키마
├── SPEC.md · DESIGN.md · roadmap.md · walkthrough.md
├── wrangler.toml                   # Cloudflare 배포 설정
├── vite.config.ts                  # Vite 빌드 및 PWA 설정
└── package.json
```

---

## 5. 실행 및 개발 방법 (Getting Started)

### 사전 요구사항
- Node.js 18.0 이상
- npm 9.0 이상

### 설치 및 로컬 서버 구동
```bash
# 1. 의존성 설치
npm install

# 2. 로컬 풀스택 개발 서버 실행 (Port 3000)
npm run dev

# 3. 브라우저 접속
# http://localhost:3000
```

### 빌드 및 검사
```bash
# 타입 체크 및 린트 검사
npm run lint

# 프로덕션 최적화 빌드 (dist 생성)
npm run build

# 빌드 결과물 로컬 프리뷰
npm run preview
```

---

## 6. 라이선스 (License)

본 프로젝트는 비공개 독점 소프트웨어 또는 프로젝트 내 명시된 라이선스 규정을 따릅니다. 자세한 사항은 [LICENSE](./LICENSE) 파일을 참조하세요.
