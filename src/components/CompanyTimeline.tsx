import {
  AlertTriangle,
  Building2,
  Calendar,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Landmark,
  Layers,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import type { TimelineEvent, TimelineYearGroup } from '../types/filings';
import { formatDateReadable, formatFyLabel } from '../utils/format';
import { Badge, type BadgeTone } from './Badge';

interface CompanyTimelineProps {
  groups: TimelineYearGroup[];
  onSelectEvent: (event: TimelineEvent) => void;
}

function getFormIcon(form: string) {
  switch (form) {
    case 'Incorporation':
      return <Building2 className="h-4 w-4" aria-hidden="true" />;
    case 'Accounts':
      return <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />;
    case 'Annual return':
      return <FileText className="h-4 w-4" aria-hidden="true" />;
    case 'Share allotment':
      return <Layers className="h-4 w-4" aria-hidden="true" />;
    case 'Loan registered':
    case 'Loan repaid':
      return <Landmark className="h-4 w-4" aria-hidden="true" />;
    case 'Director joined':
      return <UserPlus className="h-4 w-4" aria-hidden="true" />;
    case 'Director left':
      return <UserMinus className="h-4 w-4" aria-hidden="true" />;
    default:
      return <FileText className="h-4 w-4" aria-hidden="true" />;
  }
}

function getBadgeTone(label: string): BadgeTone {
  if (
    label === 'Verify unit' ||
    label === 'Verify chronology' ||
    label === 'Conflicting' ||
    label === 'Unknown form'
  ) {
    return 'amber';
  }
  if (label === 'Invalid') return 'rose';
  if (label === 'Revised' || label === 'Superseded') return 'purple';
  return 'slate';
}

export function CompanyTimeline({ groups, onSelectEvent }: CompanyTimelineProps) {
  const [selectedYear, setSelectedYear] = useState<string>('all');

  if (groups.length === 0) return null;

  const visibleGroups =
    selectedYear === 'all' ? groups : groups.filter((g) => g.label === selectedYear);

  return (
    <section id="timeline" className="space-y-5">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">
          Year-by-Year Company Timeline
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Grouped by <strong>calendar year of filing</strong>. Pick a year below or click any event
          to open its full summary and original JSON in the side panel.
        </p>
      </div>

      {/* Interactive year selector pills */}
      <div
        role="tablist"
        aria-label="Filter timeline by calendar year"
        className="scroll-subtle flex gap-1.5 overflow-x-auto pb-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedYear === 'all'}
          onClick={() => setSelectedYear('all')}
          className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-all cursor-pointer active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] ${
            selectedYear === 'all'
              ? 'border-[#4F46E5] bg-[#4F46E5] text-white shadow-xs'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
          }`}
        >
          All years
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
              selectedYear === 'all' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {groups.reduce((s, g) => s + g.events.length, 0)}
          </span>
        </button>

        {groups.map((g) => {
          const isSelected = selectedYear === g.label;
          const hasWarn = g.events.some((e) =>
            e.badgeLabels.some((b) =>
              ['Verify unit', 'Verify chronology', 'Conflicting', 'Invalid'].includes(b)
            )
          );
          return (
            <button
              key={g.label}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedYear(g.label)}
              className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium tabular-nums transition-all cursor-pointer active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] ${
                isSelected
                  ? 'border-[#4F46E5] bg-[#4F46E5] text-white shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span>{g.label}</span>
              {hasWarn && (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${isSelected ? 'bg-amber-300' : 'bg-amber-500'}`}
                  title="Contains a flagged filing"
                  aria-label="(flagged)"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Event cards */}
      <div className="space-y-6">
        {visibleGroups.map((group) => (
          <div
            key={group.label}
            className="grid grid-cols-1 gap-3 md:grid-cols-[92px_1fr] md:gap-5"
          >
            <div className="flex items-center gap-2 md:flex-col md:items-end md:pt-2">
              <span className="inline-flex rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-1 text-sm font-bold tabular-nums text-[#3730A3]">
                {group.label}
              </span>
              <span className="text-xs text-slate-500">
                {group.events.length} event{group.events.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="space-y-2.5 border-l-2 border-[#C7D2FE] pl-4 md:pl-5">
              {group.events.map((event) => {
                const hasHighIssue = event.issueSeverities.includes('high');
                return (
                  <button
                    key={event.rowKey}
                    type="button"
                    onClick={() => onSelectEvent(event)}
                    className={`group flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-all cursor-pointer hover:border-[#4F46E5]/60 hover:shadow-sm active:scale-[0.995] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] ${
                      hasHighIssue
                        ? 'border-amber-200 bg-amber-50/35'
                        : event.status === 'superseded_revision'
                          ? 'border-slate-200 bg-slate-50/75'
                          : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        hasHighIssue
                          ? 'bg-amber-100 text-[#92400E]'
                          : event.form === 'Accounts'
                            ? 'bg-[#EEF2FF] text-[#4F46E5]'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {getFormIcon(event.form)}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h3 className="text-sm font-semibold text-slate-900 group-hover:text-[#3730A3]">
                          {event.title}
                        </h3>
                        <span className="font-mono text-[11px] text-slate-500">
                          {event.filingId}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                        {event.summary}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          <Calendar className="h-3 w-3 text-slate-500" aria-hidden="true" />
                          Filed:{' '}
                          {event.filedIso
                            ? formatDateReadable(event.filedIso)
                            : event.rawFiled ?? 'Invalid'}
                        </span>
                        {event.financialYear && (
                          <span className="inline-flex items-center rounded border border-[#C7D2FE] bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-medium text-[#3730A3]">
                            Period: {formatFyLabel(event.financialYear)}
                          </span>
                        )}
                        {event.badgeLabels.map((lbl) => (
                          <Badge
                            key={lbl}
                            tone={getBadgeTone(lbl)}
                            icon={
                              getBadgeTone(lbl) === 'amber' ? (
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              ) : undefined
                            }
                          >
                            {lbl}
                          </Badge>
                        ))}
                      </div>
                    </div>

                    <span
                      className="mt-2 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#4F46E5]"
                      aria-hidden="true"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
