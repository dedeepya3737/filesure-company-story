import { describe, expect, it } from 'vitest';
import originalData from '../public/filings.json';
import { analyzeDataset, analyzeJsonText } from '../src/lib/analyze';
import { convertToInr, parseFilingDate, parseFinancialUnit, parseFinancialYear } from '../src/lib/normalize';
import { formatInrCompact, formatInrExact, formatPercent } from '../src/utils/format';

const originalJson = JSON.stringify(originalData);

describe('format utilities', () => {
  it('formats Indian exact and compact currencies including losses', () => {
    expect(formatInrExact(112460000)).toBe('₹11,24,60,000');
    expect(formatInrExact(-310000)).toBe('-₹3,10,000');
    expect(formatInrCompact(112460000)).toBe('₹11.25 Cr');
    expect(formatInrCompact(1840000)).toBe('₹18.40 L');
    expect(formatInrCompact(-310000, { showLossLabel: true })).toBe('-₹3.10 L (Loss)');
    expect(formatInrCompact(77000)).toBe('₹77,000');
    expect(formatPercent(null, { fallback: 'N/M' })).toBe('N/M');
    expect(formatPercent(9.0965, { signed: true })).toBe('+9.10%');
  });
});

describe('date, financial year, and unit normalization', () => {
  it('accepts valid ISO and DD/MM/YYYY dates and rejects invalid calendar dates', () => {
    expect(parseFilingDate('2019-10-29')).toEqual({
      iso: '2019-10-29',
      calendarYear: 2019,
      variant: 'iso',
    });
    expect(parseFilingDate('29/10/2019')).toEqual({
      iso: '2019-10-29',
      calendarYear: 2019,
      variant: 'dmy_slash',
    });
    expect(parseFilingDate('2021-02-30').variant).toBe('invalid');
    expect(parseFilingDate('31/04/2020').variant).toBe('invalid');
    expect(parseFilingDate('not-a-date').variant).toBe('invalid');
    expect(parseFilingDate(null).variant).toBe('missing');
    expect(parseFilingDate('2020-02-29').iso).toBe('2020-02-29'); // leap year
  });

  it('validates financial_year strictly', () => {
    expect(parseFinancialYear(null)).toEqual({ fy: null, startYear: null, isValid: true });
    expect(parseFinancialYear('2023-24')).toEqual({ fy: '2023-24', startYear: 2023, isValid: true });
    expect(parseFinancialYear('2099-00')).toEqual({ fy: '2099-00', startYear: 2099, isValid: true });
    expect(parseFinancialYear('2023-25').isValid).toBe(false);
    expect(parseFinancialYear('FY24').isValid).toBe(false);
  });

  it('converts rupees, lakhs, and crores without floating-point drift', () => {
    expect(parseFinancialUnit('lakhs')).toBe('lakhs');
    expect(parseFinancialUnit('Crores')).toBe('crores');
    expect(parseFinancialUnit('millions')).toBeNull();
    expect(convertToInr(198.3, 'lakhs')).toBe(19830000);
    expect(convertToInr(6.38, 'crores')).toBe(63800000);
    expect(convertToInr(1840000, 'rupees')).toBe(1840000);
  });
});

