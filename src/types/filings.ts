export type FinancialUnit = 'rupees' | 'lakhs' | 'crores';

export type KnownFormType =
  | 'Incorporation'
  | 'Accounts'
  | 'Annual return'
  | 'Share allotment'
  | 'Loan registered'
  | 'Loan repaid'
  | 'Director joined'
  | 'Director left';

export type RecordStatus =
  | 'active'
  | 'duplicate_suppressed'
  | 'superseded_revision'
  | 'conflicting_duplicate'
  | 'invalid';

export type AnomalyCategory = 'error' | 'suspect' | 'variation' | 'coverage';

export type AnomalySeverity = 'high' | 'medium' | 'info';

export type HandlingAction =
  | 'corrected'
  | 'excluded'
  | 'retained'
  | 'flagged'
  | 'superseded'
  | 'noted';

export interface RawFilingRecord {
  [key: string]: unknown;
  id?: unknown;
  form?: unknown;
  filed?: unknown;
  financial_year?: unknown;
  unit?: unknown;
  revenue?: unknown;
  profit?: unknown;
  note?: unknown;
  directors?: unknown;
  capital_inr?: unknown;
  shareholders?: unknown;
  shares?: unknown;
  raised_inr?: unknown;
  lender?: unknown;
  amount_inr?: unknown;
  name?: unknown;
}

export interface NormalizedFiling {
  /** Stable internal key unique per raw array entry */
  rowKey: string;
  /** Original 0-based index in the input array */
  rawIndex: number;
  rawRecord: RawFilingRecord;
  id: string;
  form: string;
  isKnownForm: boolean;
  /** Original `filed` string as provided */
  rawFiled: string | null;
  /** Strict normalized ISO date YYYY-MM-DD, null if invalid/missing */
  filedIso: string | null;
  /** Calendar year extracted from filedIso, null if invalid */
  filedCalendarYear: number | null;
  dateFormatVariant: 'iso' | 'dmy_slash' | 'invalid' | 'missing';
  financialYear: string | null;
  financialYearStart: number | null;
  /** Valid only for Accounts */
  rawUnit: string | null;
  unit: FinancialUnit | null;
  rawRevenue: number | null;
  rawProfit: number | null;
  revenueInr: number | null;
  profitInr: number | null;
  isRevisedNote: boolean;
  note: string | null;
  /** Valid for specific corporate events */
  directors: string[] | null;
  capitalInr: number | null;
  shareholders: number | null;
  shares: number | null;
  raisedInr: number | null;
  lender: string | null;
  amountInr: number | null;
  personName: string | null;
  /** Processing metadata */
  status: RecordStatus;
  duplicateOfRowKey: string | null;
  supersededByRowKey: string | null;
  validationErrors: string[];
  validationWarnings: string[];
}

export interface HypotheticalUnitScale {
  reportedUnit: FinancialUnit;
  suggestedUnit: FinancialUnit;
  hypotheticalRevenueInr: number;
  hypotheticalProfitInr: number;
  hypotheticalPrevRevYoY: number | null;
  hypotheticalNextRevYoY: number | null;
  hypotheticalCumulativeRevenueInr: number | null;
  hypotheticalCumulativeProfitInr: number | null;
  marginUnchangedPct: number | null;
}

export interface DataQualityIssue {
  id: string;
  category: AnomalyCategory;
  severity: AnomalySeverity;
  title: string;
  description: string;
  whyItMatters: string;
  handling: string;
  action: HandlingAction;
  affectedFilingIds: string[];
  affectedRowKeys: string[];
  affectedFinancialYears: string[];
  originalValue?: string;
  normalizedValue?: string;
  hypotheticalScale?: HypotheticalUnitScale;
}

export interface YoYCaution {
  kind: 'self_anomaly' | 'prior_anomaly';
  affectedFy: string;
  affectedFilingId: string | null;
  reason: string;
}

