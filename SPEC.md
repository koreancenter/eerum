---
title: "이룸 (eerum)"
stage: "beta"
priority: "P0"
target_window: "2027-01"
tools: ["Google AI Studio", "VS Code"]
infra: ["Cloudflare Workers", "Cloudflare D1", "Cloudflare R2"]
deploy_url: "https://eerum.goguma.app"
next_action: "실기기(iOS Safari·Android) 명함 스캔·QR 감지 및 배경 가독성 베타 QA"
---

# 기능 및 기술 명세서 (SPEC.md)
> **이룸 (eerum) · Korean Center Global Network**  
> *Functional, Security, API & Database Architecture Specifications*

---

## 1. 시스템 아키텍처 개요 (System Architecture)

```text
[클라이언트 브라우저 (Local-First)]
├── IndexedDB / LocalStorage (온디바이스 평문/암호화 데이터)
├── Web Crypto API (AES-GCM 256 / PBKDF2 100,000회)
├── WebAuthn (Touch ID, Face ID, Windows Hello 생체 인증)
├── Service Worker / Workbox (오프라인 캐싱 및 PWA)
└── React 19 SPA (동적 렌더러 + DOMPurify 샌드박스)
          │
          ├── [개발 및 Node.js 서빙]: server.ts (Express + Vite Middleware)
          └── [글로벌 엣지 배포]: worker.ts (Cloudflare Workers + D1 SQLite + R2)
```

---

## 2. 데이터 모델 명세 (Data Contracts)

### 2.1 StoredCard 모델 (`src/types/card.ts`)
```typescript
export interface StoredCard {
  id: string;                    // 고유 식별자 (예: 'master', 'card-1731400000-xxxx')
  slug?: string;                 // 고유 공유 URL 경로 (예: /card/master)
  customDomain?: string;         // 개인 맞춤 도메인 (예: card.koreancenter.net)
  isMyCard?: boolean;            // true: 내 명함 (소유자) / false: 보관함 명함
  isDefault?: boolean;           // 내 명함 중 대표 명함 여부
  category: string;              // 보관 카테고리 (예: 'VIP 파트너', '글로벌 네트워크')
  creation_mode?: CardCreationMode; // 'template' | 'custom_html' | 'photo'
  theme: CardTheme;              // 'pure_white' | 'sumi_ink' | 'warm_paper' 등
  layout_type?: CardLayoutType;  // 'editorial_minimal' | 'monogram_executive' 등
  data: CardData;                // 인적 및 기업 상세 정보
  card_features?: CardFeatures;  // 영문 표기, 주소, 모노그램 등 토글 옵션
  html_front?: string;           // 커스텀 HTML 모드 전면 코드
  html_back?: string;            // 커스텀 HTML 모드 후면 코드
  scannedImage?: string;         // 실물 사진 원본 Base64 (WebP 압축)
  scannedImageBack?: string;     // 실물 사진 후면 Base64
  notes?: string;                // 메모 및 만남 이력
  createdAt: string;             // ISO 타임스탬프
}
```

### 2.2 CardData 필드 명세
```typescript
export interface CardData {
  organization: string;          // 영문 또는 기본 소속 (예: "Korean Center")
  organizationKr: string;        // 한글 소속 (예: "코리안센터")
  subOrg?: string;               // 하위 부서 또는 재단명
  name: string;                  // 성명 (영문 또는 주 표기)
  nameKr: string;                // 한글 성명
  nameEn?: string;               // 영문 성명
  title: string;                 // 영문 직함 (예: "CEO & Founder")
  titleKr: string;               // 한글 직함 (예: "대표이사")
  phone: string;                 // 표시용 전화번호 (예: "+82 10-9998-272")
  phoneRaw: string;              // 통화용 숫자 (예: "0109998272")
  whatsappUrl: string;           // WhatsApp 다이렉트 채팅 링크
  linkedinUrl?: string;          // LinkedIn 프로필 링크 또는 @handle
  instagramUrl?: string;         // Instagram 프로필 링크 또는 @handle
  kakaoUrl?: string;             // KakaoTalk 오픈채팅 링크 또는 ID
  email: string;                 // 이메일 주소
  website: string;               // 웹사이트 URL
  websiteDisplay: string;        // 표시용 웹사이트 주소
  addressLines: string[];        // 주소 라인 배열
  addressKr: string;             // 한글 도로명 주소
  addressEn?: string;            // 영문 주소
  address_en?: string;           // 영문 주소(호환 필드)
  googleMapsUrl: string;         // Google Maps 좌표 링크
  naverMapsUrl: string;          // 네이버 지도 링크
  backTitle?: string;            // 뒷면 헤드라인
  backSubtitle?: string;         // 뒷면 서브타이틀
  backTagline?: string;          // 슬로건
  backHqAddress?: string;        // 본사 주소
}
```