describe('original Tarangini dataset analysis', () => {
  const result = analyzeJsonText(originalJson, 'public/filings.json');

  it('loads cleanly with expected counts and preserves original disclaimers', () => {
    expect(result.kind).toBe('ready');
    expect(result.companyName).toBe('Tarangini Packaging Private Limited');
    expect(result.datasetNote).toBe('This company and every figure are made up.');
    expect(result.rawCount).toBe(19);
    expect(result.suppressedDuplicateCount).toBe(1);
    // 19 raw - 1 suppressed duplicate (S1081) - 1 superseded revision (S1166) = 17 active
    expect(result.activeCount).toBe(17);
  });

  it('computes financial series strictly from reported normalized values', () => {
    expect(result.financialRows.map((r) => r.financialYear)).toEqual([
      '2016-17',
      '2017-18',
      '2018-19',
      '2019-20',
      '2020-21',
      '2021-22',
      '2022-23',
      '2023-24',
      '2024-25',
    ]);

    const byFy = new Map(result.financialRows.map((r) => [r.financialYear, r]));
    // 2016-17 partial opening loss year
    expect(byFy.get('2016-17')?.revenueInr).toBe(1840000);
    expect(byFy.get('2016-17')?.profitInr).toBe(-310000);
    expect(byFy.get('2016-17')?.isPartialYear).toBe(true);
    expect(byFy.get('2016-17')?.marginPct).toBeCloseTo(-16.8478, 3);

    // 2017-18 loss -> profit sign change => profit YoY suppressed
    expect(byFy.get('2017-18')?.revYoYPct).toBeCloseTo(423.913, 2);
    expect(byFy.get('2017-18')?.profitYoYPct).toBeNull();
    expect(byFy.get('2017-18')?.profitYoYReason).toBe('sign_change');

    // 2018-19 deduplicated S1081
    expect(byFy.get('2018-19')?.revenueInr).toBe(21470000);
    expect(byFy.get('2018-19')?.profitInr).toBe(1820000);

    // 2019-20 profit -> loss => profit YoY suppressed
    expect(byFy.get('2019-20')?.profitInr).toBe(-2260000);
    expect(byFy.get('2019-20')?.profitYoYPct).toBeNull();
    expect(byFy.get('2019-20')?.profitYoYReason).toBe('sign_change');

    // 2020-21 explicitly missing (never zero)
    expect(byFy.get('2020-21')?.status).toBe('missing');
    expect(byFy.get('2020-21')?.revenueInr).toBeNull();

    // 2021-22 uses revised S1171, YoY unavailable, 2-year change separate
    const fy21 = byFy.get('2021-22');
    expect(fy21?.activeFiling?.id).toBe('S1171');
    expect(fy21?.revenueInr).toBe(41290000);
    expect(fy21?.profitInr).toBe(2980000);
    expect(fy21?.hasRevision).toBe(true);
    expect(fy21?.supersededFilings[0]?.id).toBe('S1166');
    expect(fy21?.revYoYPct).toBeNull();
    expect(fy21?.revYoYReason).toBe('missing_prior_year');
    expect(fy21?.multiYearRevChange?.fromFy).toBe('2019-20');
    expect(fy21?.multiYearRevChange?.yearsSpan).toBe(2);
    expect(fy21?.multiYearRevChange?.pct).toBeCloseTo(108.2199, 2);

    // 2022-23 crores normalized
    expect(byFy.get('2022-23')?.revenueInr).toBe(63800000);
    expect(byFy.get('2022-23')?.revYoYPct).toBeCloseTo(54.5168, 2);

    // 2023-24 RETAINED AS REPORTED (lakhs), NOT auto-corrected!
    expect(byFy.get('2023-24')?.revenueInr).toBe(891000);
    expect(byFy.get('2023-24')?.profitInr).toBe(77000);
    expect(byFy.get('2023-24')?.marginPct).toBeCloseTo(8.642, 2);
    expect(byFy.get('2023-24')?.yoyCaution?.kind).toBe('self_anomaly');

    // 2024-25 latest — preserves mathematically exact YoY AND carries prior_anomaly caution!
    expect(byFy.get('2024-25')?.revenueInr).toBe(112460000);
    expect(byFy.get('2024-25')?.profitInr).toBe(10230000);
    expect(byFy.get('2024-25')?.marginPct).toBeCloseTo(9.0966, 3);
    expect(byFy.get('2024-25')?.revYoYPct).toBeCloseTo(12521.773, 2);
    expect(byFy.get('2024-25')?.profitYoYPct).toBeCloseTo(13185.714, 2);
    expect(byFy.get('2024-25')?.yoyCaution?.kind).toBe('prior_anomaly');
    expect(byFy.get('2024-25')?.yoyCaution?.affectedFy).toBe('2023-24');

    // Dynamic 1-minute story chapters cover the full business arc
    const chapterStages = result.story.chapters.map((c) => c.stage);
    expect(chapterStages.some((s) => /founded/i.test(s))).toBe(true);
    expect(chapterStages.some((s) => /early loss/i.test(s))).toBe(true);
    expect(chapterStages.some((s) => /profitable/i.test(s))).toBe(true);
    expect(chapterStages.some((s) => /capital raised/i.test(s))).toBe(true);
    expect(chapterStages.some((s) => /setback/i.test(s))).toBe(true);
    expect(chapterStages.some((s) => /recovery/i.test(s))).toBe(true);
    expect(chapterStages.some((s) => /unit/i.test(s))).toBe(true);
    expect(chapterStages.some((s) => /latest/i.test(s))).toBe(true);

    // Cumulative totals match independent Python Decimal check
    expect(result.financialSummary.cumulativeRevenueInr).toBe(271221000);
    expect(result.financialSummary.cumulativeProfitInr).toBe(18347000);
    expect(result.financialSummary.lossYears).toEqual(['2016-17', '2019-20']);
  });

  it('categorizes data quality issues accurately per approved 4-bucket taxonomy', () => {
    const errors = result.issues.filter((i) => i.category === 'error');
    const suspects = result.issues.filter((i) => i.category === 'suspect');
    const variations = result.issues.filter((i) => i.category === 'variation');
    const coverage = result.issues.filter((i) => i.category === 'coverage');

    // Errors: exact dup S1081, DD/MM/YYYY S1081, out-of-order array
    expect(errors.some((i) => i.id.startsWith('err-dup') && i.affectedFilingIds.includes('S1081'))).toBe(true);
    expect(errors.some((i) => i.id.startsWith('err-date') && i.affectedFilingIds.includes('S1081'))).toBe(true);
    expect(errors.some((i) => i.id.startsWith('err-order'))).toBe(true);

    // Suspects: S1239 unit mismatch WITH hypothetical scale note + S1102/S1190 loan chronology
    const s1239Issue = suspects.find((i) => i.affectedFilingIds.includes('S1239'));
    expect(s1239Issue).toBeDefined();
    expect(s1239Issue?.hypotheticalScale?.suggestedUnit).toBe('crores');
    expect(s1239Issue?.hypotheticalScale?.hypotheticalRevenueInr).toBe(89100000);
    expect(s1239Issue?.hypotheticalScale?.hypotheticalProfitInr).toBe(7700000);
    expect(s1239Issue?.hypotheticalScale?.hypotheticalCumulativeProfitInr).toBe(25970000);
    expect(s1239Issue?.hypotheticalScale?.hypotheticalPrevRevYoY).toBeCloseTo(39.655, 2);
    expect(s1239Issue?.hypotheticalScale?.hypotheticalNextRevYoY).toBeCloseTo(26.218, 2);

    const loanIssue = suspects.find(
      (i) => i.affectedFilingIds.includes('S1102') && i.affectedFilingIds.includes('S1190')
    );
    expect(loanIssue).toBeDefined();
    expect(loanIssue?.description).toMatch(/no unique loan\/charge identifier/i);
    expect(loanIssue?.description).toMatch(/filing dates may differ from actual transaction dates/i);

    // Null financial_year MUST be a normal variation, NOT an error
    expect(errors.some((i) => /financial_year.*null/i.test(i.description))).toBe(false);
    expect(variations.some((i) => i.id.startsWith('var-null-fy'))).toBe(true);

    // Missing annual return MUST be coverage, NOT error or non-compliance allegation
    expect(coverage.some((i) => i.id.startsWith('cov-ar') && /not necessarily legal non-compliance/i.test(i.description))).toBe(true);
    expect(coverage.some((i) => i.id.startsWith('cov-fy') && i.affectedFinancialYears.includes('2020-21'))).toBe(true);
  });

  it('groups timeline by calendar year 2016-2025 sorted chronologically', () => {
    expect(result.timelineGroups.map((g) => g.year)).toEqual([
      2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025,
    ]);
    // S1190 filed 2019-06-30 must appear in 2019 before S1081 (2019-10-29)
    const y2019 = result.timelineGroups.find((g) => g.year === 2019);
    expect(y2019?.events.map((e) => e.filingId)).toEqual(['S1077', 'S1190', 'S1081']);
    // Director board change preserves Arvind Rao leaving and Farah Khan joining -> Meera Joshi + Farah Khan
    expect(result.story.latestKnownDirectors).toEqual(['Meera Joshi', 'Farah Khan']);
    expect(result.story.latestKnownShareholders).toEqual({ count: 5, financialYear: '2022-23' });
  });
});

