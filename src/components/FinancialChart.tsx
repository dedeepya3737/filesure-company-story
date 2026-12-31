import { AlertTriangle, ChevronDown, ChevronUp, Info } from 'lucide-react';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DataQualityIssue, FinancialYearRow } from '../types/filings';
import {
  formatFyLabel,
  formatFyShort,
  formatInrAxis,
  formatInrCompact,
  formatInrExact,
  formatPercent,
} from '../utils/format';
import { Badge } from './Badge';

interface FinancialChartProps {
  rows: FinancialYearRow[];
  issues: DataQualityIssue[];
  onSelectFilingId?: (filingId: string) => void;
}

interface ChartPoint {
  fy: string;
  fyShort: string;
  fyLabel: string;
  status: 'reported' | 'missing' | 'conflict';
  revenue: number | null;
  profit: number | null;
  margin: number | null;
  revYoYPct: number | null;
  profitYoYPct: number | null;
  yoyCautionReason: string | null;
  hasUnitWarning: boolean;
  isPartial: boolean;
  hasRevision: boolean;
  filingId: string | null;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
}

function RevenueProfitTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || !payload[0]) return null;
  const p = payload[0].payload;
  return (
    <div className="max-w-xs rounded-lg border border-[#E2E8F0] bg-white p-3 text-xs shadow-md">
      <div className="flex items-center justify-between gap-2 font-semibold text-[#0F172A]">
        <span>{p.fyLabel}</span>
        {p.filingId && <span className="font-mono text-[11px] font-normal text-[#64748B]">{p.filingId}</span>}
      </div>
      {p.status === 'missing' ? (
        <p className="mt-1.5 text-[#475569]">No Accounts filing in dataset (not treated as ₹0).</p>
      ) : p.status === 'conflict' ? (
        <p className="mt-1.5 text-[#92400E]">
          Excluded from chart due to unresolved conflicting filings.
        </p>
      ) : (
        <div className="mt-2 space-y-1 tabular-nums">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#475569]">Revenue</span>
            <span className="font-semibold text-[#3730A3]">
              {formatInrCompact(p.revenue)} ({formatInrExact(p.revenue)})
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#475569]">{(p.profit ?? 0) < 0 ? 'Net loss' : 'Net profit'}</span>
            <span
              className={`font-semibold ${(p.profit ?? 0) < 0 ? 'text-rose-700' : 'text-emerald-700'}`}
            >
              {formatInrCompact(p.profit, { showLossLabel: true })}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#475569]">Margin</span>
            <span className="font-medium text-[#0F172A]">
              {formatPercent(p.margin, { fallback: 'N/M' })}
            </span>
          </div>
          {p.revYoYPct !== null && (
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#475569]">Rev YoY</span>
              <span
                className={`font-medium ${
                  p.yoyCautionReason
                    ? 'text-[#92400E]'
                    : p.revYoYPct >= 0
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                }`}
              >
                {formatPercent(p.revYoYPct, { signed: true })}
                {p.yoyCautionReason ? ' ⚠' : ''}
              </span>
            </div>
          )}
          {p.hasUnitWarning && (
            <p className="mt-2 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-900">
              ⚠ Flagged: possible unit mismatch — see disclosure below chart.
            </p>
          )}
          {!p.hasUnitWarning && p.yoyCautionReason && (
            <p className="mt-2 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-900">
              ⚠ YoY caution: {p.yoyCautionReason}
            </p>
          )}
          {p.hasRevision && (
            <p className="mt-1 text-[11px] text-[#3730A3]">Uses valid Revised filing.</p>
          )}
          {p.isPartial && (
            <p className="mt-1 text-[11px] text-[#64748B]">Partial operating year.</p>
          )}
        </div>
      )}
    </div>
  );
}

function MarginTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || !payload[0]) return null;
  const p = payload[0].payload;
  return (
    <div className="max-w-xs rounded-lg border border-[#E2E8F0] bg-white p-3 text-xs shadow-md">
      <div className="font-semibold text-[#0F172A]">{p.fyLabel}</div>
      {p.status !== 'reported' ? (
        <p className="mt-1 text-[#475569]">
          {p.status === 'missing' ? 'No Accounts filing in dataset.' : 'Excluded due to conflict.'}
        </p>
      ) : (
        <div className="mt-1.5 space-y-1 tabular-nums">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#475569]">Profit margin</span>
            <span
              className={`font-semibold ${(p.margin ?? 0) < 0 ? 'text-rose-700' : 'text-[#3730A3]'}`}
            >
              {formatPercent(p.margin, { fallback: 'N/M' })}
            </span>
          </div>
          {p.hasUnitWarning && (
            <p className="mt-1 text-[11px] text-[#92400E]">
              Notice margin stays consistent even when the reported unit looks unusual.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function FinancialChart({ rows, issues, onSelectFilingId }: FinancialChartProps) {
  const [view, setView] = useState<'amounts' | 'profit' | 'margin'>('amounts');
  const [notesOpen, setNotesOpen] = useState(false);

  const handlePointClick = (point: ChartPoint | undefined) => {
    if (onSelectFilingId && point?.filingId) {
      onSelectFilingId(point.filingId);
    }
  };

  if (rows.length === 0) {
    return null;
  }

  const unitIssues = issues.filter((i) => i.hypotheticalScale !== undefined);
  const unitFlaggedFys = new Set(unitIssues.flatMap((i) => i.affectedFinancialYears));

  const chartData: ChartPoint[] = rows.map((r) => ({
    fy: r.financialYear,
    fyShort: formatFyShort(r.financialYear),
    fyLabel: formatFyLabel(r.financialYear),
    status: r.status,
    revenue: r.status === 'reported' ? r.revenueInr : null,
    profit: r.status === 'reported' ? r.profitInr : null,
    margin: r.status === 'reported' ? r.marginPct : null,
    revYoYPct: r.revYoYPct,
    profitYoYPct: r.profitYoYPct,
    yoyCautionReason: r.yoyCaution?.reason ?? null,
    hasUnitWarning: unitFlaggedFys.has(r.financialYear),
    isPartial: r.isPartialYear,
    hasRevision: r.hasRevision,
    filingId: r.activeFiling?.id ?? null,
  }));

  const missingLabels = rows
    .filter((r) => r.status === 'missing')
    .map((r) => formatFyLabel(r.financialYear));
  const conflictLabels = rows
    .filter((r) => r.status === 'conflict')
    .map((r) => formatFyLabel(r.financialYear));
  const revisedLabels = rows
    .filter((r) => r.hasRevision)
    .map((r) => formatFyLabel(r.financialYear));
  const partialLabels = rows
    .filter((r) => r.isPartialYear)
    .map((r) => formatFyLabel(r.financialYear));

  const hasChartNotes =
    unitIssues.length > 0 ||
    missingLabels.length > 0 ||
    conflictLabels.length > 0 ||
    revisedLabels.length > 0 ||
    partialLabels.length > 0;

  // Accessible concise summary for screen readers and quick scanning
  const reportedPoints = chartData.filter((d) => d.status === 'reported');
  const srSummary = `Financial chart covering ${rows.length} financial years from ${formatFyLabel(
    rows[0]?.financialYear
  )} to ${formatFyLabel(rows[rows.length - 1]?.financialYear)}. ${reportedPoints.length} reported, ${
    missingLabels.length
  } missing${conflictLabels.length > 0 ? `, ${conflictLabels.length} excluded due to conflict` : ''}. Values plotted strictly as reported.`;

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-[#0F172A]">
            {view === 'amounts'
              ? 'Annual Revenue & Profit / Loss'
              : view === 'profit'
                ? 'Annual Net Profit / Loss (Isolated Scale)'
                : 'Net Profit Margin (%)'}
          </h3>
          <p className="mt-0.5 text-xs text-[#64748B]">
            {view === 'profit'
              ? 'Dedicated profit/loss scale so smaller profits and negative years stay clearly readable.'
              : 'Grouped by financial year (Apr–Mar), normalized to INR strictly as reported.'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Chart metric view"
          className="inline-flex w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1 sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === 'amounts'}
            onClick={() => setView('amounts')}
            className={`min-h-9 flex-1 rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] sm:flex-none sm:px-3 ${
              view === 'amounts'
                ? 'bg-white text-[#3730A3] shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Revenue &amp; Profit
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'profit'}
            onClick={() => setView('profit')}
            className={`min-h-9 flex-1 rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] sm:flex-none sm:px-3 ${
              view === 'profit'
                ? 'bg-white text-[#3730A3] shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Profit / Loss
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'margin'}
            onClick={() => setView('margin')}
            className={`min-h-9 flex-1 rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] sm:flex-none sm:px-3 ${
              view === 'margin'
                ? 'bg-white text-[#3730A3] shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Margin %
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#475569]">
        {view === 'amounts' ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#4F46E5]" aria-hidden="true" />
              Revenue
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#059669]" aria-hidden="true" />
              Net profit
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-600" aria-hidden="true" />
              Net loss
            </span>
          </>
        ) : view === 'profit' ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#059669]" aria-hidden="true" />
              Net profit
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-600" aria-hidden="true" />
              Net loss
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-amber-600" aria-hidden="true" />
              Flagged period (verify unit)
            </span>
          </>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-[#4F46E5]" aria-hidden="true" />
            Net profit margin (%) — gaps represent missing/excluded years
          </span>
        )}
        {unitIssues.length > 0 && (
          <Badge tone="amber" icon={<AlertTriangle className="h-3 w-3" aria-hidden="true" />}>
            {unitIssues.map((u) => u.affectedFinancialYears.map(formatFyLabel).join(', ')).join(', ')}{' '}
            flagged
          </Badge>
        )}
      </div>

      <p className="sr-only">{srSummary}</p>

      <div className="mt-4 h-[280px] w-full sm:h-[340px]" role="img" aria-label={srSummary}>
        <ResponsiveContainer width="100%" height="100%">
          {view === 'amounts' ? (
            <BarChart
              data={chartData}
              margin={{ top: 18, right: 8, left: 0, bottom: 8 }}
              barGap={2}
              barCategoryGap="20%"
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="fyShort"
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={formatInrAxis}
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
                width={54}
              />
              <ReferenceLine y={0} stroke="#64748B" strokeWidth={1} />
              <Tooltip content={<RevenueProfitTooltip />} cursor={{ fill: '#EEF2FF', opacity: 0.7 }} />
              <Bar
                dataKey="revenue"
                name="Revenue"
                radius={[4, 4, 0, 0]}
                maxBarSize={36}
                isAnimationActive={false}
                className={onSelectFilingId ? 'cursor-pointer' : undefined}
                onClick={(_data, idx) => handlePointClick(chartData[idx])}
                label={(props) => {
                  const index = typeof props.index === 'number' ? props.index : -1;
                  const point = chartData[index];
                  if (!point || !point.hasUnitWarning) {
                    return <g key={`lbl-empty-${index}`} />;
                  }
                  const x = typeof props.x === 'number' ? props.x : 0;
                  const y = typeof props.y === 'number' ? props.y : 0;
                  const width = typeof props.width === 'number' ? props.width : 0;
                  return (
                    <g
                      key={`lbl-warn-${point.fy}`}
                      transform={`translate(${x + width / 2}, ${Math.max(y - 16, 12)})`}
                      style={{ cursor: onSelectFilingId ? 'pointer' : 'default' }}
                      onClick={() => handlePointClick(point)}
                    >
                      <circle r="10" fill="#FEF3C7" stroke="#B45309" strokeWidth="1.75" />
                      <text
                        textAnchor="middle"
                        dy="4"
                        fill="#92400E"
                        fontSize="12"
                        fontWeight="700"
                      >
                        !
                      </text>
                    </g>
                  );
                }}
              >
                {chartData.map((entry) => (
                  <Cell
                    key={`rev-${entry.fy}`}
                    fill={entry.hasUnitWarning ? '#D97706' : '#4F46E5'}
                  />
                ))}
              </Bar>
              <Bar
                dataKey="profit"
                name="Profit / Loss"
                radius={[4, 4, 0, 0]}
                maxBarSize={36}
                isAnimationActive={false}
                className={onSelectFilingId ? 'cursor-pointer' : undefined}
                onClick={(_data, idx) => handlePointClick(chartData[idx])}
              >
                {chartData.map((entry) => (
                  <Cell
                    key={`prof-${entry.fy}`}
                    fill={(entry.profit ?? 0) < 0 ? '#E11D48' : '#059669'}
                  />
                ))}
              </Bar>
            </BarChart>
          ) : view === 'profit' ? (
            <BarChart
              data={chartData}
              margin={{ top: 24, right: 12, left: 0, bottom: 8 }}
              barCategoryGap="24%"
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="fyShort"
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={formatInrAxis}
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <ReferenceLine y={0} stroke="#64748B" strokeWidth={1.2} />
              <Tooltip content={<RevenueProfitTooltip />} cursor={{ fill: '#EEF2FF', opacity: 0.7 }} />
              <Bar
                dataKey="profit"
                name="Net Profit / Loss"
                radius={[4, 4, 0, 0]}
                maxBarSize={44}
                isAnimationActive={false}
                className={onSelectFilingId ? 'cursor-pointer' : undefined}
                onClick={(_data, idx) => handlePointClick(chartData[idx])}
                label={(props) => {
                  const index = typeof props.index === 'number' ? props.index : -1;
                  const point = chartData[index];
                  if (!point || !point.hasUnitWarning) {
                    return <g key={`pl-empty-${index}`} />;
                  }
                  const x = typeof props.x === 'number' ? props.x : 0;
                  const y = typeof props.y === 'number' ? props.y : 0;
                  const width = typeof props.width === 'number' ? props.width : 0;
                  return (
                    <g
                      key={`pl-warn-${point.fy}`}
                      transform={`translate(${x + width / 2}, ${Math.max(y - 16, 12)})`}
                      style={{ cursor: onSelectFilingId ? 'pointer' : 'default' }}
                      onClick={() => handlePointClick(point)}
                    >
                      <circle r="10" fill="#FEF3C7" stroke="#B45309" strokeWidth="1.75" />
                      <text
                        textAnchor="middle"
                        dy="4"
                        fill="#92400E"
                        fontSize="12"
                        fontWeight="700"
                      >
                        !
                      </text>
                    </g>
                  );
                }}
              >
                {chartData.map((entry) => (
                  <Cell
                    key={`pl-cell-${entry.fy}`}
                    fill={
                      entry.hasUnitWarning
                        ? '#D97706'
                        : (entry.profit ?? 0) < 0
                          ? '#E11D48'
                          : '#059669'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          ) : (
            <LineChart data={chartData} margin={{ top: 18, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="fyShort"
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v: number) => `${v.toFixed(0)}%`}
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
                width={46}
              />
              <ReferenceLine y={0} stroke="#64748B" strokeWidth={1} strokeDasharray="4 4" />
              <Tooltip content={<MarginTooltip />} />
              <Line
                type="monotone"
                dataKey="margin"
                stroke="#4F46E5"
                strokeWidth={2.5}
                connectNulls={false}
                isAnimationActive={false}
                dot={(props) => {
                  const point = chartData[props.index];
                  if (!point || point.margin === null || props.cx === undefined || props.cy === undefined) {
                    return <g key={`empty-${props.index}`} />;
                  }
                  const color = point.hasUnitWarning
                    ? '#D97706'
                    : point.margin < 0
                      ? '#E11D48'
                      : '#4F46E5';
                  return (
                    <circle
                      key={`dot-${point.fy}`}
                      cx={props.cx}
                      cy={props.cy}
                      r={point.hasUnitWarning ? 6 : 4.5}
                      fill={color}
                      stroke="#FFFFFF"
                      strokeWidth={2}
                      style={{ cursor: onSelectFilingId ? 'pointer' : 'default' }}
                      onClick={() => handlePointClick(point)}
                    />
                  );
                }}
                activeDot={{ r: 6.5 }}
              />
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Note about tiny bars & gaps */}
      {(missingLabels.length > 0 || unitIssues.length > 0) && (
        <p className="mt-2 text-xs text-[#64748B]">
          {missingLabels.length > 0 && (
            <>Blank slot for {missingLabels.join(', ')} (missing filing, not zero). </>
          )}
          {unitIssues.length > 0 && (
            <>
              Amber marker <span className="font-semibold text-[#92400E]">!</span> highlights values
              reported at an unusually small/large scale; reported numbers are plotted unaltered.{' '}
            </>
          )}
          {onSelectFilingId && <>Click any bar or marker to inspect its filing.</>}
        </p>
      )}

      {/* Inline expandable transparency disclosure right beneath the chart */}
      {hasChartNotes && (
        <div className="mt-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]">
          <button
            type="button"
            onClick={() => setNotesOpen((prev) => !prev)}
            aria-expanded={notesOpen}
            className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-semibold text-[#1E293B] transition-colors hover:bg-[#F1F5F9]/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] sm:text-sm rounded-lg"
          >
            <span className="inline-flex items-center gap-2">
              {unitIssues.length > 0 ? (
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
              ) : (
                <Info className="h-4 w-4 shrink-0 text-[#4F46E5]" aria-hidden="true" />
              )}
              <span>
                {unitIssues.length > 0
                  ? `Why does ${unitIssues
                      .flatMap((u) => u.affectedFinancialYears)
                      .map(formatFyLabel)
                      .join(', ')} look unusual? (Data notes & unverified reference)`
                  : 'Data notes affecting these chart figures'}
              </span>
            </span>
            {notesOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
            )}
          </button>

          {notesOpen && (
            <div className="space-y-3 border-t border-[#E2E8F0] px-4 py-3.5 text-xs leading-relaxed text-[#334155] sm:text-sm">
              {unitIssues.map((iss) => {
                const hyp = iss.hypotheticalScale;
                const rowIdx = rows.findIndex((r) =>
                  iss.affectedFinancialYears.includes(r.financialYear)
                );
                const flaggedRow = rowIdx >= 0 ? rows[rowIdx] : undefined;
                const nextReportedRow =
                  rowIdx >= 0
                    ? rows.slice(rowIdx + 1).find((r) => r.status === 'reported')
                    : undefined;
                const reportedCumProfit = rows
                  .filter((r) => r.status === 'reported' && r.profitInr !== null)
                  .reduce((sum, r) => sum + (r.profitInr ?? 0), 0);
                return (
                  <div
                    key={iss.id}
                    className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-amber-950"
                  >
                    <p className="font-semibold text-amber-900">{iss.title}</p>
                    <p>{iss.description}</p>
                    {hyp && (
                      <div className="mt-2 overflow-hidden rounded-md border border-amber-200 bg-white">
                        <div className="bg-amber-100/75 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-amber-900 sm:px-3 sm:text-[11px]">
                          Unverified hypothetical comparison — NOT applied to main dashboard
                        </div>
                        <div className="scroll-subtle overflow-x-auto">
                          <table className="w-full text-left text-[11px] tabular-nums sm:text-xs">
                            <thead>
                              <tr className="border-b border-amber-100 text-[#475569]">
                                <th className="px-2 py-1.5 font-medium sm:px-3 sm:py-2">Metric</th>
                                <th className="px-2 py-1.5 font-medium sm:px-3 sm:py-2">
                                  Reported ({hyp.reportedUnit})
                                </th>
                                <th className="px-2 py-1.5 font-medium sm:px-3 sm:py-2">
                                  If {hyp.suggestedUnit}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F1F5F9]">
                              <tr>
                                <td className="px-2 py-1.5 text-[#475569] sm:px-3 sm:py-2">Revenue</td>
                                <td className="px-2 py-1.5 font-medium sm:px-3 sm:py-2">
                                  {formatInrCompact(flaggedRow?.revenueInr)}
                                </td>
                                <td className="px-2 py-1.5 font-semibold text-amber-900 sm:px-3 sm:py-2">
                                  {formatInrCompact(hyp.hypotheticalRevenueInr)}
                                </td>
                              </tr>
                              <tr>
                                <td className="px-2 py-1.5 text-[#475569] sm:px-3 sm:py-2">Profit</td>
                                <td className="px-2 py-1.5 font-medium sm:px-3 sm:py-2">
                                  {formatInrCompact(flaggedRow?.profitInr)}
                                </td>
                                <td className="px-2 py-1.5 font-semibold text-amber-900 sm:px-3 sm:py-2">
                                  {formatInrCompact(hyp.hypotheticalProfitInr)}
                                </td>
                              </tr>
                              <tr>
                                <td className="px-2 py-1.5 text-[#475569] sm:px-3 sm:py-2">Margin</td>
                                <td className="px-2 py-1.5 sm:px-3 sm:py-2">
                                  {formatPercent(hyp.marginUnchangedPct)}
                                </td>
                                <td className="px-2 py-1.5 sm:px-3 sm:py-2">
                                  {formatPercent(hyp.marginUnchangedPct)}
                                </td>
                              </tr>
                              {hyp.hypotheticalPrevRevYoY !== null && (
                                <tr>
                                  <td className="px-2 py-1.5 text-[#475569] sm:px-3 sm:py-2">
                                    YoY vs prior FY
                                  </td>
                                  <td className="px-2 py-1.5 sm:px-3 sm:py-2">
                                    {formatPercent(flaggedRow?.revYoYPct, { signed: true })}
                                  </td>
                                  <td className="px-2 py-1.5 font-semibold text-amber-900 sm:px-3 sm:py-2">
                                    {formatPercent(hyp.hypotheticalPrevRevYoY, { signed: true })}
                                  </td>
                                </tr>
                              )}
                              {hyp.hypotheticalNextRevYoY !== null && (
                                <tr>
                                  <td className="px-2 py-1.5 text-[#475569] sm:px-3 sm:py-2">
                                    {nextReportedRow
                                      ? `${formatFyLabel(nextReportedRow.financialYear)} YoY`
                                      : 'Next FY YoY'}
                                  </td>
                                  <td className="px-2 py-1.5 sm:px-3 sm:py-2">
                                    {formatPercent(nextReportedRow?.revYoYPct, { signed: true })}
                                  </td>
                                  <td className="px-2 py-1.5 font-semibold text-amber-900 sm:px-3 sm:py-2">
                                    {formatPercent(hyp.hypotheticalNextRevYoY, { signed: true })}
                                  </td>
                                </tr>
                              )}
                              {hyp.hypotheticalCumulativeProfitInr !== null && (
                                <tr>
                                  <td className="px-2 py-1.5 text-[#475569] sm:px-3 sm:py-2">
                                    Cumulative profit
                                  </td>
                                  <td className="px-2 py-1.5 sm:px-3 sm:py-2">
                                    {formatInrCompact(reportedCumProfit, { showLossLabel: true })}
                                  </td>
                                  <td className="px-2 py-1.5 font-semibold text-amber-900 sm:px-3 sm:py-2">
                                    {formatInrCompact(hyp.hypotheticalCumulativeProfitInr, {
                                      showLossLabel: true,
                                    })}
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                    <p className="text-xs text-amber-900">
                      <strong>Action taken:</strong> {iss.handling}
                    </p>
                  </div>
                );
              })}

              <ul className="list-disc space-y-1 pl-4 text-xs text-[#475569]">
                {missingLabels.length > 0 && (
                  <li>
                    <strong>Missing period(s):</strong> {missingLabels.join(', ')} — not filled with
                    zero; consecutive YoY is marked unavailable for the following period.
                  </li>
                )}
                {conflictLabels.length > 0 && (
                  <li>
                    <strong>Conflicting period(s):</strong> {conflictLabels.join(', ')} — excluded
                    from chart and totals pending verification.
                  </li>
                )}
                {revisedLabels.length > 0 && (
                  <li>
                    <strong>Revised filing(s):</strong> {revisedLabels.join(', ')} uses the valid
                    revised statement; the superseded original remains viewable in the timeline and
                    Data Quality panel.
                  </li>
                )}
                {partialLabels.length > 0 && (
                  <li>
                    <strong>Partial opening year:</strong> {partialLabels.join(', ')} began after
                    incorporation mid-year, which inflates the following year&apos;s YoY percentage.
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

