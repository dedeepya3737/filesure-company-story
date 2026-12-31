import type { AnomalyCategory, CompanyAnalysis } from '../types/filings';
import { detectAnomalies } from './anomalies';
import { deduplicateRecords } from './deduplicate';
import { buildFinancials } from './financials';
import { generateCompanyStory } from './generateStory';
import { normalizeRecords } from './normalize';
import { buildTimeline } from './timeline';
import { parseRawJson, validateDataset } from './validate';

export function analyzeJsonText(text: string, sourceLabel: string): CompanyAnalysis {
  const parsed = parseRawJson(text);
  if (!parsed.ok) {
    return {
      kind: 'error',
      errorTitle: parsed.errorTitle,
      errorMessage: parsed.errorMessage,
      companyName: 'Unable to load dataset',
      datasetNote: null,
      sourceLabel,
      rawCount: 0,
      activeCount: 0,
      suppressedDuplicateCount: 0,
      filings: [],
      allRecordsSorted: [],
      financialRows: [],
      financialSummary: {
        latestRow: null,
        firstRow: null,
        peakRevenueRow: null,
        reportedYearCount: 0,
        missingYearCount: 0,
        conflictingYearCount: 0,
        lossYears: [],
        cumulativeRevenueInr: null,
        cumulativeProfitInr: null,
        revenueMultiple: null,
        revenueCagrPct: null,
        cagrSpanYears: null,
        hasPartialFirstYear: false,
      },
      timelineGroups: [],
      issues: [],
      issueCounts: { error: 0, suspect: 0, variation: 0, coverage: 0 },
      story: {
        headline: 'Unable to analyze dataset',
        summaryParagraph: parsed.errorMessage,
        chapters: [],
        highlights: [],
        caveats: [],
        milestones: [],
        incorporationDateIso: null,
        initialCapitalInr: null,
        foundingDirectors: [],
        latestKnownDirectors: [],
        latestKnownShareholders: null,
        totalEquityRaisedInr: null,
        equityAllotmentCount: 0,
      },
      availableCalendarYears: [],
      availableForms: [],
    };
  }
  return analyzeDataset(parsed.data, sourceLabel);
}

