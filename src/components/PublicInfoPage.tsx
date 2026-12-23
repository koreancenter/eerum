import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Eye,
  Globe,
  Mail,
} from 'lucide-react';
import { useLocale } from '../hooks/useLocale';
import {
  ABOUT_FAQS_EN,
  ABOUT_FAQS_KO,
  BUSINESS_INFO_ROWS,
  CONTACT_EMAIL,
  CORE_FEATURES_EN,
  CORE_FEATURES_KO,
  DEVELOPED_APPS,
  LICENSE_COPYRIGHT_LINE,
  LICENSE_INTRO_EN,
  LICENSE_INTRO_KO,
  LICENSE_PERMITTED_EN,
  LICENSE_PERMITTED_KO,
  LICENSE_PROHIBITED_EN,
  LICENSE_PROHIBITED_KO,
  LICENSE_WARRANTY_EN,
  LICENSE_WARRANTY_KO,
  NET_TO_DOT_ABSTRACT_URL,
  NET_TO_DOT_HOME_URL,
  OPEN_SOURCE_LICENSES,
  PRIVACY_SECTIONS_EN,
  PRIVACY_SECTIONS_KO,
  RELATED_NETWORK_SITES,
  TERMS_SECTIONS_EN,
  TERMS_SECTIONS_KO,
  type PublicInfoRoute,
} from '../constants/publicInfoContent';

export interface PublicInfoPageProps {
  doc: PublicInfoRoute;
  onNavigate: (path: string) => void;
  onStartApp: () => void;
  onExploreSample: () => void;
  onShowToast?: (msg: string) => void;
}

