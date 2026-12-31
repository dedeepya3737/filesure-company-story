import type {
  AnomalyCategory,
  DataQualityIssue,
  FinancialSummary,
  FinancialUnit,
  FinancialYearRow,
  HypotheticalUnitScale,
  NormalizedFiling,
} from '../types/filings';
import { formatDateReadable, formatFyLabel, formatInrCompact, formatInrExact, formatRawAmountWithUnit } from '../utils/format';
import type { OutOfOrderTransition } from './deduplicate';
import { convertToInr, daysBetweenIso } from './normalize';

export interface AnomalyInput {
  records: NormalizedFiling[];
  suppressedDuplicates: NormalizedFiling[];
  conflictingIdGroups: Array<{ id: string; records: NormalizedFiling[] }>;
  outOfOrderTransitions: OutOfOrderTransition[];
  financialRows: FinancialYearRow[];
  financialSummary: FinancialSummary;
  unresolvedConflictYears: Array<{ financialYear: string; filings: NormalizedFiling[] }>;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  }
  return sorted[mid] ?? 0;
}

function inRange(val: number, min: number, max: number): boolean {
  return val >= min && val <= max;
}

function detectHypotheticalUnitMismatch(
  row: FinancialYearRow,
  prevReported: FinancialYearRow | null,
  nextReported: FinancialYearRow | null,
  summary: FinancialSummary
): HypotheticalUnitScale | null {
  const active = row.activeFiling;
  if (!active || !active.unit || active.rawRevenue === null || active.rawProfit === null) {
    return null;
  }
  const rev = row.revenueInr;
  if (rev === null || rev <= 0) return null;

  // Test scaling by ×100 (lakhs -> crores) or ÷100 (crores -> lakhs)
  const candidates: Array<{ unit: FinancialUnit; factor: number }> = [];
  if (active.unit === 'lakhs') candidates.push({ unit: 'crores', factor: 100 });
  if (active.unit === 'crores') candidates.push({ unit: 'lakhs', factor: 0.01 });
  if (active.unit === 'rupees') {
    candidates.push({ unit: 'lakhs', factor: 100_000 });
    candidates.push({ unit: 'crores', factor: 10_000_000 });
  }

  const prevRev = prevReported?.revenueInr ?? null;
  const nextRev = nextReported?.revenueInr ?? null;

  // Ensure the reported figure actually looks starkly discontinuous against neighbor(s)
  const starkDropVsPrev = prevRev !== null && prevRev > 0 && rev / prevRev < 0.15;
  const starkJumpToNext = nextRev !== null && nextRev > 0 && nextRev / rev > 6;
  const starkJumpVsPrev = prevRev !== null && prevRev > 0 && rev / prevRev > 15;
  const starkDropToNext = nextRev !== null && nextRev > 0 && nextRev / rev < 0.07;

  if (!starkDropVsPrev && !starkJumpToNext && !starkJumpVsPrev && !starkDropToNext) {
    return null;
  }

  for (const cand of candidates) {
    const hypRev = convertToInr(active.rawRevenue, cand.unit);
    const hypProf = convertToInr(active.rawProfit, cand.unit);

    const prevOk =
      prevRev === null || prevRev <= 0 ? null : inRange(hypRev / prevRev, 0.4, 3.0);
    const nextOk =
      nextRev === null || nextRev <= 0 ? null : inRange(nextRev / hypRev, 0.4, 3.0);

    const betweenOk =
      prevRev !== null &&
      nextRev !== null &&
      prevRev <= nextRev &&
      hypRev >= prevRev * 0.85 &&
      hypRev <= nextRev * 1.15;

    const plausiblyFixed =
      betweenOk ||
      (prevOk === true && nextOk === true) ||
      (prevOk === true && nextOk === null) ||
      (prevOk === null && nextOk === true);

    if (plausiblyFixed) {
      const hypPrevYoY =
        prevReported &&
        prevReported.startYear === row.startYear - 1 &&
        prevRev !== null &&
        prevRev > 0
          ? ((hypRev - prevRev) / prevRev) * 100
          : null;
      const hypNextYoY =
        nextReported &&
        nextReported.startYear === row.startYear + 1 &&
        nextRev !== null &&
        nextRev > 0
          ? ((nextRev - hypRev) / hypRev) * 100
          : null;

      return {
        reportedUnit: active.unit,
        suggestedUnit: cand.unit,
        hypotheticalRevenueInr: hypRev,
        hypotheticalProfitInr: hypProf,
        hypotheticalPrevRevYoY: hypPrevYoY,
        hypotheticalNextRevYoY: hypNextYoY,
        hypotheticalCumulativeRevenueInr:
          summary.cumulativeRevenueInr !== null
            ? summary.cumulativeRevenueInr - rev + hypRev
            : null,
        hypotheticalCumulativeProfitInr:
          summary.cumulativeProfitInr !== null && row.profitInr !== null
            ? summary.cumulativeProfitInr - row.profitInr + hypProf
            : null,
        marginUnchangedPct: row.marginPct,
      };
    }
  }

  return null;
}