export function analyzeDataset(raw: unknown, sourceLabel: string): CompanyAnalysis {
  const validation = validateDataset(raw);

  if (!validation.ok) {
    return {
      kind: 'error',
      errorTitle: validation.errorTitle,
      errorMessage: validation.errorMessage,
      errorDetails: validation.errorDetails,
      companyName: validation.companyName,
      datasetNote: validation.datasetNote,
      sourceLabel,
      rawCount: 0,
      activeCount: 0,
      suppressedDuplicateCount: 0,
      filings: [],
      allRecordsSorted: [],
      financialRows: [],
      financialSummary: {
        latestRow: null,
        firstRow: null,
        peakRevenueRow: null,
        reportedYearCount: 0,
        missingYearCount: 0,
        conflictingYearCount: 0,
        lossYears: [],
        cumulativeRevenueInr: null,
        cumulativeProfitInr: null,
        revenueMultiple: null,
        revenueCagrPct: null,
        cagrSpanYears: null,
        hasPartialFirstYear: false,
      },
      timelineGroups: [],
      issues: [],
      issueCounts: { error: 0, suspect: 0, variation: 0, coverage: 0 },
      story: {
        headline: 'Invalid dataset structure',
        summaryParagraph: validation.errorMessage ?? 'The dataset could not be validated.',
        chapters: [],
        highlights: [],
        caveats: [],
        milestones: [],
        incorporationDateIso: null,
        initialCapitalInr: null,
        foundingDirectors: [],
        latestKnownDirectors: [],
        latestKnownShareholders: null,
        totalEquityRaisedInr: null,
        equityAllotmentCount: 0,
      },
      availableCalendarYears: [],
      availableForms: [],
    };
  }

  if (validation.isEmpty) {
    return {
      kind: 'empty',
      companyName: validation.companyName,
      datasetNote: validation.datasetNote,
      sourceLabel,
      rawCount: 0,
      activeCount: 0,
      suppressedDuplicateCount: 0,
      filings: [],
      allRecordsSorted: [],
      financialRows: [],
      financialSummary: {
        latestRow: null,
        firstRow: null,
        peakRevenueRow: null,
        reportedYearCount: 0,
        missingYearCount: 0,
        conflictingYearCount: 0,
        lossYears: [],
        cumulativeRevenueInr: null,
        cumulativeProfitInr: null,
        revenueMultiple: null,
        revenueCagrPct: null,
        cagrSpanYears: null,
        hasPartialFirstYear: false,
      },
      timelineGroups: [],
      issues: [],
      issueCounts: { error: 0, suspect: 0, variation: 0, coverage: 0 },
      story: {
        headline: `No filings available for ${validation.companyName}`,
        summaryParagraph: 'The dataset loaded cleanly, but the "filings" array is empty.',
        chapters: [],
        highlights: [],
        caveats: [],
        milestones: [],
        incorporationDateIso: null,
        initialCapitalInr: null,
        foundingDirectors: [],
        latestKnownDirectors: [],
        latestKnownShareholders: null,
        totalEquityRaisedInr: null,
        equityAllotmentCount: 0,
      },
      availableCalendarYears: [],
      availableForms: [],
    };
  }

  const normalized = normalizeRecords(validation.records);
  const dedup = deduplicateRecords(normalized);
  const financials = buildFinancials(dedup.records);
  const issues = detectAnomalies({
    records: dedup.records,
    suppressedDuplicates: dedup.suppressedDuplicates,
    conflictingIdGroups: dedup.conflictingIdGroups,
    outOfOrderTransitions: dedup.outOfOrderTransitions,
    financialRows: financials.rows,
    financialSummary: financials.summary,
    unresolvedConflictYears: financials.unresolvedConflictYears,
  });

  // Dynamically flag YoY growth percentages whose own FY or preceding FY carries a suspected
  // unit/data anomaly so extreme percentages are never shown as ordinary green/red indicators.
  for (let i = 0; i < financials.rows.length; i++) {
    const row = financials.rows[i];
    if (!row || row.status !== 'reported') continue;
    const prevRow = i > 0 ? financials.rows[i - 1] ?? null : null;

    const selfSuspect = row.issues.find(
      (iss) =>
        iss.category === 'suspect' &&
        (iss.id.startsWith('sus-unit') || iss.id.startsWith('sus-neg-rev'))
    );
    const prevSuspect =
      prevRow && prevRow.status === 'reported'
        ? prevRow.issues.find(
            (iss) =>
              iss.category === 'suspect' &&
              (iss.id.startsWith('sus-unit') || iss.id.startsWith('sus-neg-rev'))
          )
        : undefined;

    if (selfSuspect) {
      row.yoyCaution = {
        kind: 'self_anomaly',
        affectedFy: row.financialYear,
        affectedFilingId: row.activeFiling?.id ?? null,
        reason: selfSuspect.id.startsWith('sus-unit')
          ? `Reported unit in this year is flagged for possible mislabeling (${row.activeFiling?.rawUnit ?? 'check unit'}). Verify before relying on YoY change.`
          : 'This period contains a flagged revenue anomaly. Verify before relying on YoY change.',
      };
    } else if (prevSuspect && prevRow) {
      row.yoyCaution = {
        kind: 'prior_anomaly',
        affectedFy: prevRow.financialYear,
        affectedFilingId: prevRow.activeFiling?.id ?? null,
        reason: prevSuspect.id.startsWith('sus-unit')
          ? `Prior year (${prevRow.financialYear}${prevRow.activeFiling ? `, ${prevRow.activeFiling.id}` : ''}) has a suspected unit mismatch, which artificially distorts this YoY base.`
          : `Prior year (${prevRow.financialYear}) has a flagged anomaly that distorts this YoY comparison.`,
      };
    }
  }

  for (const w of validation.topLevelWarnings) {
    issues.unshift({
      id: `top-warn-${w.slice(0, 12)}`,
      category: 'variation',
      severity: 'info',
      title: 'Top-level dataset notice',
      description: w,
      whyItMatters: 'Missing optional metadata may limit headers or labels.',
      handling: 'Applied a safe fallback label without modifying records.',
      action: 'noted',
      affectedFilingIds: [],
      affectedRowKeys: [],
      affectedFinancialYears: [],
    });
  }

  const timelineGroups = buildTimeline(dedup.records, issues);
  const story = generateCompanyStory({
    companyName: validation.companyName,
    records: dedup.records,
    financialRows: financials.rows,
    financialSummary: financials.summary,
    issues,
  });

  const issueCounts: Record<AnomalyCategory, number> = {
    error: 0,
    suspect: 0,
    variation: 0,
    coverage: 0,
  };
  for (const iss of issues) {
    issueCounts[iss.category] += 1;
  }

  const allRecordsSorted = [...dedup.records].sort((a, b) => {
    if (a.filedIso && b.filedIso) {
      const cmp = b.filedIso.localeCompare(a.filedIso); // newest first in explorer
      if (cmp !== 0) return cmp;
    } else if (a.filedIso) {
      return -1;
    } else if (b.filedIso) {
      return 1;
    }
    return a.id.localeCompare(b.id) || a.rawIndex - b.rawIndex;
  });

  const availableCalendarYears = [
    ...new Set(
      dedup.records
        .map((r) => r.filedCalendarYear)
        .filter((y): y is number => y !== null)
    ),
  ].sort((a, b) => b - a);

  const availableForms = [...new Set(dedup.records.map((r) => r.form))].sort();

  return {
    kind: 'ready',
    companyName: validation.companyName,
    datasetNote: validation.datasetNote,
    sourceLabel,
    rawCount: validation.records.length,
    activeCount: dedup.records.filter((r) => r.status === 'active').length,
    suppressedDuplicateCount: dedup.suppressedDuplicates.length,
    filings: dedup.records,
    allRecordsSorted,
    financialRows: financials.rows,
    financialSummary: financials.summary,
    timelineGroups,
    issues,
    issueCounts,
    story,
    availableCalendarYears,
    availableForms,
  };
}