export interface FinancialYearRow {
  financialYear: string;
  startYear: number;
  status: 'reported' | 'missing' | 'conflict';
  activeFiling: NormalizedFiling | null;
  supersededFilings: NormalizedFiling[];
  conflictingFilings: NormalizedFiling[];
  revenueInr: number | null;
  profitInr: number | null;
  marginPct: number | null;
  revYoYPct: number | null;
  revYoYReason:
    | 'ok'
    | 'first_year'
    | 'missing_prior_year'
    | 'conflicting_prior_year'
    | 'non_positive_prior_base'
    | 'unavailable';
  profitYoYPct: number | null;
  profitYoYReason:
    | 'ok'
    | 'first_year'
    | 'missing_prior_year'
    | 'conflicting_prior_year'
    | 'sign_change'
    | 'non_positive_prior_base'
    | 'unavailable';
  /** Set dynamically when this row's own figure or its prior comparison FY has a suspected anomaly */
  yoyCaution: YoYCaution | null;
  multiYearRevChange: {
    fromFy: string;
    yearsSpan: number;
    pct: number;
  } | null;
  filingLagDays: number | null;
  isPartialYear: boolean;
  partialYearDays: number | null;
  hasRevision: boolean;
  revisionDelta: {
    fromId: string;
    revenueDeltaInr: number;
    revenueDeltaPct: number | null;
    profitDeltaInr: number;
    profitDeltaPct: number | null;
  } | null;
  issues: DataQualityIssue[];
}

export interface FinancialSummary {
  latestRow: FinancialYearRow | null;
  firstRow: FinancialYearRow | null;
  peakRevenueRow: FinancialYearRow | null;
  reportedYearCount: number;
  missingYearCount: number;
  conflictingYearCount: number;
  lossYears: string[];
  cumulativeRevenueInr: number | null;
  cumulativeProfitInr: number | null;
  revenueMultiple: number | null;
  revenueCagrPct: number | null;
  cagrSpanYears: number | null;
  hasPartialFirstYear: boolean;
}

export interface TimelineEvent {
  rowKey: string;
  filingId: string;
  form: string;
  calendarYear: number | null;
  filedIso: string | null;
  rawFiled: string | null;
  financialYear: string | null;
  title: string;
  summary: string;
  status: RecordStatus;
  badgeLabels: string[];
  issueSeverities: AnomalySeverity[];
  linkedIssues: DataQualityIssue[];
  filing: NormalizedFiling;
}

export interface TimelineYearGroup {
  year: number | null;
  label: string;
  events: TimelineEvent[];
}

export interface CompanyMilestone {
  label: string;
  dateLabel: string;
  detail: string;
  filingId: string;
}

export type StoryChapterTone = 'purple' | 'emerald' | 'rose' | 'amber' | 'slate';

export interface StoryChapter {
  stage: string;
  periodLabel: string;
  summary: string;
  tone: StoryChapterTone;
  filingId: string | null;
}

export interface CompanyStory {
  headline: string;
  summaryParagraph: string;
  chapters: StoryChapter[];
  highlights: string[];
  caveats: string[];
  milestones: CompanyMilestone[];
  incorporationDateIso: string | null;
  initialCapitalInr: number | null;
  foundingDirectors: string[];
  latestKnownDirectors: string[];
  latestKnownShareholders: { count: number; financialYear: string } | null;
  totalEquityRaisedInr: number | null;
  equityAllotmentCount: number;
}

export interface CompanyAnalysis {
  kind: 'ready' | 'empty' | 'error';
  errorTitle?: string;
  errorMessage?: string;
  errorDetails?: string[];
  companyName: string;
  datasetNote: string | null;
  sourceLabel: string;
  rawCount: number;
  activeCount: number;
  suppressedDuplicateCount: number;
  filings: NormalizedFiling[];
  allRecordsSorted: NormalizedFiling[];
  financialRows: FinancialYearRow[];
  financialSummary: FinancialSummary;
  timelineGroups: TimelineYearGroup[];
  issues: DataQualityIssue[];
  issueCounts: Record<AnomalyCategory, number>;
  story: CompanyStory;
  availableCalendarYears: number[];
  availableForms: string[];
}

