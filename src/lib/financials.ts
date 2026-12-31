import type {
  FinancialSummary,
  FinancialYearRow,
  NormalizedFiling,
} from '../types/filings';
import { daysBetweenIso } from './normalize';

export interface FinancialsResult {
  rows: FinancialYearRow[];
  summary: FinancialSummary;
  unresolvedConflictYears: Array<{ financialYear: string; filings: NormalizedFiling[] }>;
}

function formatFyFromStart(startYear: number): string {
  const nextTwo = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${nextTwo}`;
}

function safePctChange(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

/**
 * Resolves multiple Accounts filings for the same FY:
 * - Unresolved conflicting_duplicate rows exclude the FY from calculations.
 * - Distinct IDs where one or more carry an explicit "Revised" note select the latest unique revised filing.
 * - Distinct IDs with identical normalized financial payloads pick the latest ISO record silently.
 * - Distinct IDs with conflicting numbers and NO clear "Revised" marker exclude the FY as an unresolved conflict.
 */
export function buildFinancials(records: NormalizedFiling[]): FinancialsResult {
  const accountsRecords = records.filter(
    (r) =>
      r.form === 'Accounts' &&
      r.status !== 'invalid' &&
      r.status !== 'duplicate_suppressed' &&
      r.financialYear !== null &&
      r.financialYearStart !== null
  );

  // Locate earliest valid Incorporation date to detect partial first FY
  const incorpDate =
    records
      .filter((r) => r.form === 'Incorporation' && r.status === 'active' && r.filedIso !== null)
      .map((r) => r.filedIso as string)
      .sort()[0] ?? null;

  const byFy = new Map<number, NormalizedFiling[]>();
  for (const r of accountsRecords) {
    const start = r.financialYearStart as number;
    const list = byFy.get(start) ?? [];
    list.push(r);
    byFy.set(start, list);
  }

  const startYears = [...byFy.keys()].sort((a, b) => a - b);
  const rows: FinancialYearRow[] = [];
  const unresolvedConflictYears: Array<{ financialYear: string; filings: NormalizedFiling[] }> = [];

  if (startYears.length === 0) {
    return {
      rows: [],
      summary: {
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
      unresolvedConflictYears,
    };
  }

  const minYear = startYears[0] as number;
  const maxYear = startYears[startYears.length - 1] as number;

  for (let start = minYear; start <= maxYear; start++) {
    const fy = formatFyFromStart(start);
    const fyRecords = byFy.get(start) ?? [];

    if (fyRecords.length === 0) {
      rows.push({
        financialYear: fy,
        startYear: start,
        status: 'missing',
        activeFiling: null,
        supersededFilings: [],
        conflictingFilings: [],
        revenueInr: null,
        profitInr: null,
        marginPct: null,
        revYoYPct: null,
        revYoYReason: 'unavailable',
        profitYoYPct: null,
        profitYoYReason: 'unavailable',
        yoyCaution: null,
        multiYearRevChange: null,
        filingLagDays: null,
        isPartialYear: false,
        partialYearDays: null,
        hasRevision: false,
        revisionDelta: null,
        issues: [],
      });
      continue;
    }

    const hasSameIdConflict = fyRecords.some((r) => r.status === 'conflicting_duplicate');
    const numericSignatures = new Set(fyRecords.map((r) => `${r.revenueInr}|${r.profitInr}`));

    let activeFiling: NormalizedFiling | null = null;
    const supersededFilings: NormalizedFiling[] = [];
    const conflictingFilings: NormalizedFiling[] = [];
    let isConflict = false;

    if (hasSameIdConflict) {
      isConflict = true;
      conflictingFilings.push(...fyRecords);
    } else if (fyRecords.length === 1) {
      activeFiling = fyRecords[0] ?? null;
    } else if (numericSignatures.size === 1) {
      // Identical normalized numbers under different IDs — keep the latest filed
      const sorted = [...fyRecords].sort((a, b) =>
        (b.filedIso ?? '').localeCompare(a.filedIso ?? '')
      );
      activeFiling = sorted[0] ?? null;
      for (const s of sorted.slice(1)) {
        s.status = 'superseded_revision';
        s.supersededByRowKey = activeFiling?.rowKey ?? null;
        supersededFilings.push(s);
      }
    } else {
      // Multiple distinct numbers for the same FY — check for unambiguous "Revised" marker
      const revised = fyRecords
        .filter((r) => r.isRevisedNote)
        .sort((a, b) => (b.filedIso ?? '').localeCompare(a.filedIso ?? '') || b.id.localeCompare(a.id));

      if (revised.length === 1) {
        activeFiling = revised[0] ?? null;
        for (const r of fyRecords) {
          if (activeFiling && r.rowKey !== activeFiling.rowKey) {
            r.status = 'superseded_revision';
            r.supersededByRowKey = activeFiling.rowKey;
            supersededFilings.push(r);
          }
        }
      } else if (revised.length > 1) {
        const latestRev = revised[0];
        const secondRev = revised[1];
        if (latestRev && secondRev && latestRev.filedIso && secondRev.filedIso && latestRev.filedIso > secondRev.filedIso) {
          activeFiling = latestRev;
          for (const r of fyRecords) {
            if (r.rowKey !== activeFiling.rowKey) {
              r.status = 'superseded_revision';
              r.supersededByRowKey = activeFiling.rowKey;
              supersededFilings.push(r);
            }
          }
        } else {
          // Ambiguous multiple revisions on same date or missing dates
          isConflict = true;
          for (const r of fyRecords) {
            r.status = 'conflicting_duplicate';
            conflictingFilings.push(r);
          }
        }
      } else {
        // Conflicting Accounts for the same FY with no "Revised" note -> exclude from calculations
        isConflict = true;
        for (const r of fyRecords) {
          r.status = 'conflicting_duplicate';
          conflictingFilings.push(r);
        }
      }
    }

    if (isConflict) {
      unresolvedConflictYears.push({ financialYear: fy, filings: conflictingFilings });
      rows.push({
        financialYear: fy,
        startYear: start,
        status: 'conflict',
        activeFiling: null,
        supersededFilings: [],
        conflictingFilings,
        revenueInr: null,
        profitInr: null,
        marginPct: null,
        revYoYPct: null,
        revYoYReason: 'unavailable',
        profitYoYPct: null,
        profitYoYReason: 'unavailable',
        yoyCaution: null,
        multiYearRevChange: null,
        filingLagDays: null,
        isPartialYear: false,
        partialYearDays: null,
        hasRevision: false,
        revisionDelta: null,
        issues: [],
      });
      continue;
    }

    const rev = activeFiling?.revenueInr ?? null;
    const prof = activeFiling?.profitInr ?? null;
    const marginPct = rev !== null && rev > 0 && prof !== null ? (prof / rev) * 100 : null;

    const fyEndIso = `${start + 1}-03-31`;
    const fyStartIso = `${start}-04-01`;
    const filingLagDays = activeFiling?.filedIso ? daysBetweenIso(fyEndIso, activeFiling.filedIso) : null;

    let isPartialYear = false;
    let partialYearDays: number | null = null;
    if (incorpDate && incorpDate > fyStartIso && incorpDate <= fyEndIso) {
      isPartialYear = true;
      const diff = daysBetweenIso(incorpDate, fyEndIso);
      partialYearDays = diff !== null ? diff + 1 : null; // inclusive of incorporation date
    }

    let revisionDelta: FinancialYearRow['revisionDelta'] = null;
    if (supersededFilings.length > 0 && activeFiling && rev !== null && prof !== null) {
      const prior = [...supersededFilings].sort((a, b) =>
        (a.filedIso ?? '').localeCompare(b.filedIso ?? '')
      )[0];
      if (prior && prior.revenueInr !== null && prior.profitInr !== null) {
        const revDelta = rev - prior.revenueInr;
        const profDelta = prof - prior.profitInr;
        revisionDelta = {
          fromId: prior.id,
          revenueDeltaInr: revDelta,
          revenueDeltaPct: prior.revenueInr > 0 ? (revDelta / prior.revenueInr) * 100 : null,
          profitDeltaInr: profDelta,
          profitDeltaPct: prior.profitInr > 0 ? (profDelta / prior.profitInr) * 100 : null,
        };
      }
    }

    rows.push({
      financialYear: fy,
      startYear: start,
      status: 'reported',
      activeFiling,
      supersededFilings,
      conflictingFilings: [],
      revenueInr: rev,
      profitInr: prof,
      marginPct,
      revYoYPct: null,
      revYoYReason: 'unavailable',
      profitYoYPct: null,
      profitYoYReason: 'unavailable',
      yoyCaution: null,
      multiYearRevChange: null,
      filingLagDays,
      isPartialYear,
      partialYearDays,
      hasRevision: supersededFilings.length > 0,
      revisionDelta,
      issues: [],
    });
  }

  // Compute YoY only across valid consecutive reported years
  let lastReportedRow: FinancialYearRow | null = null;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.status !== 'reported' || row.revenueInr === null || row.profitInr === null) {
      continue;
    }

    const immediatePrev = i > 0 ? rows[i - 1] ?? null : null;
    if (immediatePrev && immediatePrev.status === 'conflict') {
      row.revYoYReason = 'conflicting_prior_year';
      row.profitYoYReason = 'conflicting_prior_year';
      lastReportedRow = row;
      continue;
    }

    if (immediatePrev && immediatePrev.status === 'missing') {
      row.revYoYReason = 'missing_prior_year';
      row.profitYoYReason = 'missing_prior_year';
      if (lastReportedRow !== null) {
        const span = row.startYear - lastReportedRow.startYear;
        if (span >= 2 && lastReportedRow.revenueInr !== null && lastReportedRow.revenueInr > 0) {
          const multiPct = safePctChange(row.revenueInr, lastReportedRow.revenueInr);
          if (multiPct !== null) {
            row.multiYearRevChange = {
              fromFy: lastReportedRow.financialYear,
              yearsSpan: span,
              pct: multiPct,
            };
          }
        }
      }
      lastReportedRow = row;
      continue;
    }

    if (lastReportedRow === null) {
      row.revYoYReason = 'first_year';
      row.profitYoYReason = 'first_year';
      lastReportedRow = row;
      continue;
    }

    if (
      immediatePrev &&
      immediatePrev.status === 'reported' &&
      immediatePrev.revenueInr !== null &&
      immediatePrev.profitInr !== null
    ) {
      // Revenue YoY
      if (immediatePrev.revenueInr <= 0) {
        row.revYoYReason = 'non_positive_prior_base';
      } else {
        row.revYoYPct = safePctChange(row.revenueInr, immediatePrev.revenueInr);
        row.revYoYReason = row.revYoYPct !== null ? 'ok' : 'unavailable';
      }

      // Profit YoY (avoid misleading % across loss/profit sign flips or <= 0 base)
      if (immediatePrev.profitInr <= 0) {
        row.profitYoYReason =
          row.profitInr >= 0 ? 'sign_change' : 'non_positive_prior_base';
      } else if (row.profitInr < 0) {
        row.profitYoYReason = 'sign_change';
      } else {
        row.profitYoYPct = safePctChange(row.profitInr, immediatePrev.profitInr);
        row.profitYoYReason = row.profitYoYPct !== null ? 'ok' : 'unavailable';
      }
    }

    lastReportedRow = row;
  }

  const reportedRows = rows.filter(
    (r) => r.status === 'reported' && r.revenueInr !== null && r.profitInr !== null
  );
  const firstRow = reportedRows[0] ?? null;
  const latestRow = reportedRows[reportedRows.length - 1] ?? null;
  const peakRevenueRow =
    reportedRows.reduce<FinancialYearRow | null>((best, curr) => {
      if (!best) return curr;
      return (curr.revenueInr ?? -Infinity) > (best.revenueInr ?? -Infinity) ? curr : best;
    }, null) ?? null;

  const lossYears = reportedRows
    .filter((r) => (r.profitInr ?? 0) < 0)
    .map((r) => r.financialYear);

  const cumulativeRevenueInr =
    reportedRows.length > 0
      ? reportedRows.reduce((sum, r) => sum + (r.revenueInr ?? 0), 0)
      : null;
  const cumulativeProfitInr =
    reportedRows.length > 0
      ? reportedRows.reduce((sum, r) => sum + (r.profitInr ?? 0), 0)
      : null;

  let revenueMultiple: number | null = null;
  let revenueCagrPct: number | null = null;
  let cagrSpanYears: number | null = null;
  if (
    firstRow &&
    latestRow &&
    firstRow.startYear < latestRow.startYear &&
    firstRow.revenueInr !== null &&
    latestRow.revenueInr !== null &&
    firstRow.revenueInr > 0 &&
    latestRow.revenueInr > 0
  ) {
    cagrSpanYears = latestRow.startYear - firstRow.startYear;
    revenueMultiple = latestRow.revenueInr / firstRow.revenueInr;
    revenueCagrPct = (Math.pow(revenueMultiple, 1 / cagrSpanYears) - 1) * 100;
  }

  return {
    rows,
    summary: {
      latestRow,
      firstRow,
      peakRevenueRow,
      reportedYearCount: reportedRows.length,
      missingYearCount: rows.filter((r) => r.status === 'missing').length,
      conflictingYearCount: rows.filter((r) => r.status === 'conflict').length,
      lossYears,
      cumulativeRevenueInr,
      cumulativeProfitInr,
      revenueMultiple,
      revenueCagrPct,
      cagrSpanYears,
      hasPartialFirstYear: Boolean(firstRow?.isPartialYear),
    },
    unresolvedConflictYears,
  };
}

