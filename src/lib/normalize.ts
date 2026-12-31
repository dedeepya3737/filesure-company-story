import type {
  FinancialUnit,
  KnownFormType,
  NormalizedFiling,
  RawFilingRecord,
} from '../types/filings';

export const KNOWN_FORMS: ReadonlySet<KnownFormType> = new Set<KnownFormType>([
  'Incorporation',
  'Accounts',
  'Annual return',
  'Share allotment',
  'Loan registered',
  'Loan repaid',
  'Director joined',
  'Director left',
]);

export const UNIT_MULTIPLIERS: Record<FinancialUnit, number> = {
  rupees: 1,
  lakhs: 100_000,
  crores: 10_000_000,
};

export interface ParsedDateResult {
  iso: string | null;
  calendarYear: number | null;
  variant: 'iso' | 'dmy_slash' | 'invalid' | 'missing';
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1800 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day
  );
}

/**
 * Strictly parses YYYY-MM-DD and DD/MM/YYYY.
 * Rejects impossible calendar dates (e.g. 2021-02-30, 31/04/2020) and ambiguous strings.
 */
export function parseFilingDate(raw: unknown): ParsedDateResult {
  if (raw === null || raw === undefined) {
    return { iso: null, calendarYear: null, variant: 'missing' };
  }
  if (typeof raw !== 'string') {
    return { iso: null, calendarYear: null, variant: 'invalid' };
  }
  const value = raw.trim();
  if (!value) {
    return { iso: null, calendarYear: null, variant: 'missing' };
  }

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return { iso: null, calendarYear: null, variant: 'invalid' };
    }
    return { iso: value, calendarYear: year, variant: 'iso' };
  }

  const dmyMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return { iso: null, calendarYear: null, variant: 'invalid' };
    }
    const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(
      day
    ).padStart(2, '0')}`;
    return { iso, calendarYear: year, variant: 'dmy_slash' };
  }

  return { iso: null, calendarYear: null, variant: 'invalid' };
}

export function parseFinancialYear(raw: unknown): {
  fy: string | null;
  startYear: number | null;
  isValid: boolean;
} {
  if (raw === null || raw === undefined) {
    return { fy: null, startYear: null, isValid: true };
  }
  if (typeof raw !== 'string') {
    return { fy: null, startYear: null, isValid: false };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { fy: null, startYear: null, isValid: true };
  }
  const match = /^(\d{4})-(\d{2})$/.exec(trimmed);
  if (!match) {
    return { fy: trimmed, startYear: null, isValid: false };
  }
  const start = Number(match[1]);
  const endTwo = Number(match[2]);
  if ((start + 1) % 100 !== endTwo) {
    return { fy: trimmed, startYear: null, isValid: false };
  }
  return { fy: trimmed, startYear: start, isValid: true };
}

export function parseFinancialUnit(raw: unknown): FinancialUnit | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'rupees' || normalized === 'rupee' || normalized === 'inr') {
    return 'rupees';
  }
  if (normalized === 'lakhs' || normalized === 'lakh') {
    return 'lakhs';
  }
  if (normalized === 'crores' || normalized === 'crore') {
    return 'crores';
  }
  return null;
}

/** Avoid binary floating-point artifacts like 198.3 * 1e5 = 19829999.999999996 */
export function convertToInr(value: number, unit: FinancialUnit): number {
  const scaled = value * UNIT_MULTIPLIERS[unit];
  return Math.round((scaled + Number.EPSILON * Math.sign(scaled || 1)) * 100) / 100;
}

function asFiniteNumber(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function asNonEmptyString(val: unknown): string | null {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

export function daysBetweenIso(earlierIso: string, laterIso: string): number | null {
  const a = Date.parse(`${earlierIso}T00:00:00Z`);
  const b = Date.parse(`${laterIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

export function normalizeRecords(rawRecords: RawFilingRecord[]): NormalizedFiling[] {
  return rawRecords.map((raw, rawIndex) => {
    const validationErrors: string[] = [];
    const validationWarnings: string[] = [];
    const rowKey = `row-${rawIndex}`;

    if (raw['__malformed'] === true) {
      return {
        rowKey,
        rawIndex,
        rawRecord: raw,
        id: `INVALID_${rawIndex + 1}`,
        form: 'Malformed record',
        isKnownForm: false,
        rawFiled: null,
        filedIso: null,
        filedCalendarYear: null,
        dateFormatVariant: 'missing',
        financialYear: null,
        financialYearStart: null,
        rawUnit: null,
        unit: null,
        rawRevenue: null,
        rawProfit: null,
        revenueInr: null,
        profitInr: null,
        isRevisedNote: false,
        note: null,
        directors: null,
        capitalInr: null,
        shareholders: null,
        shares: null,
        raisedInr: null,
        lender: null,
        amountInr: null,
        personName: null,
        status: 'invalid',
        duplicateOfRowKey: null,
        supersededByRowKey: null,
        validationErrors: [
          `Entry at index ${rawIndex} is not a JSON object (received ${typeof raw['__rawValue']}).`,
        ],
        validationWarnings,
      };
    }

    const id = asNonEmptyString(raw.id);
    if (!id) {
      validationErrors.push(`Missing or invalid filing "id" at record index ${rawIndex}.`);
    }

    const form = asNonEmptyString(raw.form);
    if (!form) {
      validationErrors.push(`Missing or invalid filing "form" at record index ${rawIndex}.`);
    }
    const isKnownForm = form !== null && KNOWN_FORMS.has(form as KnownFormType);
    if (form && !isKnownForm) {
      validationWarnings.push(`Unrecognized filing category "${form}".`);
    }

    const rawFiled = typeof raw.filed === 'string' ? raw.filed.trim() : null;
    const parsedDate = parseFilingDate(raw.filed);
    if (parsedDate.variant === 'missing') {
      validationErrors.push('Missing filing date ("filed").');
    } else if (parsedDate.variant === 'invalid') {
      validationErrors.push(`Invalid filing date "${String(raw.filed)}".`);
    } else if (parsedDate.variant === 'dmy_slash') {
      validationWarnings.push(
        `Non-ISO date format "${rawFiled}" normalized to "${parsedDate.iso}".`
      );
    }

    const fyParsed = parseFinancialYear(raw.financial_year);
    if (!fyParsed.isValid) {
      validationErrors.push(
        `Invalid "financial_year" value "${String(raw.financial_year)}". Expected "YYYY-YY" or null.`
      );
    }

    const note = asNonEmptyString(raw.note);
    const isRevisedNote = note !== null && /\brevised\b/i.test(note);

    let rawUnit: string | null = null;
    let unit: FinancialUnit | null = null;
    let rawRevenue: number | null = null;
    let rawProfit: number | null = null;
    let revenueInr: number | null = null;
    let profitInr: number | null = null;

    if (form === 'Accounts') {
      if (!fyParsed.fy || fyParsed.startYear === null) {
        validationErrors.push('Accounts filing is missing a valid "financial_year".');
      }
      rawUnit = asNonEmptyString(raw.unit);
      unit = parseFinancialUnit(raw.unit);
      if (!unit) {
        validationErrors.push(
          rawUnit
            ? `Unsupported financial unit "${rawUnit}". Supported: rupees, lakhs, crores.`
            : 'Accounts filing is missing the "unit" field.'
        );
      }

      rawRevenue = asFiniteNumber(raw.revenue);
      if (rawRevenue === null) {
        validationErrors.push('Accounts filing has missing or non-numeric "revenue".');
      }
      rawProfit = asFiniteNumber(raw.profit);
      if (rawProfit === null) {
        validationErrors.push('Accounts filing has missing or non-numeric "profit".');
      }

      if (unit && rawRevenue !== null) {
        revenueInr = convertToInr(rawRevenue, unit);
      }
      if (unit && rawProfit !== null) {
        profitInr = convertToInr(rawProfit, unit);
      }
      if (revenueInr !== null && revenueInr < 0) {
        validationWarnings.push('Revenue is negative; verify whether this is a credit adjustment or error.');
      }
    }

    const directors = Array.isArray(raw.directors)
      ? raw.directors.filter((d): d is string => typeof d === 'string' && d.trim().length > 0).map((d) => d.trim())
      : null;
    if (form === 'Incorporation' && (!directors || directors.length === 0)) {
      validationWarnings.push('Incorporation filing has no valid directors list.');
    }

    const capitalInr = form === 'Incorporation' ? asFiniteNumber(raw.capital_inr) : null;
    const shareholders = form === 'Annual return' ? asFiniteNumber(raw.shareholders) : null;
    if (form === 'Annual return' && shareholders === null) {
      validationWarnings.push('Annual return filing is missing a numeric "shareholders" count.');
    }
    const shares = form === 'Share allotment' ? asFiniteNumber(raw.shares) : null;
    const raisedInr = form === 'Share allotment' ? asFiniteNumber(raw.raised_inr) : null;
    const lender =
      form === 'Loan registered' || form === 'Loan repaid' ? asNonEmptyString(raw.lender) : null;
    const amountInr =
      form === 'Loan registered' || form === 'Loan repaid' ? asFiniteNumber(raw.amount_inr) : null;
    const personName =
      form === 'Director joined' || form === 'Director left' ? asNonEmptyString(raw.name) : null;

    const isCriticallyInvalid =
      !id || !form || (form === 'Accounts' && (!unit || !fyParsed.fy || fyParsed.startYear === null));

    return {
      rowKey,
      rawIndex,
      rawRecord: raw,
      id: id ?? `MISSING_ID_${rawIndex + 1}`,
      form: form ?? 'Unknown',
      isKnownForm,
      rawFiled,
      filedIso: parsedDate.iso,
      filedCalendarYear: parsedDate.calendarYear,
      dateFormatVariant: parsedDate.variant,
      financialYear: fyParsed.fy,
      financialYearStart: fyParsed.startYear,
      rawUnit,
      unit,
      rawRevenue,
      rawProfit,
      revenueInr,
      profitInr,
      isRevisedNote,
      note,
      directors,
      capitalInr,
      shareholders,
      shares,
      raisedInr,
      lender,
      amountInr,
      personName,
      status: isCriticallyInvalid ? 'invalid' : 'active',
      duplicateOfRowKey: null,
      supersededByRowKey: null,
      validationErrors,
      validationWarnings,
    };
  });
}

