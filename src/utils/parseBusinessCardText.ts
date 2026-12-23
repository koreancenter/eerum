import { sanitizeExternalUrl } from './sanitizeUrl';

export interface ParsedCardFields {
  name: string;
  nameEn: string;
  company: string;
  title: string;
  phone: string;
  phoneRaw: string;
  email: string;
  website: string;
  address: string;
  extraNotes: string[];
  rawLines: string[];
}

const EMAIL_REGEX = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const URL_REGEX = /(?:https?:\/\/|www\.)[^\s,;<>()[\]"']+/gi;
const BARE_DOMAIN_REGEX =
  /\b(?:[a-z0-9-]+\.)+(?:co\.uk|org\.uk|ac\.uk|com\.au|net\.au|org\.au|co\.kr|or\.kr|ne\.kr|go\.kr|ac\.kr|co\.jp|ne\.jp|ac\.jp|co\.id|or\.id|com\.sg|com\.hk|com\.tw|co\.nz|net\.nz|co\.in|com\.br|com\.mx|com|net|org|edu|gov|kr|uk|de|fr|ca|au|jp|cn|sg|id|in|io|ai|app|dev|vc|ly|sh|eu|us|is|to|fm|biz|info|me|co|so|studio|design|lab|labs|tech|xyz|cloud|media|agency|digital|global|works|world|tv|gg|cc|ch|nl|se|no|es|it|br|mx)(?![a-z0-9.-])(?:\/[^\s,;<>()[\]"']*)?/gi;

// Matches international (+82, +1, +44, +33, etc.), North American 10-digit, Korean domestic (010, 02, 031...), and 15xx/16xx/18xx formats
const PHONE_CANDIDATE_REGEX =
  /(?:\+\d{1,3}[\s.-]?\(?\d{1,4}\)?(?:[\s.-]\d{1,4}){1,3}[\s.-]\d{2,8}|\+\d{1,3}[\s.-]?\(?\d{1,4}\)?[\s.-]\d{4,10})|(?:\(?[2-9]\d{2}\)?[-.\s][2-9]\d{2}[-.\s]\d{4})|(?:\(?0(?:1[016789]|2|[3-6][1-5]|70|80|50\d?)\)?[-.\s]?\d{3,4}[-.\s]?\d{4})|(?:\b1[568]\d{2}[-.\s]?\d{4}\b)/g;

const FAX_LABEL_REGEX = /\b(?:fax|f)\b|팩스|f\s*[.:]/i;
const MOBILE_LABEL_REGEX = /\b(?:mobile|cell|mob|m|hp|h\.p|c\.p)\b|휴대전화|휴대폰|모바일|핸드폰/i;
const TEL_LABEL_REGEX = /\b(?:tel|telephone|phone|office|o|t|direct|dir|d)\b|전화|대표번호|직통|사무실/i;

const KOREAN_CORPORATE_MARKERS = [
  '주식회사',
  '(주)',
  '㈜',
  '유한회사',
  '(유)',
  '사단법인',
  '(사)',
  '재단법인',
  '(재)',
  '연구소',
  '관리실',
  '센터',
  '스튜디오',
  '파트너스',
  '홀딩스',
  '그룹',
  '엔터테인먼트',
  '테크놀로지',
  '테크',
  '솔루션',
  '시스템즈',
  '시스템',
  '컴퍼니',
  '에이전시',
  '코리아',
  '벤처스',
  '캐피탈',
  '네트웍스',
  '네트워크',
  '디자인',
  '건축사사무소',
  '법무법인',
  '특허법인',
  '회계법인',
  '세무법인',
  '병원',
  '의원',
  '대학교',
  '대학',
  '협회',
  '재단',
  '공사',
  '공단',
  '은행',
  '증권',
];

const KOREAN_STRONG_CORPORATE_MARKERS = [
  '주식회사',
  '(주)',
  '㈜',
  '유한회사',
  '(유)',
  '사단법인',
  '(사)',
  '재단법인',
  '(재)',
  '법무법인',
  '특허법인',
  '회계법인',
  '세무법인',
  '건축사사무소',
  '연구소',
  '대학교',
  '대학',
  '병원',
  '의원',
  '협회',
  '재단',
  '공사',
  '공단',
  '은행',
  '증권',
];

const ENGLISH_STRONG_CORPORATE_REGEX =
  /(?:^|[\s,&])(?:inc\.?|corp\.?|corporation|co\.,?\s*ltd\.?|ltd\.?|co\.|llc|llp|plc|gmbh|holdings|foundation|institute|studios?|labs?|ventures|capital|agency|company|associates|university|college|hospital|bank)(?=$|[\s,;:|/·•)])/i;

const ENGLISH_SOFT_CORPORATE_REGEX =
  /\b(?:group|partners|technologies|technology|solutions|systems|global|korea|office|center|centre|consulting|cloud|networks?|media|digital|software|communications|entertainment|analytics|dynamics|robotics|interactive)\b/i;

const ENGLISH_CORPORATE_REGEX =
  /(?:^|[\s,&])(?:inc\.?|corp\.?|corporation|co\.,?\s*ltd\.?|ltd\.?|co\.|llc|llp|plc|gmbh|group|holdings|foundation|institute|studios?|labs?|partners|ventures|capital|agency|company|technologies|technology|solutions|systems|global|korea|office|center|centre|associates|consulting|university|college|hospital|bank)(?=$|[\s,;:|/·•)])/i;

const KOREAN_TITLES = [
  '대표이사',
  '공동대표',
  '총괄대표',
  '대표 마스터',
  '부대표',
  '대표',
  '부회장',
  '회장',
  '부사장',
  '사장',
  '전무이사',
  '전무',
  '상무이사',
  '상무',
  '수석연구원',
  '책임연구원',
  '선임연구원',
  '연구원',
  '이사',
  '본부장',
  '센터장',
  '연구소장',
  '소장',
  '원장',
  '실장',
  '팀장',
  '국장',
  '지점장',
  '지사장',
  '점장',
  '부장',
  '차장',
  '과장',
  '대리',
  '주임',
  '사원',
  '매니저',
  '디렉터',
  '프로듀서',
  '엔지니어',
  '디자이너',
  '개발자',
  '컨설턴트',
  '파트너',
  '마스터',
  '변호사',
  '변리사',
  '회계사',
  '세무사',
  '교수',
  '프로',
  '수석',
  '책임',
  '선임',
];

const ENGLISH_TITLES_REGEX =
  /\b(?:ceo|cto|cfo|coo|cmo|cpo|ciso|cio|cso|founder|co-founder|president|vice\s+president|evp|svp|vp|chief\s+[a-z]+(?:\s+officer)?|executive\s+director|managing\s+director|creative\s+director|art\s+director|technical\s+director|director|head\s+of\s+[a-z&\s]+|team\s+lead|tech\s+lead|lead|principal(?:\s+master)?|general\s+manager|senior\s+manager|assistant\s+manager|product\s+manager|project\s+manager|manager|senior\s+engineer|software\s+engineer|systems?\s+engineer|solutions?\s+architect|engineer|developer|designer|architect|consultant|specialist|analyst|coordinator|professor|researcher|scientist|attorney|lawyer|counsel|advisor|editor|writer|producer|strategist|partner)\b/i;

const ENGLISH_CREDENTIALS_REGEX = /^(?:ph\.?d\.?|m\.?d\.?|mba|cfa|cpa|pmp|jd|esq\.?|jr\.?|sr\.?|ii|iii|iv)$/i;

const KOREAN_NON_NAME_WORDS = new Set([
  '서울', '서울특별시', '부산', '부산광역시', '대구', '대구광역시', '인천', '인천광역시',
  '광주', '대전', '울산', '세종', '경기', '경기도', '강원', '충북', '충남', '전북', '전남',
  '경북', '경남', '제주', '강남구', '서초구', '송파구', '종로구', '중구', '마포구', '영등포구',
  '성남시', '분당구', '수원시', '용인시', '대한민국', '한국', '빌딩', '타워', '지층', '호실',
  '사무실', '대표번호', '전화', '팩스', '휴대폰', '모바일', '이메일', '홈페이지', '웹사이트',
  '명함', '주소', '영업', '기획', '개발', '마케팅', '디자인', '인사', '총무', '재무', '회계',
  '경영지원', '전략기획', '비즈니스', '연구', '기술', '서비스', '운영',
]);

const KOREAN_VALID_SURNAMES = new Set(
  '김이박최정강조윤장임한오서신권황안송전홍유고문양손배백허남심노하곽성차주우구신임나민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예경봉사부황보제갈남궁독고선우사공서문'.split(
    ''
  )
);

const ENGLISH_ADDRESS_OR_NOISE_REGEX =
  /\b(?:seoul|korea|republic|gangnam|seocho|teheran|cheongdam|street|st\.?|ave\.?|avenue|road|rd\.?|blvd\.?|boulevard|drive|dr\.?|lane|ln\.?|parkway|pkwy\.?|broadway|floor|fl\.?|suite|ste\.?|building|bldg\.?|tower|tel|fax|mobile|email|web|website|http|www|district|gu|dong|ro|san\s+francisco|los\s+angeles|new\s+york|palo\s+alto|chicago|boston|seattle|austin|usa)\b/i;

const ENGLISH_STREET_ADDRESS_REGEX =
  /\b\d{1,5}[a-z]?(?:\s+[A-Za-z0-9.'-]+){0,4}\s+(?:street|st\.?|avenue|ave\.?|road|rd\.?|boulevard|blvd\.?|drive|dr\.?|lane|ln\.?|way|court|ct\.?|place|pl\.?|parkway|pkwy\.?|square|sq\.?|plaza|terrace|highway|hwy\.?|broadway)\b/i;

const ENGLISH_ROMANIZED_OR_FLOOR_ADDRESS_REGEX =
  /(?:\b\d{1,3}(?:f|fl\.?|st|nd|rd|th)?\s*(?:floor|fl\.?|suite|ste\.?|unit|rm\.?|room|bldg\.?|building)?\b,?\s+.*(?:\b(?:teheran-ro|gangnam-gu|seocho-gu|jongno-gu|jung-gu|mapo-gu|seoul|busan|incheon|korea|singapore|tokyo|london|new\s+york|san\s+francisco|los\s+angeles|palo\s+alto|chicago|boston|seattle|austin|usa|uk)\b))/i;

const ENGLISH_CITY_STATE_ZIP_REGEX =
  /^[A-Za-z][A-Za-z\s.'-]+,\s*(?:[A-Z]{2}\s+\d{5}(?:-\d{4})?(?:,\s*(?:USA|US|U\.S\.A\.?))?|[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}(?:,\s*(?:UK|U\.K\.?))?|[A-Za-z\s]+)$/;

const ENGLISH_CITY_STATE_ZIP_STRICT_REGEX =
  /^[A-Za-z][A-Za-z\s.'-]+,\s*(?:[A-Z]{2}\s+\d{5}(?:-\d{4})?(?:,\s*(?:USA|US|U\.S\.A\.?))?|[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}(?:,\s*(?:UK|U\.K\.?))?|[A-Z]\d[A-Z]\s?\d[A-Z]\d(?:,\s*Canada)?)$/i;

const KOREAN_ADDRESS_REGEX =
  /(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주).{0,24}(?:구|시|군|로|길|동|번지|층|호)|[가-힣]+(?:대로|번길|로)\s*\d+/;

function cleanLine(line: string): string {
  return line
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeDigits(raw: string): string {
  const digits = raw.replace(/[^0-9+]/g, '');
  if (digits.startsWith('+82')) {
    const rest = digits.slice(3);
    return rest.startsWith('0') ? rest : `0${rest}`;
  }
  if (digits.startsWith('82') && digits.length >= 10) {
    const rest = digits.slice(2);
    return rest.startsWith('0') ? rest : `0${rest}`;
  }
  return digits;
}

function isMobileDigits(normalized: string): boolean {
  return /^01[016789]\d{7,8}$/.test(normalized);
}

function formatPhoneDisplay(raw: string): string {
  const trimmed = raw.trim().replace(/^[.:;\-\s]+|[.:;\-\s]+$/g, '');
  return trimmed.replace(/\s*\.\s*/g, '-').replace(/\s+/g, ' ');
}

function extractEmail(rawText: string): string {
  const cleanedForEmail = rawText.replace(/\s*@\s*/g, '@');
  const matches = cleanedForEmail.match(EMAIL_REGEX);
  if (!matches || matches.length === 0) return '';
  return matches[0].trim();
}

function extractWebsite(rawText: string, email: string): string {
  const withoutEmail = email
    ? rawText.replace(new RegExp(email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ' ')
    : rawText;

  const explicitMatches = withoutEmail.match(URL_REGEX);
  if (explicitMatches && explicitMatches.length > 0) {
    for (const rawCandidate of explicitMatches) {
      const cleaned = rawCandidate.replace(/[.,;:]+$/, '');
      const normalized = sanitizeExternalUrl(cleaned);
      if (normalized) return normalized;
    }
  }

  const bareMatches = withoutEmail.match(BARE_DOMAIN_REGEX);
  if (bareMatches && bareMatches.length > 0) {
    for (const rawCandidate of bareMatches) {
      const cleaned = rawCandidate.replace(/[.,;:]+$/, '');
      const normalized = sanitizeExternalUrl(cleaned);
      if (normalized) return normalized;
    }
  }

  return '';
}

interface ExtractedNumber {
  display: string;
  normalized: string;
  kind: 'mobile' | 'fax' | 'landline';
}

function extractPhoneNumbers(lines: string[]): {
  primaryPhone: string;
  primaryPhoneRaw: string;
  extraNotes: string[];
} {
  const found: ExtractedNumber[] = [];
  const seenNormalized = new Set<string>();

  for (const line of lines) {
    const segments = line.split(/[|·•/]+/).map((s) => s.trim()).filter(Boolean);
    for (const segment of segments) {
      const matches = segment.match(PHONE_CANDIDATE_REGEX);
      if (!matches) continue;

      for (const rawMatch of matches) {
        const display = formatPhoneDisplay(rawMatch);
        const normalized = normalizeDigits(display);
        const digitOnlyCount = normalized.replace(/[^0-9]/g, '').length;
        if (digitOnlyCount < 8 || digitOnlyCount > 15) continue;
        if (/^(?:19|20)\d{6}$/.test(normalized)) continue;

        if (seenNormalized.has(normalized)) continue;
        seenNormalized.add(normalized);

        const matchIndex = segment.indexOf(rawMatch);
        const prefixContext = segment.slice(Math.max(0, matchIndex - 20), matchIndex);
        const isFax =
          FAX_LABEL_REGEX.test(prefixContext) ||
          (matches.length === 1 && FAX_LABEL_REGEX.test(segment));
        const isMobile =
          !isFax &&
          (isMobileDigits(normalized) ||
            MOBILE_LABEL_REGEX.test(prefixContext) ||
            (matches.length === 1 && MOBILE_LABEL_REGEX.test(segment)));

        found.push({
          display,
          normalized,
          kind: isFax ? 'fax' : isMobile ? 'mobile' : 'landline',
        });
      }
    }
  }

  if (found.length === 0) {
    return { primaryPhone: '', primaryPhoneRaw: '', extraNotes: [] };
  }

  // Prioritize mobile -> landline -> fax
  const primary =
    found.find((item) => item.kind === 'mobile') ||
    found.find((item) => item.kind === 'landline') ||
    found[0];

  const primaryPhoneRaw = primary.display.replace(/[^0-9+]/g, '');
  const extraNotes: string[] = [];

  for (const item of found) {
    if (item.normalized === primary.normalized) continue;
    if (item.kind === 'fax') {
      extraNotes.push(`팩스: ${item.display}`);
    } else if (item.kind === 'mobile') {
      extraNotes.push(`보조 연락처: ${item.display}`);
    } else {
      extraNotes.push(`유선전화: ${item.display}`);
    }
  }

  return {
    primaryPhone: primary.display,
    primaryPhoneRaw,
    extraNotes,
  };
}

function stripContactTokensFromLine(line: string): string {
  return line
    .replace(EMAIL_REGEX, ' ')
    .replace(URL_REGEX, ' ')
    .replace(BARE_DOMAIN_REGEX, ' ')
    .replace(PHONE_CANDIDATE_REGEX, ' ')
    .replace(/\b(?:tel|telephone|phone|fax|mobile|cell|mob|email|e-mail|web|url|office|direct|dir|hp|h\.p|c\.p)\b\s*[.:|/-]?/gi, ' ')
    .replace(/(?:^|[\s|·•/])(?:o|t|f|m|d)\s*[:.](?=\s|\d|\+|\(|$)/gi, ' ')
    .replace(/^(?:전화|팩스|휴대폰|이메일|홈페이지)\s*[.:|/-]?\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLikelyEnglishAddressLine(line: string): boolean {
  if (!line || line.length < 6) return false;
  if (ENGLISH_STREET_ADDRESS_REGEX.test(line)) return true;
  if (ENGLISH_CITY_STATE_ZIP_STRICT_REGEX.test(line)) return true;
  if (/\d/.test(line) && ENGLISH_ROMANIZED_OR_FLOOR_ADDRESS_REGEX.test(line)) return true;
  return false;
}

function isEnglishAddressContinuation(line: string): boolean {
  if (!line || line.length < 4 || line.length > 64) return false;
  if (ENGLISH_CITY_STATE_ZIP_STRICT_REGEX.test(line)) return true;
  if (ENGLISH_CITY_STATE_ZIP_REGEX.test(line) && /\d{4,6}/.test(line)) return true;
  return false;
}

function hasLikelyCompanyWord(line: string): boolean {
  return ENGLISH_STRONG_CORPORATE_REGEX.test(line) || ENGLISH_SOFT_CORPORATE_REGEX.test(line);
}

function findKoreanTitleInText(text: string): string | null {
  for (const title of KOREAN_TITLES) {
    if (text.includes(title)) {
      return title;
    }
  }
  return null;
}

function normalizeKoreanNameCandidate(token: string): string {
  return token.replace(/\s+/g, '');
}

const KOREAN_DOUBLE_SURNAMES = ['남궁', '황보', '제갈', '선우', '독고', '사공', '서문', '동방', '망절'];

function hasValidKoreanSurname(compact: string): boolean {
  if (compact.length >= 4 && KOREAN_DOUBLE_SURNAMES.some((s) => compact.startsWith(s))) {
    return true;
  }
  return KOREAN_VALID_SURNAMES.has(compact[0]);
}

function isLikelyKoreanName(token: string): boolean {
  const compact = normalizeKoreanNameCandidate(token);
  if (!/^[가-힣]{2,4}$/.test(compact)) return false;
  if (KOREAN_NON_NAME_WORDS.has(compact)) return false;
  if (KOREAN_TITLES.some((t) => compact === t || compact.endsWith(t))) return false;
  if (KOREAN_CORPORATE_MARKERS.some((m) => compact.includes(m))) return false;

  if (compact.length >= 3 && !hasValidKoreanSurname(compact)) {
    return false;
  }
  return true;
}

function isCapitalizedEnglishName(line: string): boolean {
  const cleaned = line
    .replace(/^(?:Dr|Mr|Ms|Mrs|Prof)\.?\s+/i, '')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length > 42) return false;
  if (ENGLISH_CORPORATE_REGEX.test(cleaned)) return false;
  if (ENGLISH_TITLES_REGEX.test(cleaned)) return false;
  if (ENGLISH_ADDRESS_OR_NOISE_REGEX.test(cleaned)) return false;
  if (/[0-9@:/]/.test(cleaned)) return false;

  const words = cleaned.split(/\s+/);
  if (words.length < 2 || words.length > 4) return false;

  const particles = new Set(['de', 'da', 'del', 'van', 'von', 'la', 'le']);
  const validWords = words.every(
    (w) =>
      particles.has(w.toLowerCase()) ||
      /^[A-Z][A-Za-z.'-]{0,20}$/.test(w)
  );
  if (!validWords) return false;

  // At least two capitalized words for human names
  const capitalizedCount = words.filter((w) => /^[A-Z]/.test(w)).length;
  return capitalizedCount >= 2;
}

function isAllCapsBanner(line: string): boolean {
  const letters = line.replace(/[^A-Za-z]/g, '');
  return letters.length >= 6 && letters === letters.toUpperCase();
}

interface PositionedSegment {
  text: string;
  lineIndex: number;
}

/**
 * Deterministic parser for Korean & English OCR business card lines.
 * Maps recognized text into `eerum` card fields cleanly.
 */
export function parseBusinessCardText(rawText: string): ParsedCardFields {
  const rawLines = rawText
    .split(/\r?\n/)
    .map(cleanLine)
    .filter((l) => l.length > 0);

  const email = extractEmail(rawText);
  const website = extractWebsite(rawText, email);
  const { primaryPhone, primaryPhoneRaw, extraNotes } = extractPhoneNumbers(rawLines);

  let company = '';
  let title = '';
  let nameKr = '';
  let nameEn = '';
  let address = '';

  const residualSegments: PositionedSegment[] = [];
  const consumedLineIndexes = new Set<number>();

  for (let lineIndex = 0; lineIndex < rawLines.length; lineIndex += 1) {
    if (consumedLineIndexes.has(lineIndex)) continue;
    const originalLine = rawLines[lineIndex];
    const cleaned = stripContactTokensFromLine(originalLine);
    if (!cleaned || cleaned.length < 2) continue;

    if (!address && (KOREAN_ADDRESS_REGEX.test(cleaned) || isLikelyEnglishAddressLine(cleaned))) {
      let fullAddress = cleaned;
      if (lineIndex + 1 < rawLines.length) {
        const nextCleaned = stripContactTokensFromLine(rawLines[lineIndex + 1]);
        if (nextCleaned && isEnglishAddressContinuation(nextCleaned)) {
          fullAddress = `${cleaned}, ${nextCleaned}`;
          consumedLineIndexes.add(lineIndex + 1);
        }
      }
      address = fullAddress;
      continue;
    }

    const parts = cleaned
      .split(/\s*[·•|/]\s*/)
      .map((p) => p.trim())
      .filter(Boolean);

    for (const part of parts) {
      residualSegments.push({ text: part, lineIndex });
    }
  }

  const remainingForNameAndFallback: PositionedSegment[] = [];

  for (const item of residualSegments) {
    const segment = item.text;
    const hasStrongKrCorp = KOREAN_STRONG_CORPORATE_MARKERS.some((marker) => segment.includes(marker));
    const hasKrCorp = hasStrongKrCorp || KOREAN_CORPORATE_MARKERS.some((marker) => segment.includes(marker));
    const hasStrongEnCorp = ENGLISH_STRONG_CORPORATE_REGEX.test(segment);
    const hasEnCorp = hasStrongEnCorp || ENGLISH_CORPORATE_REGEX.test(segment);
    const hasSoftEnCorp = !hasStrongEnCorp && ENGLISH_SOFT_CORPORATE_REGEX.test(segment);
    const krTitleMatch = findKoreanTitleInText(segment);
    const enTitleMatch = segment.match(ENGLISH_TITLES_REGEX);

    // Handle bilingual same-line names like "이서연 Seoyeon Lee" or "Seoyeon Lee (이서연)"
    if (!hasKrCorp && !hasStrongEnCorp && !krTitleMatch && !enTitleMatch) {
      const krFirst = segment.match(/^([가-힣]{2,4})\s*\(?([A-Za-z][A-Za-z\s.'-]{1,36})\)?$/);
      if (krFirst && isLikelyKoreanName(krFirst[1]) && isCapitalizedEnglishName(krFirst[2])) {
        if (!nameKr) nameKr = normalizeKoreanNameCandidate(krFirst[1]);
        if (!nameEn) nameEn = krFirst[2].trim();
        continue;
      }
      const enFirst = segment.match(/^([A-Za-z][A-Za-z\s.'-]{1,36})\s*\(?([가-힣]{2,4})\)?$/);
      if (enFirst && isCapitalizedEnglishName(enFirst[1]) && isLikelyKoreanName(enFirst[2])) {
        if (!nameEn) nameEn = enFirst[1].trim();
        if (!nameKr) nameKr = normalizeKoreanNameCandidate(enFirst[2]);
        continue;
      }
    }

    // Handle combined English "Sarah Connor, Product Manager" or "John Smith - CTO"
    // Avoid flipping "Director, Business Development" (title, department) into a person's name
    if (enTitleMatch && !hasKrCorp && !hasStrongEnCorp) {
      const splitMatch = segment.match(/^([^,–—-]+?)\s*(,|[-–—])\s+(.+)$/);
      if (splitMatch) {
        const left = splitMatch[1].trim();
        const separator = splitMatch[2];
        const right = splitMatch[3].trim();
        if (
          isCapitalizedEnglishName(left) &&
          !ENGLISH_CREDENTIALS_REGEX.test(right) &&
          ENGLISH_TITLES_REGEX.test(right)
        ) {
          if (!nameEn) nameEn = left;
          if (!title) title = right;
          continue;
        }
        if (
          separator !== ',' &&
          isCapitalizedEnglishName(right) &&
          !ENGLISH_CREDENTIALS_REGEX.test(left) &&
          ENGLISH_TITLES_REGEX.test(left)
        ) {
          if (!nameEn) nameEn = right;
          if (!title) title = left;
          continue;
        }
      }
    }

    // Handle combined Korean "김민수 수석 디자이너", "홍길동 대표이사", "대표이사 홍길동", "김민수 Senior Designer"
    if ((krTitleMatch || enTitleMatch) && !hasKrCorp) {
      const words = segment.split(/\s+/).filter(Boolean);
      const deptPattern =
        /(?:기획|전략|마케팅|영업|개발|디자인|인사|총무|재무|회계|연구|기술|사업|서비스|운영|지원|관리|생산|품질|홍보)/;

      if (words.length >= 2) {
        const firstWord = words[0];
        const restAfterFirst = words.slice(1).join(' ');
        const lastWord = words[words.length - 1];
        const restBeforeLast = words.slice(0, -1).join(' ');

        if (
          isLikelyKoreanName(firstWord) &&
          !deptPattern.test(firstWord) &&
          (findKoreanTitleInText(restAfterFirst) || ENGLISH_TITLES_REGEX.test(restAfterFirst))
        ) {
          if (!nameKr) nameKr = normalizeKoreanNameCandidate(firstWord);
          if (!title) title = restAfterFirst;
          continue;
        }

        if (
          isLikelyKoreanName(lastWord) &&
          !deptPattern.test(lastWord) &&
          (findKoreanTitleInText(restBeforeLast) || ENGLISH_TITLES_REGEX.test(restBeforeLast))
        ) {
          if (!nameKr) nameKr = normalizeKoreanNameCandidate(lastWord);
          if (!title) title = restBeforeLast;
          continue;
        }
      }

      if (krTitleMatch) {
        const remainder = segment.replace(krTitleMatch, '').trim();
        const compactRemainder = normalizeKoreanNameCandidate(remainder);
        if (
          !deptPattern.test(compactRemainder) &&
          compactRemainder.length >= 2 &&
          compactRemainder.length <= 4 &&
          isLikelyKoreanName(compactRemainder)
        ) {
          if (!nameKr) nameKr = compactRemainder;
          if (!title) title = krTitleMatch;
          continue;
        }
      }
    }

    // Prefer job title when a segment combines a title keyword with a soft corporate noun (e.g. "Solutions Architect", "Systems Engineer")
    if (enTitleMatch && hasSoftEnCorp && segment.length <= 48 && !hasKrCorp) {
      if (!title) {
        title = segment;
        continue;
      }
    }

    // Corporate suffix match -> Company (avoid turning sector+title like "디자인 팀장" into company)
    if (
      !company &&
      (hasStrongKrCorp ||
        hasStrongEnCorp ||
        (hasKrCorp && !krTitleMatch) ||
        (hasEnCorp && !enTitleMatch && !krTitleMatch))
    ) {
      company = segment;
      continue;
    }

    // Title match -> Title
    if ((krTitleMatch || enTitleMatch) && segment.length <= 48) {
      if (!title) {
        title = segment;
      } else if (!company && segment !== title && !enTitleMatch && !krTitleMatch) {
        company = segment;
      }
      continue;
    }

    remainingForNameAndFallback.push(item);
  }

  // Infer Korean 2-4 syllable name and capitalized English name from remaining top-weighted lines
  const krCandidates: Array<{ value: string; score: number }> = [];
  const enCandidates: Array<{ value: string; score: number; lineIndex: number }> = [];
  const leftoverForCompanyFallback: PositionedSegment[] = [];

  for (const item of remainingForNameAndFallback) {
    const segment = item.text;
    const topWeight = Math.max(0, 10 - item.lineIndex) * 3;
    const compactKr = normalizeKoreanNameCandidate(segment);

    if (isLikelyKoreanName(compactKr)) {
      const surnameBonus = KOREAN_VALID_SURNAMES.has(compactKr[0]) ? 10 : 0;
      const lengthBonus = compactKr.length === 3 ? 6 : compactKr.length === 2 ? 4 : 2;
      krCandidates.push({
        value: compactKr,
        score: topWeight + surnameBonus + lengthBonus,
      });
      continue;
    }

    if (isCapitalizedEnglishName(segment)) {
      const wordCount = segment.trim().split(/\s+/).length;
      const looksLikeOrgBanner = isAllCapsBanner(segment) && wordCount >= 3 && !segment.includes(',');
      if (!looksLikeOrgBanner) {
        const companyWordPenalty = hasLikelyCompanyWord(segment) ? -30 : 0;
        const formatBonus = wordCount === 2 ? 6 : 3;
        enCandidates.push({
          value: segment,
          score: topWeight + formatBonus + companyWordPenalty,
          lineIndex: item.lineIndex,
        });
        continue;
      }
    }

    leftoverForCompanyFallback.push(item);
  }

  if (!nameKr && krCandidates.length > 0) {
    krCandidates.sort((a, b) => b.score - a.score);
    nameKr = krCandidates[0].value;
  }

  if (enCandidates.length > 0) {
    enCandidates.sort((a, b) => b.score - a.score);
    const startIdx = !nameEn ? 1 : 0;
    if (!nameEn) {
      nameEn = enCandidates[0].value;
    }
    // Any unused English name candidate (e.g. "Google Cloud", "Atelier Lumiere") remains eligible for company fallback
    for (let i = startIdx; i < enCandidates.length; i += 1) {
      leftoverForCompanyFallback.push({
        text: enCandidates[i].value,
        lineIndex: enCandidates[i].lineIndex,
      });
    }
    leftoverForCompanyFallback.sort((a, b) => a.lineIndex - b.lineIndex);
  }

  if (!company) {
    const candidate = leftoverForCompanyFallback.find(
      ({ text: seg }) =>
        seg.length >= 2 &&
        seg.length <= 50 &&
        !TEL_LABEL_REGEX.test(seg) &&
        !ENGLISH_ADDRESS_OR_NOISE_REGEX.test(seg) &&
        !/^\d+$/.test(seg)
    );
    if (candidate) {
      company = candidate.text;
    }
  }

  const primaryName = nameKr || nameEn;
  const secondaryNameEn = nameKr && nameEn ? nameEn : '';

  return {
    name: primaryName,
    nameEn: secondaryNameEn,
    company,
    title,
    phone: primaryPhone,
    phoneRaw: primaryPhoneRaw,
    email,
    website,
    address,
    extraNotes,
    rawLines,
  };
}
