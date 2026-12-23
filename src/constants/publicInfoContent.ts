export type PublicInfoRoute = 'about' | 'privacy' | 'terms' | 'licenses' | 'business';

export interface DirectoryLink {
  titleKo: string;
  titleEn: string;
  url: string;
  domain: string;
}

export interface FeatureHighlight {
  lead: string;
  detail: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface PolicySection {
  heading: string;
  paragraphs: string[];
}

export interface OpenSourceLicense {
  name: string;
  license: string;
  copyright: string;
  description: string;
  url?: string;
}

export interface LicenseRuleItem {
  lead: string;
  detail: string;
}

export interface BusinessInfoRow {
  key: 'entity' | 'registration' | 'ecommerce' | 'email';
  labelKo: string;
  labelEn: string;
  valueKo: string;
  valueEn: string;
  mono?: boolean;
  tabular?: boolean;
  href?: string;
}

export const NET_TO_DOT_ABSTRACT_URL = 'https://nettodot.org/pages/chapter01/abstract';
export const NET_TO_DOT_HOME_URL = 'https://nettodot.org';
export const CONTACT_EMAIL = 'dot@nettodot.org';
export const BUSINESS_CONTACT_EMAIL = 'master@goguma.app';

export const CORE_FEATURES_KO: FeatureHighlight[] = [
  {
    lead: '무가입 즉시 생성',
    detail: '이메일이나 비밀번호 없이 접속 즉시 디지털 명함 제작',
  },
  {
    lead: '3-in-1 하이브리드 명함',
    detail: '미니멀 타이포그래피, 실물 명함 양면 스캔, 커스텀 HTML/Tailwind 명함 지원',
  },
  {
    lead: '온디바이스 보안',
    detail: '4자리 PIN 및 WebAuthn 생체인증 기반 로컬 암호화 보관함',
  },
  {
    lead: '오프라인·실물 연계',
    detail: '오프라인 QR 코드, .vcf 연락처 저장, 재단선 포함 벡터 인쇄 시트 및 암호화 백업',
  },
];

export const CORE_FEATURES_EN: FeatureHighlight[] = [
  {
    lead: 'Instant Creation, No Sign-Up',
    detail: 'Create and share digital business cards immediately without email or passwords',
  },
  {
    lead: '3-in-1 Hybrid Format',
    detail: 'Minimal typography presets, dual-sided physical card scan, and custom HTML/Tailwind cards',
  },
  {
    lead: 'On-Device Security',
    detail: 'Local encrypted vault secured with a 4-digit PIN and WebAuthn biometrics',
  },
  {
    lead: 'Offline & Physical Ready',
    detail: 'Offline QR passes, .vcf vCard export, 300 DPI print sheets with crop marks, and encrypted backups',
  },
];

export const DEVELOPED_APPS: DirectoryLink[] = [
  {
    titleKo: 'K-Design.md',
    titleEn: 'K-Design.md',
    url: 'https://kdesign.koreancenter.net',
    domain: 'kdesign.koreancenter.net',
  },
  {
    titleKo: 'AI Podium',
    titleEn: 'AI Podium',
    url: 'https://aipodium.net',
    domain: 'aipodium.net',
  },
  {
    titleKo: 'AI 앱 기획',
    titleEn: 'AI App Planning',
    url: 'https://goguma.app',
    domain: 'goguma.app',
  },
  {
    titleKo: 'AI 슬라이드',
    titleEn: 'AI Slide',
    url: 'https://vibeslide.goguma.app',
    domain: 'vibeslide.goguma.app',
  },
  {
    titleKo: 'AI 자산관리',
    titleEn: 'AI Vault',
    url: 'https://vibevault.goguma.app',
    domain: 'vibevault.goguma.app',
  },
  {
    titleKo: 'AI 일정관리',
    titleEn: 'AI Calendar',
    url: 'https://vibecalendar.goguma.app',
    domain: 'vibecalendar.goguma.app',
  },
];

export const RELATED_NETWORK_SITES: DirectoryLink[] = [
  {
    titleKo: 'Net-to-Dot Movement',
    titleEn: 'Net-to-Dot Movement',
    url: 'https://nettodot.org',
    domain: 'nettodot.org',
  },
  {
    titleKo: '한국센터글로벌네트워크',
    titleEn: 'Korean Center Global Network',
    url: 'https://koreancenter.net',
    domain: 'koreancenter.net',
  },
  {
    titleKo: 'Global K-Edu Community',
    titleEn: 'Global K-Edu Community',
    url: 'https://kedu.koreancenter.net',
    domain: 'kedu.koreancenter.net',
  },
  {
    titleKo: '인도네시아센터',
    titleEn: 'Indonesia Center',
    url: 'https://indonesiacenter.net',
    domain: 'indonesiacenter.net',
  },
  {
    titleKo: '인도네시아 창업지원센터',
    titleEn: 'Indonesia Startup & Visa Center',
    url: 'https://visas.indonesiacenter.net',
    domain: 'visas.indonesiacenter.net',
  },
  {
    titleKo: '인도네시아 언어 연수',
    titleEn: 'Indonesia BIPA Language Program',
    url: 'https://bipa.indonesiacenter.net',
    domain: 'bipa.indonesiacenter.net',
  },
  {
    titleKo: '인도네시아 기업 연수',
    titleEn: 'Indonesia Corporate Retreat',
    url: 'https://retreat.indonesiacenter.net',
    domain: 'retreat.indonesiacenter.net',
  },
];

export const ABOUT_FAQS_KO: FaqItem[] = [
  {
    question: '회원가입이나 별도 앱 설치 없이 바로 명함을 만들 수 있나요?',
    answer:
      '네. 이메일 가입이나 비밀번호 설정 없이 브라우저에서 바로 로컬 계정을 만들어 명함을 제작할 수 있으며, 원할 때 홈 화면에 PWA 앱으로 설치해 오프라인에서도 사용할 수 있습니다.',
  },
  {
    question: '내 명함과 연락처 보관함 데이터는 어디에 저장되나요?',
    answer:
      '개인 보관함과 메모·실물 명함 사진은 중앙 서버가 아닌 사용자 기기의 브라우저 저장소에 보관됩니다. 4자리 PIN이나 기기 생체인증(Face ID·지문)으로 로컬 잠금을 설정할 수 있고, 공개 URL로 공유하기로 선택한 명함만 고유 링크로 열립니다.',
  },
  {
    question: '종이 명함이나 인쇄용 파일로도 활용할 수 있나요?',
    answer:
      '가능합니다. 실물 명함 앞뒷면을 촬영·스캔해 보관할 수 있고, 제작한 디지털 명함을 재단선(Crop Marks)이 포함된 300 DPI 인쇄용 PDF, 연락처(.vcf), 독립형 단일 HTML 파일로 내보낼 수 있습니다.',
  },
  {
    question: '기기를 바꾸면 보관함에 저장된 명함은 어떻게 옮기나요?',
    answer:
      '설정 메뉴의 암호화 백업(.eerum) 내보내기·복원 또는 기기 간 직접 동기화(P2P Sync)를 이용해 새 기기로 보관함 전체를 안전하게 이전할 수 있습니다.',
  },
];

export const ABOUT_FAQS_EN: FaqItem[] = [
  {
    question: 'Can I create a digital business card without signing up?',
    answer:
      'Yes. You can create a local profile in your browser immediately with no email or password required, and optionally install eerum to your home screen as an offline-ready PWA.',
  },
  {
    question: 'Where are my personal cards and saved contacts stored?',
    answer:
      'Your vault, meeting notes, and scanned card images remain on your own device in browser storage rather than a central user database. You can add a 4-digit PIN and WebAuthn biometrics, and only cards you publish with a custom link are resolvable via URL.',
  },
  {
    question: 'Does eerum support physical cards and print export?',
    answer:
      'Yes. You can scan both sides of physical business cards into your archive, or export your digital card as a 300 DPI print-ready PDF with crop marks, a standard vCard (.vcf), or a self-contained offline HTML file.',
  },
  {
    question: 'How do I transfer my vault to another phone or laptop?',
    answer:
      'Use encrypted backup files (.eerum) or encrypted device-to-device P2P sync from Settings to move your full card archive cleanly between devices.',
  },
];

export const PRIVACY_SECTIONS_KO: PolicySection[] = [
  {
    heading: '1. 처리하는 개인정보 항목 및 보관 방식',
    paragraphs: [
      '작성 항목: 성명(한글/영문), 소속 기관, 직함, 연락처(휴대폰, WhatsApp), 이메일, 웹사이트 URL, 주소, 프로필 이미지 등 명함에 입력된 모든 항목.',
      '저장 위치: 사용자의 단말기 내 브라우저 저장소(Web Storage / IndexedDB).',
      '보안 검증: 4자리 PIN 설정 시, 평문 비밀번호가 아닌 단말기 내 Web Crypto API 기반 SHA-256 단방향 해시값만 저장됩니다.',
    ],
  },
  {
    heading: '2. 개인정보의 보유 및 파기',
    paragraphs: [
      '사용자가 작성한 데이터는 브라우저 저장소를 비우거나 설정 메뉴의 [로컬 데이터 초기화] 기능을 직접 실행하기 전까지 이용자의 기기에 안전하게 보존됩니다. [로컬 데이터 초기화] 실행 시 단말기 내 모든 레코드가 즉시 영구 파기됩니다.',
    ],
  },
  {
    heading: '3. 제3자 제공 및 외부 추적 도구 부존재',
    paragraphs: [
      '이룸(eerum)은 구글 애널리틱스, 메타 픽셀 등 일체의 제3자 마케팅 트래커나 사용자 행동 추적 스크립트를 탑재하지 않습니다. 이용자의 활동은 온전히 비공개 상태로 유지됩니다.',
    ],
  },
  {
    heading: '4. 이용자의 권리와 데이터 내보내기',
    paragraphs: [
      '이용자는 언제든지 본인이 제작한 명함과 보관함 데이터를 vCard(.vcf), 암호화 백업(.eerum / JSON), 단일 파일 오프라인 HTML, 인쇄용 고해상도 PDF 형태로 즉시 내보낼 수 있으며, 데이터에 대한 완전한 소유권을 갖습니다.',
    ],
  },
];

export const PRIVACY_SECTIONS_EN: PolicySection[] = [
  {
    heading: '1. Data Handled & Storage Location',
    paragraphs: [
      'Card Content: All details you enter including names, organization, job title, phone/WhatsApp, email, website URL, address, and custom images.',
      "Storage Location: Your device's browser storage (Web Storage / IndexedDB).",
      'Security Verification: When a 4-digit PIN is set, only a one-way SHA-256 hash computed locally via Web Crypto API is stored—never your plaintext PIN.',
    ],
  },
  {
    heading: '2. Retention & Deletion',
    paragraphs: [
      'Your data remains safely on your device until you clear browser storage or run [Reset Local Data] from Settings. Running [Reset Local Data] permanently erases all local records immediately.',
    ],
  },
  {
    heading: '3. Zero Third-Party Sharing or Tracking',
    paragraphs: [
      'eerum contains no third-party marketing trackers, analytics scripts, or behavioral telemetry such as Google Analytics or Meta Pixel. Your activity stays strictly private.',
    ],
  },
  {
    heading: '4. Your Rights & Data Portability',
    paragraphs: [
      'You retain full ownership of your data and may export your cards at any time as vCard (.vcf), encrypted .eerum / JSON backups, standalone offline HTML, or 300 DPI print-ready PDF.',
    ],
  },
];

export const TERMS_SECTIONS_KO: PolicySection[] = [
  {
    heading: '제1조 (목적)',
    paragraphs: [
      '본 약관은 디지털 명함 서비스 이룸(이하 "이룸")이 제공하는 로컬 퍼스트 기반 디지털 명함 제작, 관리 및 공유 플랫폼의 이용 조건과 권리·의무를 규정함을 목적으로 합니다.',
    ],
  },
  {
    heading: '제2조 (회원가입 없는 로컬 아키텍처)',
    paragraphs: [
      '이룸은 복잡한 계정 가입 및 로그인 절차 없이 모든 기능이 이용자의 브라우저 내에서 즉시 동작하도록 설계되었습니다. 이용자는 본인의 단말기 환경에서 자유롭게 명함을 생성하고 관리할 수 있습니다.',
    ],
  },
  {
    heading: '제3조 (이용자의 데이터 보관 책임)',
    paragraphs: [
      '이룸은 중앙 서버에 개인 데이터를 보관하지 않으므로, 브라우저 데이터 초기화나 단말기 교체 시 데이터 유실에 대비하여 정기적인 [백업 내보내기] 또는 [기기 동기화] 기능을 활용하시기를 권장합니다.',
    ],
  },
  {
    heading: '제4조 (지적재산권 및 출력물 권리)',
    paragraphs: [
      '이용자가 입력하여 생성한 명함 콘텐츠 및 인쇄용 PDF 출력물의 저작권은 전적으로 이용자 본인에게 귀속됩니다. 이룸은 이용자의 명함 콘텐츠에 대해 어떠한 소유권이나 상업적 권리도 주장하지 않습니다.',
    ],
  },
  {
    heading: '제5조 (면책 조항)',
    paragraphs: [
      '이룸은 이용자가 입력한 정보의 정확성이나 이용자 간의 거래 및 명함 교환으로 인해 발생하는 법적 분쟁에 대해 책임을 지지 않습니다.',
    ],
  },
];

export const TERMS_SECTIONS_EN: PolicySection[] = [
  {
    heading: 'Article 1 (Purpose)',
    paragraphs: [
      'These Terms govern the conditions, rights, and obligations for using the local-first digital business card creation, management, and sharing service provided by eerum ("eerum").',
    ],
  },
  {
    heading: 'Article 2 (No-Registration Local Architecture)',
    paragraphs: [
      'eerum is designed to run immediately within your browser without cloud sign-up or external login. You may freely create and manage business cards directly on your own device.',
    ],
  },
  {
    heading: 'Article 3 (User Backup Responsibility)',
    paragraphs: [
      'Because eerum stores no personal data on central servers, we recommend creating periodic [Export / Backup] archives or using [Device P2P Sync] to prevent loss from browser resets or device replacement.',
    ],
  },
  {
    heading: 'Article 4 (Intellectual Property)',
    paragraphs: [
      'All copyright and ownership of card content and printable PDF outputs you create belong exclusively to you. eerum claims no ownership or commercial rights over your card content.',
    ],
  },
  {
    heading: 'Article 5 (Disclaimer)',
    paragraphs: [
      'eerum is not responsible for the accuracy of information entered by users or any disputes arising from transactions or card exchanges between users.',
    ],
  },
];

export const LICENSE_COPYRIGHT_LINE = 'Copyright (c) 2026 Korean Center. All rights reserved.';

export const LICENSE_INTRO_KO =
  '본 소프트웨어는 개인 및 공익·비영리 단체의 가치 있는 활동을 지원하기 위해 개발되었으며, 아래의 명시된 조건 하에서만 사용이 허가됩니다.';
export const LICENSE_INTRO_EN =
  'This software was developed to support personal and non-profit / public-interest endeavors and is licensed solely under the conditions below.';

export const LICENSE_PERMITTED_KO: LicenseRuleItem[] = [
  {
    lead: '개인적 사용',
    detail: '개인의 비영리 목적 명함 생성, 보관 및 단말기 내 자유로운 활용',
  },
  {
    lead: '비영리 단체 사용',
    detail: '공익 법인, 사회적 단체, 학술·교육 기관 등의 고유 공익 활동 내부 무료 사용',
  },
];

export const LICENSE_PERMITTED_EN: LicenseRuleItem[] = [
  {
    lead: 'Personal Use',
    detail: 'Creating, storing, and sharing personal non-commercial business cards on your device.',
  },
  {
    lead: 'Non-Profit Organizations',
    detail: 'Free internal use for public-interest foundations, social groups, and academic/educational institutions.',
  },
];

export const LICENSE_PROHIBITED_KO: LicenseRuleItem[] = [
  {
    lead: '재배포 금지',
    detail: '소스 코드 또는 빌드 산출물의 무단 제3자 배포, 대여, 미러링 금지',
  },
  {
    lead: '가공 및 변형 금지',
    detail: '소스 임의 수정, 리브랜딩, 파생 및 2차 저작물 배포 금지',
  },
  {
    lead: '판매 및 영리 목적 금지',
    detail: '유료 판매, 상업용 솔루션 번들링, 일체의 상업적 영업 행위 금지',
  },
];

export const LICENSE_PROHIBITED_EN: LicenseRuleItem[] = [
  {
    lead: 'No Redistribution',
    detail: 'Unauthorized third-party distribution, rental, or mirroring of source code or builds.',
  },
  {
    lead: 'No Modification / Rebranding',
    detail: 'Altering source code, rebranding, or distributing derivative works.',
  },
  {
    lead: 'No Commercial Sale',
    detail: 'Paid sales, bundling into commercial products, or commercial operation.',
  },
];

export const LICENSE_WARRANTY_KO =
  '보증의 부인 (Disclaimer of Warranty): 본 소프트웨어는 상품성 및 특정 목적 적합성을 포함하여 어떠한 명시적·묵시적 보증 없이 "있는 그대로(AS IS)" 제공되며, 저작권자는 사용으로 인한 손해에 대해 책임을 지지 않습니다. (상세 라이선스 전문은 루트 LICENSE 파일 참조)';
export const LICENSE_WARRANTY_EN =
  'Disclaimer of Warranty: This software is provided "AS IS" without warranty of any kind, express or implied, including merchantability or fitness for a particular purpose. The copyright holder shall not be liable for any damages arising from its use.';

export const OPEN_SOURCE_LICENSES: OpenSourceLicense[] = [
  {
    name: 'React & React DOM',
    license: 'MIT',
    copyright: 'Copyright (c) Meta Platforms, Inc. and affiliates.',
    description: 'A declarative, efficient, and flexible JavaScript library for building user interfaces.',
    url: 'https://react.dev',
  },
  {
    name: 'Tailwind CSS',
    license: 'MIT',
    copyright: 'Copyright (c) Tailwind Labs, Inc.',
    description: 'A utility-first CSS framework for rapid and modular UI development.',
    url: 'https://tailwindcss.com',
  },
  {
    name: 'Lucide React',
    license: 'ISC',
    copyright: 'Copyright (c) Lucide Contributors / Cole Bemis',
    description: 'Beautiful, clean, and consistent iconography component collection.',
    url: 'https://lucide.dev',
  },
  {
    name: 'Framer Motion',
    license: 'MIT',
    copyright: 'Copyright (c) 2018 Framer B.V.',
    description: 'A production-ready motion library for interactive React animations and gestures.',
    url: 'https://www.framer.com/motion',
  },
  {
    name: 'DOMPurify',
    license: 'Apache-2.0 / MPL-2.0',
    copyright: 'Copyright (c) 2024 Dr.-Ing. Mario Heiderich, Cure53',
    description: 'DOM-only, super-fast, ultra-tolerant XSS sanitizer for HTML and SVG.',
    url: 'https://github.com/cure53/DOMPurify',
  },
  {
    name: 'QRCode',
    license: 'MIT',
    copyright: 'Copyright (c) 2012 Ryan Day',
    description: 'High-performance offline QR code 2D matrix barcode generator.',
    url: 'https://github.com/soldair/node-qrcode',
  },
  {
    name: 'Vite & Express',
    license: 'MIT',
    copyright: 'Vite: Copyright (c) 2019-present Yuxi (Evan) You and Vite contributors / Express: Copyright (c) StrongLoop, Inc.',
    description: 'Next-generation modern web tooling and minimal, flexible Node.js web server.',
    url: 'https://vite.dev',
  },
];

export const BUSINESS_INFO_ROWS: BusinessInfoRow[] = [
  {
    key: 'entity',
    labelKo: '운영사',
    labelEn: 'Entity',
    valueKo: '한국센터글로벌네트워크 지식관리실',
    valueEn: 'Korea Center Global Network · Knowledge Management Office',
  },
  {
    key: 'registration',
    labelKo: '사업자등록번호',
    labelEn: 'Business Registration No.',
    valueKo: '141-82-83410',
    valueEn: '141-82-83410',
    mono: true,
    tabular: true,
  },
  {
    key: 'ecommerce',
    labelKo: '통신판매업신고번호',
    labelEn: 'E-Commerce Registration No.',
    valueKo: '제2025-부천원미-1090호',
    valueEn: '제2025-부천원미-1090호',
    mono: true,
    tabular: true,
  },
  {
    key: 'email',
    labelKo: '문의',
    labelEn: 'Contact Email',
    valueKo: BUSINESS_CONTACT_EMAIL,
    valueEn: BUSINESS_CONTACT_EMAIL,
    mono: true,
    href: `mailto:${BUSINESS_CONTACT_EMAIL}`,
  },
];

export const PUBLIC_INFO_SEO_META: Record<
  PublicInfoRoute,
  {
    titleKo: string;
    descriptionKo: string;
    titleEn: string;
    descriptionEn: string;
    breadcrumbKo: string;
    breadcrumbEn: string;
  }
> = {
  about: {
    titleKo: '서비스 소개 · 이용 가이드 — eerum 이룸',
    descriptionKo:
      '가입 없이 만드는 온디바이스 디지털 명함 이룸(eerum)의 Net to Dot 철학, 3-in-1 명함 기능, PIN·생체인증 보관함, 오프라인 QR·NFC·300 DPI 인쇄 가이드를 확인하세요.',
    titleEn: 'About & Guide — eerum',
    descriptionEn:
      'Learn about eerum’s Net to Dot local-first philosophy, 3-in-1 digital business cards, on-device PIN and biometric vault, offline QR/NFC sharing, and 300 DPI print export.',
    breadcrumbKo: '서비스 소개 · 가이드',
    breadcrumbEn: 'About & Guide',
  },
  privacy: {
    titleKo: '개인정보처리방침 — eerum 이룸',
    descriptionKo:
      '이룸(eerum)의 로컬 퍼스트 개인정보처리방침입니다. 중앙 서버 저장이나 제3자 추적 쿠키 없이 사용자 기기 내부에만 명함과 보관함 데이터를 안전하게 보관합니다.',
    titleEn: 'Privacy Policy — eerum',
    descriptionEn:
      'Read eerum’s local-first privacy policy. No central personal database and zero tracking cookies—your cards and vault remain stored directly on your device.',
    breadcrumbKo: '개인정보처리방침',
    breadcrumbEn: 'Privacy Policy',
  },
  terms: {
    titleKo: '서비스 이용약관 — eerum 이룸',
    descriptionKo:
      '이룸(eerum) 디지털 명함 플랫폼의 서비스 이용약관과 로컬 퍼스트 이용 조건, 지적재산권 및 면책 사항을 안내합니다.',
    titleEn: 'Terms of Service — eerum',
    descriptionEn:
      'Review eerum’s Terms of Service for the local-first digital business card platform.',
    breadcrumbKo: '이용약관',
    breadcrumbEn: 'Terms of Service',
  },
  licenses: {
    titleKo: '라이선스 · 오픈소스 고지 — eerum 이룸',
    descriptionKo:
      '이룸(eerum) 소프트웨어 사용 라이선스 정책 및 포함된 타사 오픈소스 컴포넌트의 저작권과 라이선스 고지 사항을 확인하세요.',
    titleEn: 'License & Open Source Notices — eerum',
    descriptionEn:
      'Review the eerum software license terms and third-party open-source library notices.',
    breadcrumbKo: '라이선스 · 오픈소스',
    breadcrumbEn: 'Licenses',
  },
  business: {
    titleKo: '사업자 정보 — eerum 이룸',
    descriptionKo:
      '이룸(eerum) 디지털 명함 플랫폼의 운영 주체(한국센터글로벌네트워크 지식관리실)와 전자상거래법상 사업자 고지 사항을 안내합니다.',
    titleEn: 'Business Information — eerum',
    descriptionEn:
      'View statutory operator and e-commerce registration disclosures for eerum.',
    breadcrumbKo: '사업자 정보',
    breadcrumbEn: 'Business Info',
  },
};
