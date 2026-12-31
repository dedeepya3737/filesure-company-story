import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Info,
  Percent,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { CompanyAnalysis, StoryChapterTone } from '../types/filings';
import {
  formatDateReadable,
  formatFyLabel,
  formatInrCompact,
  formatInrExact,
  formatNumberIndian,
  formatPercent,
} from '../utils/format';
import { Badge } from './Badge';

interface CompanyOverviewProps {
  analysis: CompanyAnalysis;
  onNavigateTab: (tab: 'overview' | 'financials' | 'timeline' | 'audit') => void;
  onInspectFilingId: (filingId: string) => void;
}

const CHAPTER_STYLE: Record<StoryChapterTone, { card: string; dot: string; label: string }> = {
  purple: {
    card: 'border-slate-200 bg-white hover:border-[#4F46E5]/50',
    dot: 'bg-[#4F46E5]',
    label: 'text-slate-900',
  },
  emerald: {
    card: 'border-slate-200 bg-white hover:border-[#4F46E5]/50',
    dot: 'bg-emerald-600',
    label: 'text-slate-900',
  },
  rose: {
    card: 'border-slate-200 bg-white hover:border-[#4F46E5]/50',
    dot: 'bg-rose-600',
    label: 'text-slate-900',
  },
  amber: {
    card: 'border-amber-200 bg-amber-50/55 hover:border-amber-300',
    dot: 'bg-amber-600',
    label: 'text-[#92400E]',
  },
  slate: {
    card: 'border-slate-200 bg-white hover:border-[#4F46E5]/50',
    dot: 'bg-slate-500',
    label: 'text-slate-900',
  },
};

