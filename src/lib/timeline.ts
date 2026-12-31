import type {
  DataQualityIssue,
  NormalizedFiling,
  TimelineEvent,
  TimelineYearGroup,
} from '../types/filings';
import { formatFyLabel, formatInrCompact, formatNumberIndian } from '../utils/format';

function describeFiling(r: NormalizedFiling): { title: string; summary: string } {
  switch (r.form) {
    case 'Incorporation': {
      const dirs =
        r.directors && r.directors.length > 0 ? r.directors.join(' and ') : 'directors not listed';
      const cap = r.capitalInr !== null ? formatInrCompact(r.capitalInr) : 'capital not specified';
      return {
        title: 'Company incorporated',
        summary: `Registered with initial capital of ${cap} and founding director(s): ${dirs}.`,
      };
    }
    case 'Accounts': {
      const fyText = formatFyLabel(r.financialYear);
      if (r.status === 'invalid') {
        return {
          title: `Invalid Accounts filing (${fyText})`,
          summary: r.validationErrors.join(' ') || 'Record could not be normalized.',
        };
      }
      const revText = formatInrCompact(r.revenueInr);
      const profText = formatInrCompact(r.profitInr, { showLossLabel: true });
      const prefix =
        r.status === 'superseded_revision'
          ? `Original Accounts filed for ${fyText}`
          : r.isRevisedNote
            ? `Revised Accounts filed for ${fyText}`
            : `Accounts filed for ${fyText}`;
      return {
        title: prefix,
        summary: `Reported revenue of ${revText} and net ${
          (r.profitInr ?? 0) < 0 ? 'loss' : 'profit'
        } of ${profText} (filed in ${r.rawUnit ?? 'unknown unit'}).`,
      };
    }
    case 'Annual return': {
      const fyText = formatFyLabel(r.financialYear);
      const shText =
        r.shareholders !== null
          ? `${formatNumberIndian(r.shareholders)} shareholder${r.shareholders === 1 ? '' : 's'}`
          : 'shareholder count not listed';
      return {
        title: `Annual return for ${fyText}`,
        summary: `Snapshot recorded ${shText} for ${fyText}.`,
      };
    }
    case 'Share allotment': {
      const sharesText =
        r.shares !== null ? `${formatNumberIndian(r.shares)} shares` : 'Shares';
      const raisedText =
        r.raisedInr !== null ? formatInrCompact(r.raisedInr) : 'amount not specified';
      const perShare =
        r.shares !== null && r.shares > 0 && r.raisedInr !== null
          ? ` (implied ${formatInrCompact(r.raisedInr / r.shares, { decimals: 0 })}/share; face value vs. premium not disclosed)`
          : '';
      return {
        title: 'Equity share allotment',
        summary: `${sharesText} allotted, raising ${raisedText}${perShare}.`,
      };
    }
    case 'Loan registered': {
      return {
        title: 'Loan registration filed',
        summary: `Registered a ${formatInrCompact(r.amountInr)} facility from ${
          r.lender ?? 'unspecified lender'
        }.`,
      };
    }
    case 'Loan repaid': {
      return {
        title: 'Loan repayment filed',
        summary: `Reported repayment of ${formatInrCompact(r.amountInr)} to ${
          r.lender ?? 'unspecified lender'
        }.`,
      };
    }
    case 'Director joined': {
      return {
        title: 'Director appointed',
        summary: `${r.personName ?? 'An individual'} joined the board of directors.`,
      };
    }
    case 'Director left': {
      return {
        title: 'Director stepped down',
        summary: `${r.personName ?? 'An individual'} ceased to be a director.`,
      };
    }
    default: {
      return {
        title: `Filing recorded: ${r.form}`,
        summary: `Unrecognized filing category "${r.form}". Click to inspect the original record.`,
      };
    }
  }
}

/**
 * Builds the company journey grouped by calendar year of `filed` date.
 * Keeps suppressed duplicates accessible via Filing Explorer, while displaying active,
 * superseded revision, conflicting, and invalid records clearly with badges.
 */
export function buildTimeline(
  records: NormalizedFiling[],
  issues: DataQualityIssue[]
): TimelineYearGroup[] {
  const issuesByRowKey = new Map<string, DataQualityIssue[]>();
  for (const iss of issues) {
    // Only attach filing-specific notices onto timeline cards (skip broad dataset-wide meta notes)
    if (iss.affectedRowKeys.length === 0 || iss.id.startsWith('var-null-fy')) continue;
    for (const rk of iss.affectedRowKeys) {
      const list = issuesByRowKey.get(rk) ?? [];
      list.push(iss);
      issuesByRowKey.set(rk, list);
    }
  }

  // Include active, superseded_revision, conflicting_duplicate, and invalid rows on timeline.
  // Exact suppressed duplicates stay in Data Quality & Filing Explorer to keep the journey clean.
  const visible = records
    .filter((r) => r.status !== 'duplicate_suppressed')
    .sort((a, b) => {
      if (a.filedIso && b.filedIso) {
        const cmp = a.filedIso.localeCompare(b.filedIso);
        if (cmp !== 0) return cmp;
      } else if (a.filedIso && !b.filedIso) {
        return -1;
      } else if (!a.filedIso && b.filedIso) {
        return 1;
      }
      return a.id.localeCompare(b.id) || a.rawIndex - b.rawIndex;
    });

  const groups = new Map<number | null, TimelineEvent[]>();

  for (const r of visible) {
    const { title, summary } = describeFiling(r);
    const linked = issuesByRowKey.get(r.rowKey) ?? [];
    const badgeLabels: string[] = [];

    if (r.status === 'superseded_revision') badgeLabels.push('Superseded');
    if (r.status === 'conflicting_duplicate') badgeLabels.push('Conflicting');
    if (r.status === 'invalid') badgeLabels.push('Invalid');
    if (r.isRevisedNote && r.status === 'active') badgeLabels.push('Revised');
    if (r.dateFormatVariant === 'dmy_slash') badgeLabels.push('Date normalized');
    if (!r.isKnownForm && r.form !== 'Malformed record') badgeLabels.push('Unknown form');
    if (linked.some((i) => i.id.startsWith('sus-unit'))) badgeLabels.push('Verify unit');
    if (linked.some((i) => i.id.startsWith('sus-loan'))) badgeLabels.push('Verify chronology');
    if (linked.some((i) => i.id.startsWith('err-dup'))) badgeLabels.push('Duplicate removed');

    const event: TimelineEvent = {
      rowKey: r.rowKey,
      filingId: r.id,
      form: r.form,
      calendarYear: r.filedCalendarYear,
      filedIso: r.filedIso,
      rawFiled: r.rawFiled,
      financialYear: r.financialYear,
      title,
      summary,
      status: r.status,
      badgeLabels,
      issueSeverities: linked.map((i) => i.severity),
      linkedIssues: linked,
      filing: r,
    };

    const yearKey = r.filedCalendarYear;
    const list = groups.get(yearKey) ?? [];
    list.push(event);
    groups.set(yearKey, list);
  }

  const sortedYears = [...groups.keys()].sort((a, b) => {
    if (a === null) return 1;
    if (b === null) return -1;
    return a - b;
  });

  return sortedYears.map((yr) => ({
    year: yr,
    label: yr === null ? 'Undated / Invalid date' : String(yr),
    events: groups.get(yr) ?? [],
  }));
}