export const PublicInfoPage: React.FC<PublicInfoPageProps> = ({
  doc,
  onNavigate,
  onStartApp,
  onExploreSample,
  onShowToast,
}) => {
  const { isEn, t } = useLocale();
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onNavigate(path);
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setCopiedEmail(true);
      onShowToast?.(
        isEn
          ? 'Email address (dot@nettodot.org) copied.'
          : '이메일 주소(dot@nettodot.org)가 복사되었습니다.'
      );
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      onShowToast?.(
        isEn ? 'Failed to copy email address.' : '이메일 주소 복사에 실패했습니다.'
      );
    }
  };

  const navItems: Array<{ route: PublicInfoRoute; href: string; label: string }> = [
    {
      route: 'about',
      href: '/about',
      label: isEn ? 'About & Guide' : '서비스 소개',
    },
    {
      route: 'privacy',
      href: '/privacy',
      label: isEn ? 'Privacy' : '개인정보처리방침',
    },
    {
      route: 'terms',
      href: '/terms',
      label: isEn ? 'Terms' : '이용약관',
    },
    {
      route: 'licenses',
      href: '/licenses',
      label: isEn ? 'Licenses' : '라이선스 · 오픈소스',
    },
    {
      route: 'business',
      href: '/business',
      label: isEn ? 'Business Info' : '사업자 정보',
    },
  ];

  const coreFeatures = isEn ? CORE_FEATURES_EN : CORE_FEATURES_KO;
  const faqs = isEn ? ABOUT_FAQS_EN : ABOUT_FAQS_KO;
  const privacySections = isEn ? PRIVACY_SECTIONS_EN : PRIVACY_SECTIONS_KO;
  const termsSections = isEn ? TERMS_SECTIONS_EN : TERMS_SECTIONS_KO;
  const permittedRules = isEn ? LICENSE_PERMITTED_EN : LICENSE_PERMITTED_KO;
  const prohibitedRules = isEn ? LICENSE_PROHIBITED_EN : LICENSE_PROHIBITED_KO;

  return (
    <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 text-left animate-in fade-in duration-200">
      {/* Top Breadcrumb & Document Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[var(--app-border)]">
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, '/')}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-2 -ml-2 rounded-lg text-xs font-medium text-[var(--app-text-muted)] hover:text-[var(--app-text)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span>{isEn ? 'Back to Home' : '홈으로 돌아가기'}</span>
        </a>

        <nav
          aria-label={isEn ? 'Public information pages' : '공개 안내 문서 이동'}
          className="flex items-center gap-1 sm:gap-2 overflow-x-auto"
        >
          {navItems.map((item) => {
            const isActive = doc === item.route;
            return (
              <a
                key={item.route}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                onClick={(e) => handleLinkClick(e, item.href)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)] ${
                  isActive
                    ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)] font-semibold'
                    : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>
      </div>

      {doc === 'about' && (
        <article className="pt-8 sm:pt-10 space-y-12">
          {/* Hero Proposition */}
          <header className="space-y-4">
            <p className="text-xs text-[var(--app-text-muted)] tracking-wide">
              eerum 이룸 <span aria-hidden="true">·</span> Net to Dot Movement
            </p>
            <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-[var(--app-text)] leading-[1.2] break-keep text-balance max-w-2xl">
              {isEn
                ? 'On-device digital business cards without servers or tracking'
                : '서버에 남지 않는 온디바이스 디지털 명함과 보관함'}
            </h1>
            <p className="text-sm sm:text-base text-[var(--app-text-muted)] leading-[1.7] max-w-2xl break-keep">
              {isEn
                ? 'eerum lets individuals and teams create, exchange, and safeguard business cards directly in the browser—supporting offline QR passes, Web NFC, 300 DPI print sheets, and local PIN/biometric encryption.'
                : '이룸(eerum)은 회원가입이나 중앙 서버 저장 없이 브라우저에서 바로 디지털 명함을 만들고, 오프라인 QR·NFC·인쇄용 PDF로 연결하며, PIN 및 생체인증으로 기기 내부에 안전하게 보관할 수 있는 로컬 퍼스트 명함 플랫폼입니다.'}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onStartApp}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[var(--app-accent)] hover:opacity-90 text-[var(--app-accent-fg)] text-xs sm:text-[13px] font-semibold transition-opacity cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              >
                {isEn ? 'Create Your Card Now' : '지금 내 명함 만들기'}
              </button>
              <button
                type="button"
                onClick={onExploreSample}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[var(--app-surface)] hover:bg-[var(--app-surface-subtle)] border border-[var(--app-border)] text-[var(--app-text)] text-xs sm:text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              >
                <Eye className="w-3.5 h-3.5 text-[var(--app-text-muted)] shrink-0" />
                <span>{t.welcome.exploreSample}</span>
              </button>
            </div>
          </header>

          {/* 01. Capabilities */}
          <section aria-labelledby="public-about-features" className="pt-8 border-t border-[var(--app-border)] space-y-6">
            <div className="space-y-1.5">
              <h2
                id="public-about-features"
                className="text-lg sm:text-xl font-semibold text-[var(--app-text)] tracking-tight"
              >
                {isEn ? '01. Core Capabilities' : '01. 주요 기능 안내'}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--app-text-muted)]">
                {isEn
                  ? 'Built for both everyday digital sharing and archival physical card workflows.'
                  : '일상적인 모바일 명함 교환부터 실물 명함 스캔·고해상도 인쇄까지 기기 안에서 완결됩니다.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {coreFeatures.map((item, idx) => (
                <div
                  key={item.lead}
                  className="p-5 rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] space-y-2"
                >
                  <p className="text-xs font-mono tabular-nums text-[var(--app-text-muted)]">
                    0{idx + 1}
                  </p>
                  <h3 className="text-sm sm:text-base font-semibold text-[var(--app-text)]">
                    {item.lead}
                  </h3>
                  <p className="text-xs sm:text-[13px] text-[var(--app-text-muted)] leading-relaxed break-keep">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* 02. Philosophy */}
          <section aria-labelledby="public-about-philosophy" className="pt-8 border-t border-[var(--app-border)] space-y-4">
            <h2
              id="public-about-philosophy"
              className="text-lg sm:text-xl font-semibold text-[var(--app-text)] tracking-tight"
            >
              {isEn ? '02. Philosophy — Net to Dot Movement' : '02. 철학 — 거대한 그물(Net)에서 독립된 점(Dot)으로'}
            </h2>
            <p className="text-sm text-[var(--app-text-muted)] leading-[1.8] max-w-3xl break-keep">
              {isEn
                ? 'eerum is a practical expression of the Net to Dot Movement—stepping away from centralized platform lock-in and passive tracking so individuals reclaim full ownership of their data and treat digital tools actively. By avoiding unnecessary cloud round-trips and persistent analytics, your identity stays private on your own device.'
                : 'eerum은 거대 플랫폼이 장악한 중앙 네트워크(Net)의 데이터 종속과 일방향적 감시에서 벗어나, 사용자 스스로 데이터의 주권을 되찾고 디지털 기기를 능동적 도구로 다루는 Net to Dot Movement의 실천적 결과물입니다. 불필요한 클라우드 서버 왕복과 상시 트래킹을 배제해 개인정보를 온전히 기기 안에 보호하고, 지속 가능한 가벼운 디지털 생태계를 지향합니다.'}
            </p>
            <p className="text-sm text-[var(--app-text-muted)] leading-[1.8] max-w-3xl break-keep">
              {isEn
                ? 'A business card is the most personal first impression we hand to someone. We wanted those connections free from central databases and subscription walls.'
                : '명함은 누군가에게 나를 건네는 가장 사적인 첫인상입니다. 그 기록이 중앙 서버의 데이터베이스에 쌓이거나 구독료에 묶이지 않기를 바랐습니다. 기기 안의 작은 점(Dot)으로 온전히 작동하며, 당신의 연결이 오직 당신의 통제 아래 머물도록 설계했습니다.'}
            </p>
            <p className="text-xs font-mono tracking-wide text-[var(--app-text-muted)]">
              somedot — A dot somewhere on Earth
            </p>
            <div className="pt-1">
              <a
                href={NET_TO_DOT_ABSTRACT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-medium text-[var(--app-text)] underline underline-offset-4 decoration-[var(--app-border)] hover:decoration-[var(--app-text)] transition-colors"
              >
                <span>
                  {isEn ? 'Read Net to Dot Manifesto Abstract' : 'Net to Dot 선언문 초록 읽기'}
                </span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            </div>
          </section>

          {/* 03. Frequently Asked Questions */}
          <section aria-labelledby="public-about-faq" className="pt-8 border-t border-[var(--app-border)] space-y-4">
            <h2
              id="public-about-faq"
              className="text-lg sm:text-xl font-semibold text-[var(--app-text)] tracking-tight"
            >
              {isEn ? '03. Frequently Asked Questions' : '03. 자주 묻는 질문'}
            </h2>

            <div className="divide-y divide-[var(--app-border)] rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] overflow-hidden">
              {faqs.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={faq.question} className="px-5 py-4">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 text-left cursor-pointer min-h-[36px]"
                    >
                      <span className="text-xs sm:text-sm font-semibold text-[var(--app-text)] leading-snug break-keep">
                        {faq.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[var(--app-text-muted)] shrink-0 transition-transform duration-150 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2.5 text-xs sm:text-[13px] text-[var(--app-text-muted)] leading-relaxed break-keep">
                        {faq.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* 04. Ecosystem & Contact */}
          <section aria-labelledby="public-about-ecosystem" className="pt-8 border-t border-[var(--app-border)] space-y-6">
            <h2
              id="public-about-ecosystem"
              className="text-lg sm:text-xl font-semibold text-[var(--app-text)] tracking-tight"
            >
              {isEn ? '04. Network & Contact' : '04. 관련 네트워크 및 문의'}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-3">
                <h3 className="text-xs font-medium text-[var(--app-text-muted)]">
                  {isEn ? 'Developed Apps' : '개발 앱'}
                </h3>
                <div className="divide-y divide-[var(--app-border)] border-t border-b border-[var(--app-border)]">
                  {DEVELOPED_APPS.map((item) => (
                    <a
                      key={item.url}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center justify-between gap-3 py-2.5 text-left transition-colors hover:text-[var(--app-text)]"
                    >
                      <span className="text-xs sm:text-[13px] font-medium text-[var(--app-text)] truncate">
                        {isEn ? item.titleEn : item.titleKo}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--app-text-muted)] group-hover:text-[var(--app-text)] shrink-0">
                        <span>{item.domain}</span>
                        <ExternalLink className="w-3 h-3 opacity-60 group-hover:opacity-100 shrink-0" />
                      </span>
                    </a>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-medium text-[var(--app-text-muted)]">
                  {isEn ? 'Related Network Sites' : '관련 사이트'}
                </h3>
                <div className="divide-y divide-[var(--app-border)] border-t border-b border-[var(--app-border)]">
                  {RELATED_NETWORK_SITES.map((item) => (
                    <a
                      key={item.url}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center justify-between gap-3 py-2.5 text-left transition-colors hover:text-[var(--app-text)]"
                    >
                      <span className="text-xs sm:text-[13px] font-medium text-[var(--app-text)] truncate">
                        {isEn ? item.titleEn : item.titleKo}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--app-text-muted)] group-hover:text-[var(--app-text)] shrink-0">
                        <span>{item.domain}</span>
                        <ExternalLink className="w-3 h-3 opacity-60 group-hover:opacity-100 shrink-0" />
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            </div>

            <div className="divide-y divide-[var(--app-border)] rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] overflow-hidden">
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Mail className="w-4 h-4 text-[var(--app-text-muted)] shrink-0" />
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="text-xs sm:text-[13px] font-mono text-[var(--app-text)] hover:underline underline-offset-4 truncate"
                  >
                    {CONTACT_EMAIL}
                  </a>
                </div>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[var(--app-surface-subtle)] hover:bg-[var(--app-highlight)] hover:text-[var(--app-highlight-fg)] border border-[var(--app-border)] text-[var(--app-text)] text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors whitespace-nowrap"
                >
                  {copiedEmail ? (
                    <>
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>{isEn ? 'Copied' : '복사됨'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span>{isEn ? 'Copy' : '복사'}</span>
                    </>
                  )}
                </button>
              </div>

              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Globe className="w-4 h-4 text-[var(--app-text-muted)] shrink-0" />
                  <a
                    href={NET_TO_DOT_HOME_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs sm:text-[13px] font-mono text-[var(--app-text)] hover:underline underline-offset-4 truncate"
                  >
                    nettodot.org
                  </a>
                </div>
                <a
                  href={NET_TO_DOT_HOME_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[var(--app-surface-subtle)] hover:bg-[var(--app-highlight)] hover:text-[var(--app-highlight-fg)] border border-[var(--app-border)] text-[var(--app-text)] text-xs font-medium inline-flex items-center gap-1 shrink-0 transition-colors whitespace-nowrap"
                >
                  <span>{isEn ? 'Visit' : '방문'}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>
            </div>
          </section>
        </article>
      )}

      {doc === 'privacy' && (
        <article className="pt-8 sm:pt-10 space-y-8 max-w-3xl">
          <header className="space-y-2">
            <p className="text-xs text-[var(--app-text-muted)] tabular-nums">
              {isEn
                ? 'Last Updated: October 1, 2026 · Local-First Principle'
                : '최종 개정일: 2026년 10월 1일 · 로컬 퍼스트(Local-First) 원칙'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--app-text)]">
              {isEn ? 'Privacy Policy' : '개인정보처리방침'}
            </h1>
          </header>

          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)]">
            <p className="text-xs sm:text-sm text-[var(--app-text-muted)] leading-relaxed break-keep">
              <strong className="text-[var(--app-text)]">
                {isEn ? 'Local-First Core Principle:' : '로컬 퍼스트 핵심 원칙:'}
              </strong>{' '}
              {isEn
                ? "eerum never transmits or collects your name, phone number, email, title, organization, or saved vault cards to a central database. All personal vault data stays solely in your web browser's local storage on your device."
                : '본 서비스는 이용자의 이름, 전화번호, 이메일, 직함, 조직 및 보관함 명함 정보를 중앙 데이터베이스에 일체 전송하거나 수집하지 않습니다. 모든 개인 보관함 데이터는 이용자의 웹 브라우저 로컬 저장소에만 보관됩니다.'}
            </p>
          </div>

          <div className="space-y-6 pt-2">
            {privacySections.map((section) => (
              <section key={section.heading} className="space-y-2">
                <h2 className="text-sm sm:text-base font-semibold text-[var(--app-text)]">
                  {section.heading}
                </h2>
                <div className="space-y-1.5 text-xs sm:text-sm text-[var(--app-text-muted)] leading-relaxed break-keep">
                  {section.paragraphs.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </article>
      )}

      {doc === 'terms' && (
        <article className="pt-8 sm:pt-10 space-y-8 max-w-3xl">
          <header className="space-y-2">
            <p className="text-xs text-[var(--app-text-muted)] tabular-nums">
              {isEn ? 'Last Updated: October 1, 2026' : '최종 개정일: 2026년 10월 1일'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--app-text)]">
              {isEn ? 'Terms of Service' : '서비스 이용약관'}
            </h1>
          </header>

          <div className="space-y-6">
            {termsSections.map((section) => (
              <section key={section.heading} className="space-y-2">
                <h2 className="text-sm sm:text-base font-semibold text-[var(--app-text)]">
                  {section.heading}
                </h2>
                <div className="space-y-1.5 text-xs sm:text-sm text-[var(--app-text-muted)] leading-relaxed break-keep">
                  {section.paragraphs.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </div>
              </section>
            ))}
          </div>

          <div className="pt-6 border-t border-[var(--app-border)] text-xs sm:text-sm text-[var(--app-text-muted)]">
            <span>
              {isEn
                ? 'Operator and statutory disclosure details are available on the '
                : '운영 주체 및 전자상거래법상 고지 사항은 '}
            </span>
            <a
              href="/business"
              onClick={(e) => handleLinkClick(e, '/business')}
              className="text-[var(--app-text)] font-medium underline underline-offset-4 decoration-[var(--app-border)] hover:decoration-[var(--app-text)] transition-colors"
            >
              {isEn ? 'Business Information' : '사업자 정보'}
            </a>
            <span>{isEn ? ' page.' : ' 페이지에서 확인하실 수 있습니다.'}</span>
          </div>
        </article>
      )}

      {doc === 'licenses' && (
        <article className="pt-8 sm:pt-10 space-y-10 max-w-3xl">
          <header className="space-y-2">
            <p className="text-xs font-mono text-[var(--app-text-muted)]">
              {LICENSE_COPYRIGHT_LINE}
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--app-text)]">
              {isEn ? 'License & Open Source Notices' : '라이선스 · 오픈소스 고지'}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--app-text-muted)] leading-relaxed break-keep pt-1">
              {isEn ? LICENSE_INTRO_EN : LICENSE_INTRO_KO}
            </p>
          </header>

          <section aria-labelledby="public-license-terms" className="space-y-4">
            <h2
              id="public-license-terms"
              className="text-sm sm:text-base font-semibold text-[var(--app-text)]"
            >
              {isEn ? 'EERUM Software License' : '이룸(EERUM) 소프트웨어 라이선스'}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 sm:p-5 rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] space-y-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--app-text)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>{isEn ? 'Permitted Use' : '허용 범위'}</span>
                </div>
                <ul className="text-xs text-[var(--app-text-muted)] space-y-1.5 list-disc list-inside leading-relaxed break-keep">
                  {permittedRules.map((rule) => (
                    <li key={rule.lead}>
                      <strong className="text-[var(--app-text)]">{rule.lead}:</strong> {rule.detail}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-4 sm:p-5 rounded-2xl bg-[var(--app-surface)] border border-rose-500/25 space-y-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--app-text)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                  <span>{isEn ? 'Prohibited Use' : '비허용 범위'}</span>
                </div>
                <ul className="text-xs text-[var(--app-text-muted)] space-y-1.5 list-disc list-inside leading-relaxed break-keep">
                  {prohibitedRules.map((rule) => (
                    <li key={rule.lead}>
                      <strong className="text-[var(--app-text)]">{rule.lead}:</strong> {rule.detail}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--app-surface-subtle)] border border-[var(--app-border)] text-[11px] sm:text-xs text-[var(--app-text-muted)] font-mono leading-relaxed break-keep">
              {isEn ? LICENSE_WARRANTY_EN : LICENSE_WARRANTY_KO}
            </div>
          </section>

          <section aria-labelledby="public-oss-notices" className="pt-8 border-t border-[var(--app-border)] space-y-4">
            <div className="space-y-1">
              <h2
                id="public-oss-notices"
                className="text-sm sm:text-base font-semibold text-[var(--app-text)]"
              >
                {isEn ? 'Third-Party Open Source Notices' : '타사 오픈소스 컴포넌트 라이선스 고지'}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--app-text-muted)] break-keep">
                {isEn
                  ? 'eerum includes the following open-source libraries and complies with their respective license terms.'
                  : '이룸(eerum)은 다음 오픈소스 라이브러리를 포함하고 있으며, 각 저작권자의 라이선스 조항을 준수합니다.'}
              </p>
            </div>

            <div className="divide-y divide-[var(--app-border)] rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] overflow-hidden">
              {OPEN_SOURCE_LICENSES.map((pkg) => (
                <div key={pkg.name} className="px-4 sm:px-5 py-4 space-y-1">
                  <div className="flex items-center justify-between gap-3">
                    {pkg.url ? (
                      <a
                        href={pkg.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[var(--app-text)] text-xs sm:text-sm inline-flex items-center gap-1 hover:underline underline-offset-4"
                      >
                        <span>{pkg.name}</span>
                        <ExternalLink className="w-3 h-3 text-[var(--app-text-muted)] shrink-0" />
                      </a>
                    ) : (
                      <span className="font-semibold text-[var(--app-text)] text-xs sm:text-sm">
                        {pkg.name}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-[var(--app-surface-subtle)] border border-[var(--app-border)] text-[var(--app-text-muted)] font-mono text-[10px] font-medium shrink-0">
                      {pkg.license}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--app-text-muted)] font-mono">
                    {pkg.copyright}
                  </p>
                  <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">
                    {pkg.description}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </article>
      )}

      {doc === 'business' && (
        <article className="pt-8 sm:pt-10 space-y-8 max-w-3xl">
          <header className="space-y-2">
            <p className="text-xs text-[var(--app-text-muted)]">
              {isEn
                ? 'Statutory Operator & E-Commerce Disclosure'
                : '운영 주체 및 전자상거래법상 사업자 고지 사항'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--app-text)]">
              {isEn ? 'Business Information' : '사업자 정보'}
            </h1>
          </header>

          <dl className="divide-y divide-[var(--app-border)] rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] overflow-hidden">
            {BUSINESS_INFO_ROWS.map((row) => (
              <div
                key={row.key}
                className="px-4 sm:px-5 py-4 sm:grid sm:grid-cols-[200px_1fr] sm:gap-4 items-baseline space-y-1 sm:space-y-0"
              >
                <dt className="text-xs font-medium text-[var(--app-text-muted)]">
                  {isEn ? row.labelEn : row.labelKo}
                </dt>
                <dd
                  className={`text-xs sm:text-sm ${row.mono ? 'font-mono' : 'font-semibold'} ${
                    row.tabular ? 'tabular-nums' : ''
                  } text-[var(--app-text)]`}
                >
                  {row.href ? (
                    <a
                      href={row.href}
                      className="text-[var(--app-text)] underline underline-offset-4 decoration-[var(--app-border)] hover:decoration-[var(--app-text)] transition-colors"
                    >
                      {isEn ? row.valueEn : row.valueKo}
                    </a>
                  ) : isEn ? (
                    row.valueEn
                  ) : (
                    row.valueKo
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </article>
      )}
    </div>
  );
};

export default PublicInfoPage;