### 2.3 CardFeatures 주요 스타일·가독성 옵션 (`src/types/card.ts`)
- `bg_overlay_strength?: 'soft' | 'medium' | 'strong'` — 배경 이미지 위 가독성 스크림 강도
- `bg_text_tone?: 'auto' | 'dark' | 'light'` — 배경 이미지 위 텍스트·스크림 톤(업로드 시 16×16 평균 밝기 자동 감지)
- `font_family`, `accent_color`, `name_scale`, `body_scale`, `back_layout`, `show_back_*` — 서체·강조색·글자 크기·뒷면 표시 옵션

---

## 3. 보안 및 암호화 아키텍처 (Security Specification)

### 3.1 로컬 금고 암호화 (.eerum.vault)
- **알고리즘**: `AES-GCM` (대칭키 256-bit)
- **키 유도 함수**: `PBKDF2` (SHA-256, 반복 횟수 100,000회, 16바이트 솔트)
- **초기화 벡터 (IV)**: 암호화 시마다 12바이트 난수 생성 (`crypto.getRandomValues`)
- **봉투 포맷 (Envelope JSON)**:
  ```json
  {
    "version": "1.0",
    "app": "eerum_business_card_vault",
    "kdf": "PBKDF2-SHA256-100000",
    "cipher": "AES-GCM-256",
    "salt": "<Base64 16 bytes>",
    "iv": "<Base64 12 bytes>",
    "ciphertext": "<Base64 Encrypted Data>"
  }
  ```

### 3.2 앱 PIN 잠금 및 무차별 대입 방어 (Brute-Force Throttling)
- **해시 저장**: PIN 평문 및 레거시 정적 솔트 해시(`eerum_pin_hash`)는 저장하지 않으며, **솔트 적용 `PBKDF2-SHA256`(100,000회)** 토큰(`eerum_pin_token`)만 저장합니다. 기존 레거시 해시는 로그인 마이그레이션 및 재설정 시 즉시 삭제됩니다.
- **연속 실패 방어**:
  - 1~4회 실패: 실패 카운트 증가 및 시각적 진동 피드백.
  - 5회 연속 실패: 즉시 5분간 잠금 해제 입력 차단 (Cooldown Timestamp 기록).
  - 브라우저 재부팅 시에도 쿨다운 상태 유지.

### 3.3 생체 인증 (WebAuthn v2 / Biometrics)
- `PublicKeyCredential` API 사용, `authenticatorAttachment: 'platform'`, `userVerification: 'required'`.
- 시뮬레이션 우회나 `SecurityError` 통과 폴백 없이 실제 하드웨어 검증만 허용합니다.
- 암호화 금고 키 래핑은 `v2 WebAuthn PRF(HKDF)` 또는 IndexedDB(`eerum_device_enclave_v1`) 내 비추출 `AES-GCM` `CryptoKey`만 사용합니다.

---

## 4. 백엔드 및 엣지 REST API 명세 (Backend & Edge API)

`server.ts`(Node.js)와 `worker.ts`(Cloudflare Workers)는 동일한 API 규격을 준수합니다.

### 4.1 상태 점검
- `GET /api/health`
  - 응답: `{ "status": "ok", "service": "eerum", "architecture": "Local-First On-Device Vault", "storage": "sqlite" | "d1" }`

### 4.2 익명 피어 동기화 (Peer Sync)
- `GET /api/sync?id={syncId}` / `POST /api/sync`
  - `SYNC_ID_PATTERN`: `^[a-zA-Z0-9_-]{16,64}$` (신규 ID는 랜덤 24자 hex).
  - Node·Cloudflare Worker 양쪽 모두 레이트 리밋, `Cache-Control: no-store`, 저장 전 카드 객체 살균(`sanitizeWalletCardsForStorage`) 적용.
- `Worker` API CORS는 허용된 출처(`BASE_DOMAIN`, 동일 출처, 승인 프리뷰)로만 제한합니다.

### 4.3 공개 명함 조회 및 라우팅
- `GET /api/resolve?slug={slug}&domain={domain}`
  - 슬러그(`/card/:slug`) 또는 맞춤 도메인(`customDomain`)과 일치하는 명함 1건 반환.
- `GET /api/cards?slug={slug}` (또는 `?domain={domain}`)
  - 특정 명함 상세 조회. **쿼리 파라미터 없는 전체 열거 요청은 HTTP `400`으로 차단**합니다.
- `POST /api/cards`
  - 명함 등록 및 업데이트 (미디어 URL·외부 링크 살균 후 저장).

---

## 5. 데이터베이스 스키마 (Cloudflare D1 SQLite)