describe('edge cases and malformed inputs', () => {
  it('handles empty string and invalid JSON safely', () => {
    expect(analyzeJsonText('   ', 'empty').kind).toBe('error');
    expect(analyzeJsonText('{bad json', 'bad').kind).toBe('error');
  });

  it('handles wrong top-level shapes and empty filings array', () => {
    expect(analyzeDataset(null, 'null').kind).toBe('error');
    expect(analyzeDataset([], 'array').kind).toBe('error');
    expect(analyzeDataset({ company: 'X' }, 'no-filings').kind).toBe('error');
    expect(analyzeDataset({ company: 'Empty Co', filings: [] }, 'empty').kind).toBe('empty');
  });

  it('preserves conflicting duplicate IDs and excludes them from calculations', () => {
    const res = analyzeDataset(
      {
        company: 'Conflict Corp',
        filings: [
          { id: 'A1', form: 'Accounts', filed: '2023-10-01', financial_year: '2022-23', unit: 'lakhs', revenue: 100, profit: 10 },
          { id: 'A1', form: 'Accounts', filed: '2023-10-01', financial_year: '2022-23', unit: 'lakhs', revenue: 150, profit: 20 },
          { id: 'A2', form: 'Accounts', filed: '2024-10-01', financial_year: '2023-24', unit: 'lakhs', revenue: 200, profit: 25 },
        ],
      },
      'conflict-test'
    );
    expect(res.kind).toBe('ready');
    const fy22 = res.financialRows.find((r) => r.financialYear === '2022-23');
    const fy23 = res.financialRows.find((r) => r.financialYear === '2023-24');
    expect(fy22?.status).toBe('conflict');
    expect(fy22?.revenueInr).toBeNull();
    expect(fy22?.conflictingFilings.length).toBe(2);
    expect(fy23?.revYoYPct).toBeNull();
    expect(fy23?.revYoYReason).toBe('conflicting_prior_year');
    // Only FY 2023-24 included in cumulative totals
    expect(res.financialSummary.cumulativeRevenueInr).toBe(20000000);
    expect(res.issues.some((i) => i.id.startsWith('sus-conflict-id'))).toBe(true);
  });

  it('handles zero revenue, invalid dates, unsupported units, and unknown forms without crashing', () => {
    const res = analyzeDataset(
      {
        company: 'Edge Case LLP',
        filings: [
          { id: 'E1', form: 'Accounts', filed: '2023-10-01', financial_year: '2022-23', unit: 'lakhs', revenue: 0, profit: -5 },
          { id: 'E2', form: 'Accounts', filed: '2024-02-30', financial_year: '2023-24', unit: 'millions', revenue: 10, profit: 2 },
          { id: 'E3', form: 'Special Restructuring', filed: '2024-05-01', financial_year: null },
          'not-an-object',
        ],
      },
      'edge-test'
    );
    expect(res.kind).toBe('ready');
    const fy22 = res.financialRows.find((r) => r.financialYear === '2022-23');
    expect(fy22?.revenueInr).toBe(0);
    expect(fy22?.marginPct).toBeNull(); // no divide by zero!
    expect(res.issues.some((i) => i.id.startsWith('err-val') && i.affectedFilingIds.includes('E2'))).toBe(true);
    expect(res.issues.some((i) => i.id.startsWith('sus-form') && i.affectedFilingIds.includes('E3'))).toBe(true);
    expect(res.issues.some((i) => i.id.startsWith('err-val') && i.description.includes('not a JSON object'))).toBe(true);
  });

  it('processes large datasets (1,000 filings) quickly', () => {
    const filings = Array.from({ length: 1000 }, (_, i) => ({
      id: `L${1000 + i}`,
      form: 'Annual return',
      filed: `2020-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
      financial_year: '2019-20',
      shareholders: 2 + (i % 5),
    }));
    const start = performance.now();
    const res = analyzeDataset({ company: 'Scale Test Pvt Ltd', filings }, 'scale');
    const elapsed = performance.now() - start;
    expect(res.kind).toBe('ready');
    expect(res.rawCount).toBe(1000);
    expect(elapsed).toBeLessThan(1000);
  });
});

