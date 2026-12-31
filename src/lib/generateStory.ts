import type {
  CompanyMilestone,
  CompanyStory,
  DataQualityIssue,
  FinancialSummary,
  FinancialYearRow,
  NormalizedFiling,
  StoryChapter,
} from '../types/filings';
import { formatDateReadable, formatFyLabel, formatInrCompact, formatNumberIndian } from '../utils/format';

export function generateCompanyStory(params: {
  companyName: string;
  records: NormalizedFiling[];
  financialRows: FinancialYearRow[];
  financialSummary: FinancialSummary;
  issues: DataQualityIssue[];
}): CompanyStory {
  const { companyName, records, financialRows, financialSummary, issues } = params;

  const active = records
    .filter((r) => r.status === 'active')
    .sort((a, b) => (a.filedIso ?? '').localeCompare(b.filedIso ?? ''));

  const incorp = active.find((r) => r.form === 'Incorporation') ?? null;
  const incorporationDateIso = incorp?.filedIso ?? null;
  const initialCapitalInr = incorp?.capitalInr ?? null;
  const foundingDirectors = incorp?.directors ?? [];

  // Derive latest known directors deterministically from incorporation + join/leave events
  const directorSet = new Set<string>(foundingDirectors);
  for (const r of active) {
    if (r.form === 'Director joined' && r.personName) {
      directorSet.add(r.personName);
    } else if (r.form === 'Director left' && r.personName) {
      directorSet.delete(r.personName);
    }
  }
  const latestKnownDirectors = [...directorSet];

  // Latest known shareholder count from Annual returns
  const annualReturns = active
    .filter((r) => r.form === 'Annual return' && r.shareholders !== null && r.financialYear !== null)
    .sort((a, b) => (a.financialYearStart ?? 0) - (b.financialYearStart ?? 0));
  const latestAr = annualReturns[annualReturns.length - 1] ?? null;
  const latestKnownShareholders =
    latestAr && latestAr.shareholders !== null && latestAr.financialYear
      ? { count: latestAr.shareholders, financialYear: latestAr.financialYear }
      : null;

  // Equity allotments & loans
  const allotments = active.filter((r) => r.form === 'Share allotment');
  const totalEquityRaisedInr =
    allotments.length > 0 && allotments.some((a) => a.raisedInr !== null)
      ? allotments.reduce((sum, a) => sum + (a.raisedInr ?? 0), 0)
      : null;
  const loanRegs = active.filter((r) => r.form === 'Loan registered');
  const loanIssues = issues.filter((i) => i.id.startsWith('sus-loan-order'));

  // Build concise, dynamically derived "one-minute business journey" chapters
  const chapters: StoryChapter[] = [];
  const reportedRows = financialRows.filter(
    (r) => r.status === 'reported' && r.revenueInr !== null && r.profitInr !== null
  );
  const firstReported = reportedRows[0] ?? null;
  const latest = financialSummary.latestRow;

  // 1. Founded
  if (incorp && incorp.filedIso) {
    chapters.push({
      stage: '1. Founded',
      periodLabel: formatDateReadable(incorp.filedIso),
      summary: `${
        initialCapitalInr !== null
          ? `Started with ${formatInrCompact(initialCapitalInr)} capital`
          : 'Company incorporated'
      }${foundingDirectors.length > 0 ? ` by ${foundingDirectors.join(' & ')}` : ''}.`,
      tone: 'purple',
      filingId: incorp.id,
    });
  }

  // 2. Early loss (only if opening reported year was a loss)
  if (firstReported && (firstReported.profitInr ?? 0) < 0) {
    chapters.push({
      stage: 'Early loss',
      periodLabel: formatFyLabel(firstReported.financialYear),
      summary: `Opened with ${formatInrCompact(firstReported.revenueInr)} revenue and a ${formatInrCompact(
        firstReported.profitInr,
        { showLossLabel: true }
      )}${firstReported.isPartialYear ? ' (partial year)' : ''}.`,
      tone: 'rose',
      filingId: firstReported.activeFiling?.id ?? null,
    });
  }

  // 3. First profitable year
  const firstProfitIdx = reportedRows.findIndex((r) => (r.profitInr ?? 0) > 0);
  const firstProfit = firstProfitIdx >= 0 ? reportedRows[firstProfitIdx] : undefined;
  if (firstProfit) {
    chapters.push({
      stage: 'Turned profitable',
      periodLabel: formatFyLabel(firstProfit.financialYear),
      summary: `Reached ${formatInrCompact(firstProfit.profitInr)} net profit on ${formatInrCompact(
        firstProfit.revenueInr
      )} revenue${firstProfit.marginPct !== null ? ` (${firstProfit.marginPct.toFixed(1)}% margin)` : ''}.`,
      tone: 'emerald',
      filingId: firstProfit.activeFiling?.id ?? null,
    });
  }

  // 4. Fundraising (equity / debt)
  if (allotments.length > 0 || loanRegs.length > 0) {
    const parts: string[] = [];
    if (allotments.length > 0 && totalEquityRaisedInr !== null) {
      parts.push(`Raised ${formatInrCompact(totalEquityRaisedInr)} via equity`);
    }
    if (loanRegs.length > 0) {
      const firstLoan = loanRegs[0];
      parts.push(
        `${formatInrCompact(firstLoan?.amountInr)} loan filed${
          loanIssues.length > 0 ? ' (repayment date needs check)' : ''
        }`
      );
    }
    const firstFundingDate =
      [...allotments, ...loanRegs]
        .map((x) => x.filedIso)
        .filter((x): x is string => Boolean(x))
        .sort()[0] ?? null;
    chapters.push({
      stage: 'Capital raised',
      periodLabel: firstFundingDate ? formatDateReadable(firstFundingDate) : 'Funding event',
      summary: `${parts.join('; ')}.`,
      tone: loanIssues.length > 0 ? 'amber' : 'purple',
      filingId: [...allotments, ...loanRegs].map((x) => x.id).join(', '),
    });
  }

  // 5. Subsequent setback (loss year after turning profitable)
  const setbackIdx =
    firstProfitIdx >= 0
      ? reportedRows.findIndex((r, idx) => idx > firstProfitIdx && (r.profitInr ?? 0) < 0)
      : -1;
  const setback = setbackIdx >= 0 ? reportedRows[setbackIdx] : undefined;
  if (setback) {
    chapters.push({
      stage: 'Setback / loss',
      periodLabel: formatFyLabel(setback.financialYear),
      summary: `Slipped to a ${formatInrCompact(setback.profitInr, {
        showLossLabel: true,
      })} on ${formatInrCompact(setback.revenueInr)} revenue.`,
      tone: 'rose',
      filingId: setback.activeFiling?.id ?? null,
    });
  }

  // 6. Recovery after setback (noting missing FY gap if present)
  if (setbackIdx >= 0 && setback) {
    const recovery = reportedRows.find((r, idx) => idx > setbackIdx && (r.profitInr ?? 0) > 0);
    if (recovery) {
      const gapBefore = financialRows.some(
        (r) =>
          r.status === 'missing' &&
          r.startYear > setback.startYear &&
          r.startYear < recovery.startYear
      );
      const boardChange = active.find(
        (r) =>
          (r.form === 'Director joined' || r.form === 'Director left') &&
          r.filedCalendarYear !== null &&
          r.filedCalendarYear >= setback.startYear + 1 &&
          r.filedCalendarYear <= recovery.startYear
      );
      chapters.push({
        stage: 'Recovery',
        periodLabel: formatFyLabel(recovery.financialYear),
        summary: `Rebounded to ${formatInrCompact(recovery.revenueInr)} revenue & ${formatInrCompact(
          recovery.profitInr
        )} profit${gapBefore ? ' (after missing FY gap)' : ''}${
          boardChange ? '; board refreshed' : ''
        }.`,
        tone: 'emerald',
        filingId: recovery.activeFiling?.id ?? null,
      });
    }
  }

  // 7. Data / reporting caveat (if any high-severity unit mismatch or conflict exists)
  const unitAnomaly = issues.find((i) => i.id.startsWith('sus-unit'));
  const conflictIssues = issues.filter(
    (i) => i.id.startsWith('sus-conflict-id') || i.id.startsWith('sus-conflict-fy')
  );
  if (unitAnomaly) {
    chapters.push({
      stage: 'Check reported unit',
      periodLabel: unitAnomaly.affectedFinancialYears.map(formatFyLabel).join(', ') || 'Verify',
      summary: `Sharp dip (${formatInrCompact(
        reportedRows.find((r) => unitAnomaly.affectedFinancialYears.includes(r.financialYear))
          ?.revenueInr
      )} rev) flagged as a possible unit mismatch; retained as filed.`,
      tone: 'amber',
      filingId: unitAnomaly.affectedFilingIds[0] ?? null,
    });
  } else if (conflictIssues.length > 0 && conflictIssues[0]) {
    chapters.push({
      stage: 'Conflicting records',
      periodLabel: conflictIssues[0].affectedFinancialYears.map(formatFyLabel).join(', ') || 'Verify',
      summary: `Unresolved conflicting filings excluded from totals pending review.`,
      tone: 'amber',
      filingId: conflictIssues[0].affectedFilingIds.join(', ') || null,
    });
  }

  // 8. Latest reported performance
  if (latest && latest.revenueInr !== null && latest.profitInr !== null) {
    const isLoss = latest.profitInr < 0;
    chapters.push({
      stage: 'Latest reported',
      periodLabel: formatFyLabel(latest.financialYear),
      summary: `${formatInrCompact(latest.revenueInr)} revenue, ${formatInrCompact(latest.profitInr, {
        showLossLabel: true,
      })}${latest.marginPct !== null ? ` (${latest.marginPct.toFixed(1)}% margin)` : ''}.`,
      tone: isLoss ? 'rose' : 'emerald',
      filingId: latest.activeFiling?.id ?? null,
    });
  }

  // Number chapters cleanly (1., 2., 3. ...)
  const numberedChapters: StoryChapter[] = chapters.map((ch, idx) => ({
    ...ch,
    stage: `${idx + 1}. ${ch.stage.replace(/^\d+\.\s*/, '')}`,
  }));

  // Key milestones derived purely from filings
  const milestones: CompanyMilestone[] = [];
  if (incorp) {
    milestones.push({
      label: 'Incorporated',
      dateLabel: formatDateReadable(incorp.filedIso),
      detail: `Started with ${formatInrCompact(incorp.capitalInr)} initial capital${
        foundingDirectors.length > 0 ? ` (${foundingDirectors.join(', ')})` : ''
      }`,
      filingId: incorp.id,
    });
  }
  for (const allot of allotments) {
    milestones.push({
      label: 'Share allotment',
      dateLabel: formatDateReadable(allot.filedIso),
      detail: `Raised ${formatInrCompact(allot.raisedInr)} via ${formatNumberIndian(allot.shares)} shares`,
      filingId: allot.id,
    });
  }
  if (firstProfit && firstProfit.activeFiling) {
    milestones.push({
      label: 'First reported profit',
      dateLabel: formatFyLabel(firstProfit.financialYear),
      detail: `${formatInrCompact(firstProfit.profitInr)} net profit on ${formatInrCompact(firstProfit.revenueInr)} revenue`,
      filingId: firstProfit.activeFiling.id,
    });
  }
  const boardChanges = active.filter((r) => r.form === 'Director joined' || r.form === 'Director left');
  if (boardChanges.length > 0) {
    const firstDate = boardChanges[0]?.filedIso;
    const sameDay = boardChanges.filter((b) => b.filedIso === firstDate);
    if (sameDay.length >= 2) {
      const left = sameDay.find((b) => b.form === 'Director left')?.personName;
      const joined = sameDay.find((b) => b.form === 'Director joined')?.personName;
      milestones.push({
        label: 'Board transition',
        dateLabel: formatDateReadable(firstDate),
        detail: `${left ?? 'Director'} stepped down; ${joined ?? 'new director'} joined`,
        filingId: sameDay.map((b) => b.id).join(', '),
      });
    } else if (boardChanges[0]) {
      const b = boardChanges[0];
      milestones.push({
        label: b.form === 'Director joined' ? 'Director joined' : 'Director left',
        dateLabel: formatDateReadable(b.filedIso),
        detail: b.personName ?? 'Board composition changed',
        filingId: b.id,
      });
    }
  }
  if (financialSummary.peakRevenueRow && financialSummary.peakRevenueRow.activeFiling) {
    const peak = financialSummary.peakRevenueRow;
    milestones.push({
      label: 'Highest reported revenue',
      dateLabel: formatFyLabel(peak.financialYear),
      detail: `${formatInrCompact(peak.revenueInr)} revenue, ${formatInrCompact(peak.profitInr, {
        showLossLabel: true,
      })} net profit`,
      filingId: peak.activeFiling?.id ?? '',
    });
  }

  // Dynamic headline & narrative paragraph
  const first = financialSummary.firstRow;
  const summaryParts: string[] = [];

  if (incorp && incorp.filedIso) {
    summaryParts.push(
      `${companyName} was incorporated on ${formatDateReadable(incorp.filedIso)}${
        initialCapitalInr !== null ? ` with ${formatInrCompact(initialCapitalInr)} in initial capital` : ''
      }.`
    );
  } else {
    summaryParts.push(`This summary covers the available filings for ${companyName}.`);
  }

  if (latest && latest.revenueInr !== null && latest.profitInr !== null) {
    const profWord = latest.profitInr < 0 ? 'net loss' : 'net profit';
    const marginClause =
      latest.marginPct !== null ? ` (${latest.marginPct.toFixed(2)}% margin)` : '';
    summaryParts.push(
      `In the latest reported period (${formatFyLabel(latest.financialYear)}), revenue stood at ${formatInrCompact(
        latest.revenueInr
      )} with a ${profWord} of ${formatInrCompact(Math.abs(latest.profitInr))}${marginClause}.`
    );
  } else if (financialSummary.conflictingYearCount > 0) {
    summaryParts.push(
      `Financial figures require verification because ${financialSummary.conflictingYearCount} period(s) contain unresolved conflicting filings.`
    );
  } else {
    summaryParts.push('No valid annual Accounts filings were found in this dataset.');
  }

  if (
    first &&
    latest &&
    first.startYear !== latest.startYear &&
    financialSummary.revenueMultiple !== null
  ) {
    summaryParts.push(
      `Across the supplied filings from ${formatFyLabel(first.financialYear)} to ${formatFyLabel(
        latest.financialYear
      )}, reported revenue grew ${financialSummary.revenueMultiple.toFixed(1)}×${
        financialSummary.hasPartialFirstYear
          ? ' (opening year is a partial period)'
          : ''
      }.`
    );
  }

  const highlights: string[] = [];
  if (financialSummary.reportedYearCount > 0) {
    const lossNote =
      financialSummary.lossYears.length > 0
        ? `, including ${financialSummary.lossYears.length} loss year(s) (${financialSummary.lossYears
            .map(formatFyLabel)
            .join(', ')})`
        : ' with no reported loss years';
    highlights.push(
      `${financialSummary.reportedYearCount} financial year(s) of Accounts available${lossNote}.`
    );
  }
  if (latestKnownDirectors.length > 0) {
    highlights.push(`Latest directors inferred from filings: ${latestKnownDirectors.join(', ')}.`);
  }
  if (latestKnownShareholders) {
    highlights.push(
      `Latest reported shareholder count: ${formatNumberIndian(
        latestKnownShareholders.count
      )} (per ${formatFyLabel(latestKnownShareholders.financialYear)} Annual return).`
    );
  }

  const caveats: string[] = [];
  const highSuspects = issues.filter((i) => i.category === 'suspect' && i.severity === 'high');
  for (const s of highSuspects) {
    caveats.push(s.title);
  }
  if (financialSummary.missingYearCount > 0) {
    const missingList = financialRows
      .filter((r) => r.status === 'missing')
      .map((r) => formatFyLabel(r.financialYear))
      .join(', ');
    caveats.push(`Missing Accounts in dataset: ${missingList} (not treated as zero).`);
  }

  const headline =
    latest && latest.revenueInr !== null
      ? `${formatInrCompact(latest.revenueInr)} revenue in ${formatFyLabel(latest.financialYear)}${
          financialSummary.hasPartialFirstYear && first
            ? `, built from a ${formatInrCompact(first.revenueInr)} partial opening year in ${formatFyLabel(first.financialYear)}`
            : ''
        }`
      : `Filing overview for ${companyName}`;

  return {
    headline,
    summaryParagraph: summaryParts.join(' '),
    chapters: numberedChapters,
    highlights,
    caveats,
    milestones,
    incorporationDateIso,
    initialCapitalInr,
    foundingDirectors,
    latestKnownDirectors,
    latestKnownShareholders,
    totalEquityRaisedInr,
    equityAllotmentCount: allotments.length,
  };
}