export function detectAnomalies(input: AnomalyInput): DataQualityIssue[] {
  const issues: DataQualityIssue[] = [];
  const {
    records,
    suppressedDuplicates,
    conflictingIdGroups,
    outOfOrderTransitions,
    financialRows,
    financialSummary,
    unresolvedConflictYears,
  } = input;

  let seq = 1;
  const nextId = (prefix: string) => `${prefix}-${seq++}`;

  // 1) Invalid / malformed records & validation errors
  for (const r of records) {
    if (r.validationErrors.length > 0) {
      issues.push({
        id: nextId('err-val'),
        category: 'error',
        severity: 'high',
        title: `Invalid or incomplete record (${r.id})`,
        description: r.validationErrors.join(' '),
        whyItMatters:
          'Missing required fields, invalid calendar dates, or unsupported units prevent reliable normalization and calculations.',
        handling:
          r.status === 'invalid'
            ? 'Excluded from calculations and retained in the Filing Explorer for inspection.'
            : 'Flagged while retaining any valid fields for review.',
        action: r.status === 'invalid' ? 'excluded' : 'flagged',
        affectedFilingIds: [r.id],
        affectedRowKeys: [r.rowKey],
        affectedFinancialYears: r.financialYear ? [r.financialYear] : [],
        originalValue: JSON.stringify(r.rawRecord),
      });
    }
  }

  // 2) Exact duplicate filings suppressed
  for (const dup of suppressedDuplicates) {
    const canonical = records.find((r) => r.rowKey === dup.duplicateOfRowKey);
    const affectedFys = dup.financialYear ? [dup.financialYear] : [];
    issues.push({
      id: nextId('err-dup'),
      category: 'error',
      severity: 'medium',
      title: `Exact duplicate filing detected (${dup.id})`,
      description: `${dup.form} filing ${dup.id}${
        dup.financialYear ? ` for ${formatFyLabel(dup.financialYear)}` : ''
      } appears more than once with identical normalized payload (raw indices ${
        canonical ? canonical.rawIndex + 1 : '?'
      } and ${dup.rawIndex + 1}).`,
      whyItMatters:
        'Counting duplicate records twice would overstate financial totals and clutter the company timeline.',
      handling:
        'Excluded the duplicate copy from calculations and timeline; retained the canonical ISO-dated record and logged the suppressed copy for transparency.',
      action: 'excluded',
      affectedFilingIds: [dup.id],
      affectedRowKeys: canonical ? [canonical.rowKey, dup.rowKey] : [dup.rowKey],
      affectedFinancialYears: affectedFys,
      originalValue: `Raw date "${dup.rawFiled ?? '—'}" (row #${dup.rawIndex + 1})`,
      normalizedValue: canonical
        ? `Kept canonical row #${canonical.rawIndex + 1} (${canonical.filedIso ?? '—'})`
        : undefined,
    });
  }

  // 3) Non-ISO date format normalized safely
  const slashDateRecords = records.filter((r) => r.dateFormatVariant === 'dmy_slash' && r.filedIso);
  for (const r of slashDateRecords) {
    issues.push({
      id: nextId('err-date'),
      category: 'error',
      severity: 'info',
      title: `Inconsistent date format normalized (${r.id})`,
      description: `Filing ${r.id} (raw row #${r.rawIndex + 1}) used DD/MM/YYYY format ("${r.rawFiled}") instead of ISO YYYY-MM-DD.`,
      whyItMatters:
        'Mixed date formats break chronological sorting, exact duplicate matching, and date-based filtering.',
      handling:
        'Safely parsed and normalized to ISO YYYY-MM-DD while preserving the original raw string.',
      action: 'corrected',
      affectedFilingIds: [r.id],
      affectedRowKeys: [r.rowKey],
      affectedFinancialYears: r.financialYear ? [r.financialYear] : [],
      originalValue: r.rawFiled ?? undefined,
      normalizedValue: r.filedIso ?? undefined,
    });
  }

  // 4) Out-of-order raw array
  if (outOfOrderTransitions.length > 0) {
    const affectedIds = [
      ...new Set(outOfOrderTransitions.flatMap((t) => [t.prevId, t.currId])),
    ];
    const affectedKeys = records
      .filter((r) => affectedIds.includes(r.id))
      .map((r) => r.rowKey);
    const details = outOfOrderTransitions
      .slice(0, 5)
      .map(
        (t) =>
          `${t.prevId} (${t.prevFiledIso}, row #${t.prevIndex + 1}) precedes ${t.currId} (${t.currFiledIso}, row #${t.currIndex + 1})`
      )
      .join('; ');
    issues.push({
      id: nextId('err-order'),
      category: 'error',
      severity: 'info',
      title: `Dataset records were not in chronological order`,
      description: `Detected ${outOfOrderTransitions.length} out-of-order filing date transition(s) in the raw JSON array: ${details}.`,
      whyItMatters:
        'Displaying raw array order can scramble the company story (for example, showing events out of sequence).',
      handling:
        'Automatically sorted the timeline by normalized filing date (with ID tie-breaking) and the financial series by financial year.',
      action: 'corrected',
      affectedFilingIds: affectedIds,
      affectedRowKeys: affectedKeys,
      affectedFinancialYears: [],
    });
  }

  // 5) Conflicting duplicate IDs
  for (const group of conflictingIdGroups) {
    const fys = [...new Set(group.records.map((r) => r.financialYear).filter((x): x is string => Boolean(x)))];
    issues.push({
      id: nextId('sus-conflict-id'),
      category: 'suspect',
      severity: 'high',
      title: `Conflicting duplicate records share ID ${group.id}`,
      description: `${group.records.length} records share filing ID "${group.id}" but contain different values or dates.`,
      whyItMatters:
        'Choosing one version arbitrarily could silently report incorrect financial figures.',
      handling:
        'Preserved every conflicting record for inspection and excluded unresolved conflicting financial values from totals, KPIs, and YoY growth.',
      action: 'excluded',
      affectedFilingIds: [group.id],
      affectedRowKeys: group.records.map((r) => r.rowKey),
      affectedFinancialYears: fys,
      originalValue: group.records
        .map((r) =>
          r.form === 'Accounts'
            ? `Rev ${formatRawAmountWithUnit(r.rawRevenue, r.rawUnit)}, Prof ${formatRawAmountWithUnit(r.rawProfit, r.rawUnit)} (${r.rawFiled})`
            : `${r.form} (${r.rawFiled})`
        )
        .join(' vs. '),
    });
  }

  // 6) Unresolved conflicting Accounts for same FY (different IDs, no clear Revised marker)
  const sameIdKeys = new Set(
    conflictingIdGroups.flatMap((g) => g.records.map((r) => r.rowKey))
  );
  for (const conflictFy of unresolvedConflictYears) {
    const alreadyCovered = conflictFy.filings.every((f) => sameIdKeys.has(f.rowKey));
    if (alreadyCovered) continue;
    issues.push({
      id: nextId('sus-conflict-fy'),
      category: 'suspect',
      severity: 'high',
      title: `Conflicting Accounts for ${formatFyLabel(conflictFy.financialYear)}`,
      description: `Found ${conflictFy.filings.length} Accounts filings (${conflictFy.filings
        .map((f) => f.id)
        .join(', ')}) for ${formatFyLabel(
        conflictFy.financialYear
      )} with different financial figures and no unambiguous "Revised" marker.`,
      whyItMatters:
        'Without clear revision metadata, picking one filing over another risks misstating the period.',
      handling:
        'Preserved all conflicting filings for transparency and excluded this financial year from totals and YoY calculations pending human verification.',
      action: 'excluded',
      affectedFilingIds: conflictFy.filings.map((f) => f.id),
      affectedRowKeys: conflictFy.filings.map((f) => f.rowKey),
      affectedFinancialYears: [conflictFy.financialYear],
    });
  }

  // 7) Unknown filing categories
  const unknownForms = records.filter((r) => r.form !== 'Malformed record' && !r.isKnownForm && r.status === 'active');
  for (const r of unknownForms) {
    issues.push({
      id: nextId('sus-form'),
      category: 'suspect',
      severity: 'medium',
      title: `Unrecognized filing category "${r.form}" (${r.id})`,
      description: `Filing ${r.id} uses form type "${r.form}", which is not in the known MCA summary categories.`,
      whyItMatters:
        'Specialized filing types may carry domain meaning that generic rendering cannot fully summarize.',
      handling:
        'Retained in the timeline and Filing Explorer with a generic label and expandable raw JSON so no data is dropped.',
      action: 'retained',
      affectedFilingIds: [r.id],
      affectedRowKeys: [r.rowKey],
      affectedFinancialYears: r.financialYear ? [r.financialYear] : [],
    });
  }

  // 8) Negative revenue check
  for (const r of records) {
    if (r.form === 'Accounts' && r.status === 'active' && r.revenueInr !== null && r.revenueInr < 0) {
      issues.push({
        id: nextId('sus-neg-rev'),
        category: 'suspect',
        severity: 'high',
        title: `Negative revenue reported (${r.id})`,
        description: `${formatFyLabel(r.financialYear)} reports negative revenue of ${formatInrCompact(r.revenueInr)}.`,
        whyItMatters:
          'Negative top-line revenue is unusual and causes profit margin ratios to be uninformative.',
        handling:
          'Retained as reported, suppressed margin percentage, and flagged for verification.',
        action: 'flagged',
        affectedFilingIds: [r.id],
        affectedRowKeys: [r.rowKey],
        affectedFinancialYears: r.financialYear ? [r.financialYear] : [],
      });
    }
  }

  // 9) Suspected financial anomaly / unit mismatch (e.g., S1239)
  const reportedRows = financialRows.filter((r) => r.status === 'reported');
  for (let i = 0; i < reportedRows.length; i++) {
    const row = reportedRows[i];
    if (!row || !row.activeFiling) continue;
    const prev = i > 0 ? reportedRows[i - 1] ?? null : null;
    const next = i < reportedRows.length - 1 ? reportedRows[i + 1] ?? null : null;

    const hyp = detectHypotheticalUnitMismatch(row, prev, next, financialSummary);
    if (hyp) {
      const prevStr =
        prev && prev.revenueInr !== null
          ? `${formatFyLabel(prev.financialYear)}: ${formatInrCompact(prev.revenueInr)}`
          : null;
      const nextStr =
        next && next.revenueInr !== null
          ? `${formatFyLabel(next.financialYear)}: ${formatInrCompact(next.revenueInr)}`
          : null;
      const neighborContext = [prevStr, nextStr].filter(Boolean).join('; ');
      const marginNote =
        row.marginPct !== null
          ? ` Notably, its profit margin (${row.marginPct.toFixed(2)}%) remains closely aligned with adjacent periods because multiplying both revenue and profit by the same factor leaves margin unchanged.`
          : '';

      issues.push({
        id: nextId('sus-unit'),
        category: 'suspect',
        severity: 'high',
        title: `Possible unit mismatch in ${formatFyLabel(row.financialYear)} (${row.activeFiling.id})`,
        description: `As reported (${formatRawAmountWithUnit(
          row.activeFiling.rawRevenue,
          row.activeFiling.rawUnit
        )} revenue, ${formatRawAmountWithUnit(
          row.activeFiling.rawProfit,
          row.activeFiling.rawUnit
        )} profit), ${formatFyLabel(row.financialYear)} normalizes to ${formatInrCompact(
          row.revenueInr
        )} revenue—sharply out of line with neighboring years (${neighborContext}).${marginNote}`,
        whyItMatters:
          'A mislabeled unit (e.g., "lakhs" instead of "crores") causes artificial crashes and extreme YoY spikes in both the affected year and the following year.',
        handling:
          'Retained the original reported values in all charts, tables, and totals. Do not assume the unit is wrong without verifying the signed statutory filing. A hypothetical comparison is available in the expandable note beneath the Financials chart.',
        action: 'flagged',
        affectedFilingIds: [row.activeFiling.id],
        affectedRowKeys: [row.activeFiling.rowKey],
        affectedFinancialYears: [row.financialYear],
        originalValue: `Rev ${formatRawAmountWithUnit(row.activeFiling.rawRevenue, row.activeFiling.rawUnit)}, Prof ${formatRawAmountWithUnit(row.activeFiling.rawProfit, row.activeFiling.rawUnit)}`,
        normalizedValue: `Rev ${formatInrExact(row.revenueInr)}, Prof ${formatInrExact(row.profitInr)} (strictly as reported)`,
        hypotheticalScale: hyp,
      });
    } else if (
      row.revYoYPct !== null &&
      (row.revYoYPct <= -80 || row.revYoYPct >= 500) &&
      !prev?.isPartialYear
    ) {
      // Catch extreme jumps even when neighbor unit scaling doesn't explain it
      const prevSuspectUnit =
        prev &&
        detectHypotheticalUnitMismatch(
          prev,
          i > 1 ? reportedRows[i - 2] ?? null : null,
          row,
          financialSummary
        );
      if (!prevSuspectUnit) {
        issues.push({
          id: nextId('sus-spike'),
          category: 'suspect',
          severity: 'medium',
          title: `Unusual YoY revenue swing in ${formatFyLabel(row.financialYear)} (${row.activeFiling.id})`,
          description: `Revenue changed by ${row.revYoYPct >= 0 ? '+' : ''}${row.revYoYPct.toFixed(
            2
          )}% compared with ${prev ? formatFyLabel(prev.financialYear) : 'prior year'}.`,
          whyItMatters:
            'Large single-year swings may reflect genuine business changes, one-time events, or reporting mistakes.',
          handling: 'Retained as reported and highlighted for manual verification.',
          action: 'flagged',
          affectedFilingIds: [row.activeFiling.id],
          affectedRowKeys: [row.activeFiling.rowKey],
          affectedFinancialYears: [row.financialYear],
        });
      }
    }
  }

  // 10) Potential loan chronology inconsistency (careful wording — no unique loan ID!)
  const activeLoans = records.filter(
    (r) =>
      r.status === 'active' &&
      (r.form === 'Loan registered' || r.form === 'Loan repaid') &&
      r.filedIso !== null
  );
  const loanGroups = new Map<string, NormalizedFiling[]>();
  for (const r of activeLoans) {
    const key = `${(r.lender ?? 'unknown').toLowerCase()}|${r.amountInr ?? 'unknown'}`;
    const list = loanGroups.get(key) ?? [];
    list.push(r);
    loanGroups.set(key, list);
  }
  for (const group of loanGroups.values()) {
    const registered = group
      .filter((r) => r.form === 'Loan registered')
      .sort((a, b) => (a.filedIso ?? '').localeCompare(b.filedIso ?? ''));
    const repaid = group
      .filter((r) => r.form === 'Loan repaid')
      .sort((a, b) => (a.filedIso ?? '').localeCompare(b.filedIso ?? ''));

    for (const rep of repaid) {
      if (registered.length === 0) {
        issues.push({
          id: nextId('sus-loan-noreg'),
          category: 'suspect',
          severity: 'info',
          title: `Loan repayment without matching registration (${rep.id})`,
          description: `A loan repayment filing (${rep.id}, filed ${formatDateReadable(
            rep.filedIso
          )}, ${rep.lender ?? 'unspecified lender'}, ${formatInrCompact(
            rep.amountInr
          )}) has no matching registration record in this dataset.`,
          whyItMatters:
            'Without a registration filing or unique loan ID, the loan start date and tenure cannot be confirmed from this export.',
          handling: 'Retained as reported and flagged as incomplete loan context.',
          action: 'flagged',
          affectedFilingIds: [rep.id],
          affectedRowKeys: [rep.rowKey],
          affectedFinancialYears: [],
        });
      } else {
        const earliestReg = registered[0];
        if (earliestReg && earliestReg.filedIso && rep.filedIso && rep.filedIso < earliestReg.filedIso) {
          const gapDays = daysBetweenIso(rep.filedIso, earliestReg.filedIso);
          issues.push({
            id: nextId('sus-loan-order'),
            category: 'suspect',
            severity: 'high',
            title: `Potential loan chronology inconsistency (${rep.id} & ${earliestReg.id})`,
            description: `Repayment filing ${rep.id} (filed ${formatDateReadable(
              rep.filedIso
            )}) is dated ${
              gapDays !== null ? `${gapDays} days ` : ''
            }earlier than registration filing ${earliestReg.id} (filed ${formatDateReadable(
              earliestReg.filedIso
            )}) for the same lender ("${rep.lender ?? '—'}") and amount (${formatInrCompact(
              rep.amountInr
            )}). However, because the dataset has no unique loan/charge identifier, we cannot confirm both filings refer to the same loan, and filing dates may differ from actual transaction dates.`,
            whyItMatters:
              'A mis-entered year/date or delayed registration filing would change the true debt timeline and financing narrative.',
            handling:
              'Retained both filings at their reported filing dates without altering either date. Flagged for verification against original charge/bank documents.',
            action: 'flagged',
            affectedFilingIds: [earliestReg.id, rep.id],
            affectedRowKeys: [earliestReg.rowKey, rep.rowKey],
            affectedFinancialYears: [],
            originalValue: `Repaid filed: ${rep.filedIso} (${rep.id}) | Registered filed: ${earliestReg.filedIso} (${earliestReg.id})`,
          });
        }
      }
    }
  }

  // 11) Normal Variations: Revised statements
  for (const row of financialRows) {
    if (!row.hasRevision || !row.activeFiling || !row.revisionDelta) continue;
    const revSign = row.revisionDelta.revenueDeltaInr >= 0 ? '+' : '';
    const profSign = row.revisionDelta.profitDeltaInr >= 0 ? '+' : '';
    const revPctStr =
      row.revisionDelta.revenueDeltaPct !== null
        ? ` (${revSign}${row.revisionDelta.revenueDeltaPct.toFixed(2)}%)`
        : '';
    const profPctStr =
      row.revisionDelta.profitDeltaPct !== null
        ? ` (${profSign}${row.revisionDelta.profitDeltaPct.toFixed(2)}%)`
        : '';
    const orig = row.supersededFilings[0];

    issues.push({
      id: nextId('var-rev'),
      category: 'variation',
      severity: 'info',
      title: `Revised Accounts adopted for ${formatFyLabel(row.financialYear)}`,
      description: `Filing ${row.activeFiling.id} (filed ${formatDateReadable(
        row.activeFiling.filedIso
      )}, marked "${row.activeFiling.note ?? 'Revised'}") supersedes ${row.revisionDelta.fromId}${
        orig?.filedIso ? ` (filed ${formatDateReadable(orig.filedIso)})` : ''
      }. Adjustment: revenue ${revSign}${formatInrCompact(
        row.revisionDelta.revenueDeltaInr
      )}${revPctStr}, profit ${profSign}${formatInrCompact(
        row.revisionDelta.profitDeltaInr
      )}${profPctStr}.`,
      whyItMatters:
        'Companies legitimately revise financial statements; both original and revised filings should not be summed, and the original stays useful for auditability.',
      handling:
        'Used the valid revised filing in active calculations and charts while keeping the superseded filing viewable in the timeline and explorer.',
      action: 'superseded',
      affectedFilingIds: [row.revisionDelta.fromId, row.activeFiling.id],
      affectedRowKeys: [
        ...row.supersededFilings.map((s) => s.rowKey),
        row.activeFiling.rowKey,
      ],
      affectedFinancialYears: [row.financialYear],
      originalValue: orig
        ? `Rev ${formatInrExact(orig.revenueInr)}, Prof ${formatInrExact(orig.profitInr)} (${orig.id})`
        : undefined,
      normalizedValue: `Rev ${formatInrExact(row.revenueInr)}, Prof ${formatInrExact(row.profitInr)} (${row.activeFiling.id})`,
    });
  }

  // 12) Normal Variations: Mixed financial units across Accounts
  const unitSet = new Map<string, string[]>();
  for (const r of records) {
    if (r.form === 'Accounts' && r.status === 'active' && r.unit) {
      const list = unitSet.get(r.unit) ?? [];
      list.push(r.id);
      unitSet.set(r.unit, list);
    }
  }
  if (unitSet.size > 1) {
    const breakdown = [...unitSet.entries()]
      .map(([u, ids]) => `${u} (${ids.join(', ')})`)
      .join('; ');
    issues.push({
      id: nextId('var-units'),
      category: 'variation',
      severity: 'info',
      title: `Mixed reporting units normalized to INR`,
      description: `Accounts filings legitimately switch reporting scale across years: ${breakdown}.`,
      whyItMatters:
        'Mixing rupees, lakhs, and crores in raw comparisons produces misleading charts and growth calculations unless standardized.',
      handling:
        'Automatically converted every valid figure into INR for internal math, then formatted dynamically in ₹, Lakh, and Crore while preserving raw units.',
      action: 'corrected',
      affectedFilingIds: [...unitSet.values()].flat(),
      affectedRowKeys: records
        .filter((r) => r.form === 'Accounts' && r.status === 'active' && r.unit !== null)
        .map((r) => r.rowKey),
      affectedFinancialYears: [],
    });
  }

  // 13) Normal Variations: Valid null financial_year on corporate events
  const validNullFyEvents = records.filter(
    (r) =>
      r.status === 'active' &&
      r.form !== 'Accounts' &&
      r.form !== 'Annual return' &&
      r.financialYear === null
  );
  if (validNullFyEvents.length > 0) {
    issues.push({
      id: nextId('var-null-fy'),
      category: 'variation',
      severity: 'info',
      title: `Point-in-time events have no financial_year (valid schema)`,
      description: `${validNullFyEvents.length} corporate event filing(s) (${validNullFyEvents
        .map((r) => r.id)
        .join(', ')}) have financial_year set to null. This is expected schema design for point-in-time filings rather than a data error.`,
      whyItMatters:
        'Distinguishing event filing dates from reporting periods prevents confusion when reading the company timeline.',
      handling:
        'Grouped point-in-time events by calendar year of filing in the Timeline while keeping Accounts strictly on financial years.',
      action: 'noted',
      affectedFilingIds: validNullFyEvents.map((r) => r.id),
      affectedRowKeys: validNullFyEvents.map((r) => r.rowKey),
      affectedFinancialYears: [],
    });
  }

  // 14) Normal Variations: Partial first FY
  for (const row of reportedRows) {
    if (row.isPartialYear && row.activeFiling) {
      issues.push({
        id: nextId('var-partial'),
        category: 'variation',
        severity: 'info',
        title: `Partial first financial year (${formatFyLabel(row.financialYear)})`,
        description: `Because incorporation occurred mid-year, ${formatFyLabel(
          row.financialYear
        )} covers approximately ${row.partialYearDays ?? 'fewer than 365'} days rather than a full 12-month operating period.`,
        whyItMatters:
          'Year-over-year growth in the following full year (and multi-year CAGR from the first FY) appears steeper than a full-year-to-full-year comparison.',
        handling:
          'Retained as reported and annotated alongside the first full year comparison.',
        action: 'noted',
        affectedFilingIds: [row.activeFiling.id],
        affectedRowKeys: [row.activeFiling.rowKey],
        affectedFinancialYears: [row.financialYear],
      });
    }
  }

  // 15) Normal Variations: Loss years (negative profit)
  const lossRows = reportedRows.filter((r) => (r.profitInr ?? 0) < 0);
  if (lossRows.length > 0) {
    issues.push({
      id: nextId('var-loss'),
      category: 'variation',
      severity: 'info',
      title: `Net loss recorded in ${lossRows.length} financial year(s)`,
      description: `Negative profit was reported in ${lossRows
        .map((r) => `${formatFyLabel(r.financialYear)} (${formatInrCompact(r.profitInr, { showLossLabel: true })})`)
        .join(', ')}.`,
      whyItMatters:
        'Losses are valid financial outcomes—not errors—and percentage profit growth across a profit/loss sign flip can mislead readers.',
      handling:
        'Displayed explicitly as losses with text labels and marked YoY profit growth as "N/M" (not meaningful) across sign changes.',
      action: 'noted',
      affectedFilingIds: lossRows.map((r) => r.activeFiling?.id ?? '').filter(Boolean),
      affectedRowKeys: lossRows.map((r) => r.activeFiling?.rowKey ?? '').filter(Boolean),
      affectedFinancialYears: lossRows.map((r) => r.financialYear),
    });
  }

  // 16) Normal Variations: Notable later filing pattern (factual only — no legal claim)
  const initialLags = reportedRows
    .filter((r) => !r.hasRevision && r.filingLagDays !== null && r.activeFiling !== null)
    .map((r) => ({ row: r, lag: r.filingLagDays as number }));
  if (initialLags.length >= 4) {
    const med = median(initialLags.map((x) => x.lag));
    for (const item of initialLags) {
      if (item.lag - med >= 45 && item.row.activeFiling) {
        issues.push({
          id: nextId('var-lag'),
          category: 'variation',
          severity: 'info',
          title: `Later filing date pattern for ${formatFyLabel(item.row.financialYear)} (${item.row.activeFiling.id})`,
          description: `Filed on ${formatDateReadable(
            item.row.activeFiling.filedIso
          )} (${item.lag} days after FY end), compared with this dataset's median initial filing lag of ${Math.round(
            med
          )} days.`,
          whyItMatters:
            'A later filing date can reflect statutory extensions, audit timing, or administrative delays; this dataset contains no deadline or extension records.',
          handling:
            'Noted factually without drawing any conclusion regarding legal compliance.',
          action: 'noted',
          affectedFilingIds: [item.row.activeFiling.id],
          affectedRowKeys: [item.row.activeFiling.rowKey],
          affectedFinancialYears: [item.row.financialYear],
        });
      }
    }
  }

  // 17) Coverage: Missing financial years
  const missingRows = financialRows.filter((r) => r.status === 'missing');
  for (const m of missingRows) {
    issues.push({
      id: nextId('cov-fy'),
      category: 'coverage',
      severity: 'medium',
      title: `Missing Accounts record for ${formatFyLabel(m.financialYear)}`,
      description: `No Accounts filing for ${formatFyLabel(
        m.financialYear
      )} appears in this dataset between surrounding reported years.`,
      whyItMatters:
        'Treating a missing year as zero would falsely show a collapse, and computing YoY against an earlier non-consecutive year would be misleading.',
      handling:
        'Inserted an explicit "No filing in dataset" gap row, kept YoY unavailable for the following year, and labeled multi-year change separately.',
      action: 'noted',
      affectedFilingIds: [],
      affectedRowKeys: [],
      affectedFinancialYears: [m.financialYear],
    });
  }

  // 18) Coverage: Missing Annual returns across observed FY span
  if (financialRows.length > 0) {
    const arFys = new Set(
      records
        .filter((r) => r.form === 'Annual return' && r.status === 'active' && r.financialYear)
        .map((r) => r.financialYear as string)
    );
    const missingArFys = financialRows
      .map((r) => r.financialYear)
      .filter((fy) => !arFys.has(fy));
    if (missingArFys.length > 0) {
      issues.push({
        id: nextId('cov-ar'),
        category: 'coverage',
        severity: 'info',
        title: `Limited Annual return coverage (${arFys.size} of ${financialRows.length} FYs present)`,
        description: `No Annual return filing is included in this dataset for: ${missingArFys
          .map(formatFyLabel)
          .join(', ')}. Absence from this export reflects dataset coverage, not necessarily legal non-compliance.`,
        whyItMatters:
          'Shareholder counts and ownership snapshots can only be reported for years with an included Annual return.',
        handling:
          'Reported shareholder counts only for years where filings exist; omitted speculative compliance claims.',
        action: 'noted',
        affectedFilingIds: [],
        affectedRowKeys: [],
        affectedFinancialYears: missingArFys,
      });
    }
  }

  // 19) Coverage: Standard corporate metadata absent
  issues.push({
    id: nextId('cov-meta'),
    category: 'coverage',
    severity: 'info',
    title: `Corporate registration metadata not included in dataset`,
    description:
      'Fields such as CIN, PAN, registered office address, industry/NIC code, director DINs, share face value vs. securities premium split, loan/charge IDs, and actual loan transaction dates are absent from this JSON schema.',
    whyItMatters:
      'Filling missing official details from assumptions would mislead business owners, CAs, and lawyers.',
    handling:
      'Displayed only facts directly supported by the provided records and omitted unsupported claims.',
    action: 'noted',
    affectedFilingIds: [],
    affectedRowKeys: [],
    affectedFinancialYears: [],
  });

  // Link relevant issues back onto each financialRow
  for (const row of financialRows) {
    row.issues = issues.filter((iss) => iss.affectedFinancialYears.includes(row.financialYear));
  }

  // Sort high -> medium -> info within each logical priority
  const sevOrder = { high: 0, medium: 1, info: 2 };
  const catOrder: Record<AnomalyCategory, number> = {
    error: 0,
    suspect: 1,
    variation: 2,
    coverage: 3,
  };
  return issues.sort(
    (a, b) => catOrder[a.category] - catOrder[b.category] || sevOrder[a.severity] - sevOrder[b.severity]
  );
}

