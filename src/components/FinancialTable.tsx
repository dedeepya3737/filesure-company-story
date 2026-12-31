import { AlertTriangle, FileDiff, Info } from 'lucide-react';
import type { FinancialSummary, FinancialYearRow } from '../types/filings';
import {
  formatDateReadable,
  formatFyLabel,
  formatInrCompact,
  formatInrExact,
  formatPercent,
  formatRawAmountWithUnit,
} from '../utils/format';
import { Badge } from './Badge';

interface FinancialTableProps {
  rows: FinancialYearRow[];
  summary: FinancialSummary;
}

function renderRevYoY(row: FinancialYearRow) {
  if (row.revYoYPct !== null) {
    if (row.yoyCaution) {
      return (
        <div
          className="inline-flex flex-col items-end gap-0.5"
          title={row.yoyCaution.reason}
        >
          <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-[#92400E]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
            {formatPercent(row.revYoYPct, { signed: true })}
          </span>
          <span className="text-[10px] leading-tight font-medium text-[#92400E]">
            {row.yoyCaution.kind === 'prior_anomaly'
              ? `Base: ${formatFyLabel(row.yoyCaution.affectedFy)} flagged`
              : 'Check reported unit'}
          </span>
        </div>
      );
    }
    const positive = row.revYoYPct >= 0;
    return (
      <span className={`font-medium tabular-nums ${positive ? 'text-emerald-700' : 'text-rose-700'}`}>
        {formatPercent(row.revYoYPct, { signed: true })}
      </span>
    );
  }
  switch (row.revYoYReason) {
    case 'first_year':
      return <span className="text-slate-400">N/A (first FY)</span>;
    case 'missing_prior_year':
      return (
        <div className="space-y-0.5">
          <div className="text-[#64748B]">Unavailable</div>
          {row.multiYearRevChange && (
            <div className="text-[11px] text-[#64748B]">
              {row.multiYearRevChange.yearsSpan}-yr vs {formatFyLabel(row.multiYearRevChange.fromFy)}:{' '}
              <span className="font-medium text-[#334155]">
                {formatPercent(row.multiYearRevChange.pct, { signed: true })}
              </span>
            </div>
          )}
        </div>
      );
    case 'conflicting_prior_year':
      return <span className="text-[#B45309]">Unavailable (conflict)</span>;
    case 'non_positive_prior_base':
      return <span className="text-[#64748B]">N/M (≤₹0 base)</span>;
    default:
      return <span className="text-slate-400">—</span>;
  }
}

function renderProfitYoY(row: FinancialYearRow) {
  if (row.profitYoYPct !== null) {
    if (row.yoyCaution) {
      return (
        <div
          className="inline-flex flex-col items-end gap-0.5"
          title={row.yoyCaution.reason}
        >
          <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-[#92400E]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
            {formatPercent(row.profitYoYPct, { signed: true })}
          </span>
          <span className="text-[10px] leading-tight font-medium text-[#92400E]">
            {row.yoyCaution.kind === 'prior_anomaly'
              ? `Base: ${formatFyLabel(row.yoyCaution.affectedFy)} flagged`
              : 'Check reported unit'}
          </span>
        </div>
      );
    }
    const positive = row.profitYoYPct >= 0;
    return (
      <span className={`font-medium tabular-nums ${positive ? 'text-emerald-700' : 'text-rose-700'}`}>
        {formatPercent(row.profitYoYPct, { signed: true })}
      </span>
    );
  }
  switch (row.profitYoYReason) {
    case 'first_year':
      return <span className="text-slate-400">N/A</span>;
    case 'sign_change':
      return (
        <span className="text-[#64748B]" title="Percentage change across profit/loss sign flip is not meaningful">
          N/M (sign flip)
        </span>
      );
    case 'missing_prior_year':
      return <span className="text-[#64748B]">Unavailable</span>;
    case 'conflicting_prior_year':
      return <span className="text-[#B45309]">Unavailable</span>;
    case 'non_positive_prior_base':
      return <span className="text-[#64748B]">N/M (loss base)</span>;
    default:
      return <span className="text-slate-400">—</span>;
  }
}

export function FinancialTable({ rows, summary }: FinancialTableProps) {
  if (rows.length === 0) return null;

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-xs">
      <div className="flex flex-col gap-1 border-b border-[#E2E8F0] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h3 className="text-base font-semibold text-[#0F172A]">Detailed Financial Statements</h3>
          <p className="text-xs text-[#64748B]">
            Exact normalized INR figures alongside original reported unit and filing date.
          </p>
        </div>
        {summary.cumulativeRevenueInr !== null && (
          <div className="text-xs tabular-nums text-[#475569] sm:text-right">
            <div>
              Cumulative ({summary.reportedYearCount} FYs):{' '}
              <span className="font-semibold text-[#0F172A]">
                {formatInrCompact(summary.cumulativeRevenueInr)}
              </span>{' '}
              rev
            </div>
            <div>
              Net profit:{' '}
              <span
                className={`font-semibold ${
                  (summary.cumulativeProfitInr ?? 0) < 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {formatInrCompact(summary.cumulativeProfitInr, { showLossLabel: true })}
              </span>
            </div>
          </div>
        )}
      </div>

      <div
        className="scroll-subtle overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4F46E5]"
        tabIndex={0}
        role="region"
        aria-label="Detailed financial statements table (scroll horizontally on small screens)"
      >
        <table className="w-full min-w-[820px] border-collapse text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
              <th scope="col" className="px-4 py-3 sm:pl-6">
                Financial Year
              </th>
              <th scope="col" className="px-3 py-3">
                Filing &amp; Date
              </th>
              <th scope="col" className="px-3 py-3 text-right">
                Revenue (INR)
              </th>
              <th scope="col" className="px-3 py-3 text-right">
                Profit / Loss (INR)
              </th>
              <th scope="col" className="px-3 py-3 text-right">
                Margin
              </th>
              <th scope="col" className="px-3 py-3 text-right">
                Rev YoY
              </th>
              <th scope="col" className="px-3 py-3 text-right">
                Profit YoY
              </th>
              <th scope="col" className="px-4 py-3 sm:pr-6">
                Notes / Flags
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {rows.map((row) => {
              if (row.status === 'missing') {
                return (
                  <tr key={row.financialYear} className="bg-[#F8FAFC]/70 text-[#64748B]">
                    <td className="px-4 py-3 font-medium sm:pl-6">
                      {formatFyLabel(row.financialYear)}
                    </td>
                    <td colSpan={7} className="px-3 py-3 text-xs italic">
                      No Accounts filing in dataset — period retained as a gap (never treated as ₹0).
                    </td>
                  </tr>
                );
              }

              if (row.status === 'conflict') {
                return (
                  <tr key={row.financialYear} className="bg-amber-50/60 text-amber-950">
                    <td className="px-4 py-3 font-semibold sm:pl-6">
                      {formatFyLabel(row.financialYear)}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs">
                      {row.conflictingFilings.map((f) => f.id).join(', ')}
                    </td>
                    <td colSpan={6} className="px-3 py-3 text-xs">
                      <Badge
                        tone="amber"
                        icon={<AlertTriangle className="h-3 w-3" aria-hidden="true" />}
                      >
                        Excluded — conflicting filings
                      </Badge>{' '}
                      <span className="ml-1">
                        Preserved in Filing Explorer and Data Quality panel pending verification.
                      </span>
                    </td>
                  </tr>
                );
              }

              const active = row.activeFiling;
              const isLoss = (row.profitInr ?? 0) < 0;
              const hasUnitFlag = row.issues.some((i) => i.id.startsWith('sus-unit'));

              return (
                <tr
                  key={row.financialYear}
                  className={hasUnitFlag ? 'bg-amber-50/40' : 'hover:bg-[#F8FAFC]/70'}
                >
                  <td className="px-4 py-3.5 align-top font-semibold whitespace-nowrap text-[#0F172A] sm:pl-6">
                    <div>{formatFyLabel(row.financialYear)}</div>
                    {row.isPartialYear && (
                      <div className="mt-0.5 text-[11px] font-normal text-[#64748B]">
                        Partial (~{row.partialYearDays}d)
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3.5 align-top text-xs whitespace-nowrap text-[#475569]">
                    <div className="font-mono font-medium text-[#1E293B]">{active?.id ?? '—'}</div>
                    <div>Filed {formatDateReadable(active?.filedIso)}</div>
                  </td>
                  <td className="px-3 py-3.5 align-top text-right tabular-nums whitespace-nowrap">
                    <div className="font-semibold text-[#0F172A]">{formatInrExact(row.revenueInr)}</div>
                    <div className="text-[11px] text-[#64748B]">
                      {formatInrCompact(row.revenueInr)} · raw{' '}
                      {formatRawAmountWithUnit(active?.rawRevenue ?? null, active?.rawUnit ?? null)}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 align-top text-right tabular-nums whitespace-nowrap">
                    <div className={`font-semibold ${isLoss ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {formatInrExact(row.profitInr)}
                      {isLoss ? ' (Loss)' : ''}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {formatInrCompact(row.profitInr)} · raw{' '}
                      {formatRawAmountWithUnit(active?.rawProfit ?? null, active?.rawUnit ?? null)}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 align-top text-right tabular-nums whitespace-nowrap">
                    <span className={isLoss ? 'font-medium text-rose-700' : 'font-medium text-[#1E293B]'}>
                      {formatPercent(row.marginPct, { fallback: 'N/M' })}
                    </span>
                  </td>
                  <td className="px-3 py-3.5 align-top text-right text-xs whitespace-nowrap">
                    {renderRevYoY(row)}
                  </td>
                  <td className="px-3 py-3.5 align-top text-right text-xs whitespace-nowrap">
                    {renderProfitYoY(row)}
                  </td>
                  <td className="px-4 py-3.5 align-top sm:pr-6">
                    <div className="flex flex-wrap gap-1">
                      {hasUnitFlag && (
                        <Badge
                          tone="amber"
                          icon={<AlertTriangle className="h-3 w-3" aria-hidden="true" />}
                        >
                          Verify unit
                        </Badge>
                      )}
                      {row.hasRevision && (
                        <Badge tone="purple" icon={<FileDiff className="h-3 w-3" aria-hidden="true" />}>
                          Revised
                        </Badge>
                      )}
                      {isLoss && (
                        <Badge tone="rose">Loss</Badge>
                      )}
                      {row.issues.some((i) => i.id.startsWith('err-dup')) && (
                        <Badge tone="slate" icon={<Info className="h-3 w-3" aria-hidden="true" />}>
                          Deduped
                        </Badge>
                      )}
                      {row.issues.some((i) => i.id.startsWith('var-lag')) && (
                        <Badge tone="slate">
                          {active?.filedIso
                            ? `Filed ${formatDateReadable(active.filedIso).split(' ')[1] ?? 'later'}`
                            : 'Later filing'}
                        </Badge>
                      )}
                      {!hasUnitFlag &&
                        !row.hasRevision &&
                        !isLoss &&
                        !row.issues.some((i) => i.id.startsWith('err-dup')) &&
                        !row.issues.some((i) => i.id.startsWith('var-lag')) && (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="border-t border-[#F1F5F9] px-4 py-2.5 text-[11px] text-[#64748B] sm:px-6">
        N/A = not applicable or unavailable due to missing prior year. N/M = not meaningful (sign
        flip across profit/loss or zero/negative base). Amber YoY percentages are mathematically
        exact from reported figures but require caution because the period or its comparison base
        is flagged for verification.
      </div>
    </div>
  );
}