export function CompanyOverview({
  analysis,
  onNavigateTab,
  onInspectFilingId,
}: CompanyOverviewProps) {
  const { story, financialSummary, issueCounts, datasetNote, companyName, sourceLabel } = analysis;
  const latest = financialSummary.latestRow;
  const isLatestLoss = (latest?.profitInr ?? 0) < 0;
  const attentionCount = issueCounts.error + issueCounts.suspect;

  return (
    <section id="overview" className="scroll-mt-24 space-y-5">
      {/* Crisp light company identity card with subtle royal indigo top accent */}
      <div className="rounded-xl border border-slate-200 border-t-2 border-t-[#4F46E5] bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="purple" icon={<Building2 className="h-3.5 w-3.5" aria-hidden="true" />}>
                {story.incorporationDateIso ? 'Incorporated company' : 'Company record'}
              </Badge>
              {datasetNote && (
                <Badge tone="slate" icon={<Info className="h-3.5 w-3.5" aria-hidden="true" />}>
                  Sample / fictional data
                </Badge>
              )}
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {companyName}
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-600">
              {story.incorporationDateIso && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 shrink-0 text-[#4F46E5]" aria-hidden="true" />
                  Incorporated {formatDateReadable(story.incorporationDateIso)}
                </span>
              )}
              {story.initialCapitalInr !== null && (
                <span className="tabular-nums">
                  Initial capital {formatInrCompact(story.initialCapitalInr)}
                </span>
              )}
              {story.latestKnownShareholders && (
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-4 w-4 shrink-0 text-[#4F46E5]" aria-hidden="true" />
                  {formatNumberIndian(story.latestKnownShareholders.count)} shareholders (
                  {formatFyLabel(story.latestKnownShareholders.financialYear)})
                </span>
              )}
            </div>
          </div>

          <div className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600 md:text-right">
            <div className="font-medium text-slate-800">Source: {sourceLabel}</div>
            <div className="mt-0.5 tabular-nums text-slate-500">
              {analysis.rawCount} raw · {analysis.activeCount} active filings
            </div>
          </div>
        </div>
      </div>

      {/* Key metrics strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Latest Revenue
            </span>
            <TrendingUp className="h-4 w-4 text-[#4F46E5]" aria-hidden="true" />
          </div>
          <div
            className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900"
            title={latest?.revenueInr !== null ? formatInrExact(latest?.revenueInr) : undefined}
          >
            {latest ? formatInrCompact(latest.revenueInr) : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {latest ? formatFyLabel(latest.financialYear) : 'No Accounts filing'}
            {latest?.activeFiling?.filedIso
              ? ` · Filed ${formatDateReadable(latest.activeFiling.filedIso)}`
              : ''}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {isLatestLoss ? 'Latest Net Loss' : 'Latest Net Profit'}
            </span>
            {isLatestLoss ? (
              <TrendingDown className="h-4 w-4 text-rose-600" aria-hidden="true" />
            ) : (
              <TrendingUp className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            )}
          </div>
          <div
            className={`mt-1.5 text-2xl font-bold tabular-nums ${
              isLatestLoss ? 'text-rose-700' : 'text-emerald-700'
            }`}
            title={latest?.profitInr !== null ? formatInrExact(latest?.profitInr) : undefined}
          >
            {latest ? formatInrCompact(latest.profitInr) : '—'}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs">
            {latest ? (
              <Badge
                tone={isLatestLoss ? 'rose' : 'emerald'}
                icon={
                  isLatestLoss ? (
                    <TrendingDown className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  )
                }
              >
                {isLatestLoss ? 'Loss reported' : 'Profitable'}
              </Badge>
            ) : (
              <span className="text-slate-500">No Accounts filing</span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Profit Margin
            </span>
            <Percent className="h-4 w-4 text-[#4F46E5]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
            {latest ? formatPercent(latest.marginPct, { fallback: 'N/M' }) : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {latest && latest.marginPct !== null
              ? `Net profit ÷ revenue (${formatFyLabel(latest.financialYear)})`
              : latest?.revenueInr === 0
                ? 'Not meaningful when revenue is ₹0'
                : 'No margin calculable'}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('audit')}
          className="group block w-full rounded-xl border border-slate-200 bg-white p-4 text-left shadow-xs transition-all hover:border-amber-300 hover:bg-amber-50/40 active:scale-[0.99] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Data Review Items
            </span>
            <ShieldAlert
              className={`h-4 w-4 ${attentionCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}
              aria-hidden="true"
            />
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
            {attentionCount}
          </div>
          <div className="mt-1 text-xs text-slate-600 group-hover:text-amber-900">
            {issueCounts.error} error(s) · {issueCounts.suspect} to verify →
          </div>
        </button>
      </div>

      {/* Prominent inline data warning bar */}
      {story.caveats.length > 0 && (
        <div
          role="note"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-amber-900 sm:text-sm">
                  Important caveats before reading growth &amp; totals
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTab('audit')}
                  className="text-xs font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-950 cursor-pointer"
                >
                  Inspect audit log →
                </button>
              </div>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-amber-900">
                {story.caveats.map((c) => (
                  <li key={c} className="inline-flex items-start gap-1.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-600" aria-hidden="true" />
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* One-Minute Company Story — calm, decluttered business arc */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h2 className="text-base font-semibold text-slate-900 sm:text-lg">
            The Company&apos;s Story in One Minute
          </h2>
          {story.latestKnownDirectors.length > 0 && (
            <span className="text-xs text-slate-500">
              Latest directors:{' '}
              <strong className="font-medium text-slate-700">
                {story.latestKnownDirectors.join(', ')}
              </strong>
            </span>
          )}
        </div>

        <p className="mt-2 max-w-4xl text-sm leading-relaxed text-slate-600">
          {story.summaryParagraph}
        </p>

        {story.chapters.length > 0 && (
          <ol className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {story.chapters.map((ch) => {
              const st = CHAPTER_STYLE[ch.tone];
              const firstId = ch.filingId?.split(',')[0]?.trim() ?? null;
              return (
                <li key={`${ch.stage}-${ch.periodLabel}`}>
                  <button
                    type="button"
                    onClick={() => firstId && onInspectFilingId(firstId)}
                    disabled={!firstId}
                    className={`flex h-full w-full flex-col gap-1.5 rounded-lg border p-3.5 text-left transition-all cursor-pointer hover:shadow-sm active:scale-[0.99] disabled:cursor-default focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] ${st.card}`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${st.label}`}>
                        <span className={`h-2 w-2 shrink-0 rounded-full ${st.dot}`} aria-hidden="true" />
                        {ch.stage}
                      </span>
                      {ch.filingId && (
                        <span className="font-mono text-[10px] text-slate-400">{ch.filingId}</span>
                      )}
                    </div>
                    <div className="text-[11px] font-medium text-slate-500">{ch.periodLabel}</div>
                    <p className="text-xs leading-relaxed text-slate-700">{ch.summary}</p>
                  </button>
                </li>
              );
            })}
          </ol>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <span className="text-xs text-slate-500">
            Click any stage above to inspect the source filing and original JSON.
          </span>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigateTab('financials')}
              className="inline-flex min-h-9 items-center rounded-lg bg-[#4F46E5] px-3.5 text-xs font-medium text-white transition-all hover:bg-[#4338CA] active:scale-[0.98] cursor-pointer"
            >
              Explore financials →
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('timeline')}
              className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.98] cursor-pointer"
            >
              View timeline
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