```sql
CREATE TABLE IF NOT EXISTS cards (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    custom_domain TEXT UNIQUE,
    owner_key TEXT,
    owner_email TEXT,
    creation_mode TEXT NOT NULL DEFAULT 'template' CHECK (creation_mode IN ('template', 'custom_html', 'photo')),
    theme TEXT NOT NULL DEFAULT 'pure_white',
    category TEXT NOT NULL DEFAULT '글로벌 네트워크',
    is_my_card INTEGER NOT NULL DEFAULT 0 CHECK (is_my_card IN (0, 1)),
    is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
    view_count INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    data TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS wallets (
    sync_id TEXT PRIMARY KEY,
    cards_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

---

## 6. PWA 및 성능 최적화 명세 (PWA & Performance)

### 6.1 캐싱 전략
- **정적 애셋 (JS, CSS, WOFF2, PNG)**:
  - Cache-Control: `public, max-age=31536000, immutable` (1년 장기 캐시).
- **HTML 문서 및 JSON 데이터**:
  - Cache-Control: `public, max-age=0, must-revalidate` (즉시 최신 상태 반영).
- **외부 폰트 (Google Fonts CDN)**:
  - Workbox `CacheFirst` 전략 (1년 만료, 최대 10개 엔트리).

### 6.2 번들 최적화 (Code Splitting)
- 초기 렌더링에 불필요한 고용량 라이브러리는 동적 `import()`로 지연 로딩:
  - `cardExporter.ts` (Canvas/PDF 변환 유틸리티): 인쇄 및 내보내기 모달 열람 시 로드.
  - `sanitizeHtml.ts` (DOMPurify): 커스텀 HTML 모드 진입 시 로드.
  - `AppModals.tsx` (설정, PIN, 동기화, 인쇄 모달 일체): 필요 시점에 비동기 로드.
- 초기 로드 번들 크기: **Gzip 기준 약 23KB 수준**으로 3G 네트워크에서도 서브세컨드 FCP 달성.

---

## 7. 로컬 백업 · 번들 이동성 · SSR SEO 명세

### 7.1 온디바이스 백업 파일 규격
- **자동 폴더 백업 (`src/utils/localFolderBackup.ts`)**: 사용자가 `File System Access API`로 지정한 폴더(예: `~/eerum-backup`)에 **`eerum-auto-backup.eerum`** 자동 기록. 브라우저 내부 IndexedDB 원본 폴더는 외부에서 직접 접근하지 않습니다.
- **수동 백업 (`src/utils/vaultBackup.ts`)**: **`eerum-vault-backup-YYYY-MM-DD.eerum`**(암호화) 또는 `.json`(일반) 내보내기/불러오기 지원.
- **워크스페이스 번들 (Phases 1~4 완료)**: `manifest.json` + 상대 경로 에셋(`assets/<hash>.<ext>`) + `SHA-256` 무결성 검증 + `.eerum-workspace.lock` 리스 락 + 원자적 쓰기(`assets/`·`data/` 선기록 → `manifest.json` 최종 커밋) + 선택형 패스프레이즈 AEAD 암호화(`AES-GCM 256`) + 명시적 충돌 해결(`양쪽 보관 / 병합 / 덮어쓰기 / 로컬 유지`). Tailscale 원격 연동(`sshfs` OS 마운트, `Tailscale Serve` 경량 HTTPS/WebDAV, `Syncthing`)은 동일 번들 포맷의 선택 확장으로 설계.

### 7.2 SSR SEO & Search Console 검증 (`server/seoHtml.ts`)
- **동적 크롤러 엔드포인트**: `server.ts`·`worker.ts` 모두 `/robots.txt` 및 `/sitemap.xml`(공개 명함 최대 **1,000건**, `Cache-Control: public, max-age=86400`) 제공.
- **상태 코드·인덱싱**: 없는 슬러그/경로는 HTTP `404` + `noindex, nofollow`, 비공개 앱 경로(`/vault`, `/scan`, `/my-card`, `/settings`)는 `200` + `noindex, nofollow`.
- **소셜·구조화 데이터**: `og:*` + `twitter:image:alt` 동기화, 공개 명함 `Person` JSON-LD `sameAs`에 정규화된 `website`·`linkedinUrl`·`instagramUrl`(중복 제거) 포함.
- **소유권 인증**: `index.html` `<head>`의 `google-site-verification` 메타 태그 등록 및 환경변수(`GOOGLE_SITE_VERIFICATION`) 중복 주입 방지 처리.

### 7.3 신뢰 경계 · 공급망/확장 프로그램 리스크 · 검증 (`scripts/test-workspace-bundle.ts`)
- **웹 호스팅 PWA 및 확장 프로그램 리스크**: 브라우저 확장 프로그램은 동일 출처 DOM과 복호화된 메모리에 접근할 수 있으므로, 공용 PC나 신뢰할 수 없는 확장 환경에서는 패스프레이즈 AEAD 암호화 번들을 사용하고 외부 CDN 동적 스크립트(`localOcr.ts`)는 추후 로컬 번들링/SRI 고정을 권장합니다.
- **향후 외부 API(BYOK 등) 연동 원칙**: 평문 API 키·OAuth 토큰은 번들에 절대 포함하지 않으며(`stripSecretsDeep`), 외부 서버로 데이터를 전송하기 전 반드시 전송 대상·범위 경고 및 명시적 사용자 동의를 거칩니다.
- **자동 시나리오 검증**: `npx tsx --test scripts/test-workspace-bundle.ts`로 시크릿 제거, 상대 경로 탈출 차단, `SHA-256` 변조 감지, 저장 중 USB 연결 끊김(이전 `manifest.json` 보존), 활성/만료/손상 `.lock` 보호 및 복구, AEAD 복호화 실패 차단, 다중 기기 충돌 해결을 검증합니다.
