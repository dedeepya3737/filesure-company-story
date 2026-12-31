import {
  AlertOctagon,
  AlertTriangle,
  Calendar,
  Check,
  Copy,
  FileCode2,
  FileText,
  Info,
  Layers,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DataQualityIssue, NormalizedFiling } from '../types/filings';
import {
  formatDateReadable,
  formatFyLabel,
  formatInrCompact,
  formatInrExact,
  formatNumberIndian,
  formatRawAmountWithUnit,
} from '../utils/format';
import { Badge, type BadgeTone } from './Badge';

export type DrawerSelection =
  | {
      kind: 'filing';
      record: NormalizedFiling;
      title: string;
      summary: string;
      linkedIssues: DataQualityIssue[];
    }
  | {
      kind: 'issue';
      issue: DataQualityIssue;
      relatedRecords: NormalizedFiling[];
    };

interface FilingDrawerProps {
  selection: DrawerSelection | null;
  onClose: () => void;
  onSelectFiling?: (record: NormalizedFiling) => void;
}

const ACTION_LABEL: Record<DataQualityIssue['action'], { label: string; tone: BadgeTone }> = {
  corrected: { label: 'Corrected / Normalized', tone: 'purple' },
  excluded: { label: 'Excluded from math', tone: 'rose' },
  retained: { label: 'Retained generically', tone: 'slate' },
  flagged: { label: 'Flagged for verification', tone: 'amber' },
  superseded: { label: 'Superseded (kept for audit)', tone: 'purple' },
  noted: { label: 'Noted for context', tone: 'slate' },
};

function IssueCategoryIcon({ category }: { category: DataQualityIssue['category'] }) {
  switch (category) {
    case 'error':
      return <AlertOctagon className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />;
    case 'suspect':
      return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />;
    case 'variation':
      return <Layers className="h-4 w-4 shrink-0 text-[#4F46E5]" aria-hidden="true" />;
    case 'coverage':
      return <Info className="h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />;
  }
}

export function FilingDrawer({ selection, onClose, onSelectFiling }: FilingDrawerProps) {
  const [innerTab, setInnerTab] = useState<'summary' | 'json'>('summary');
  const [copied, setCopied] = useState(false);

  // Reset inner tab whenever a new item is opened
  useEffect(() => {
    setInnerTab('summary');
    setCopied(false);
  }, [selection]);

  // Escape key & scroll lock
  useEffect(() => {
    if (!selection) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [selection, onClose]);

  if (!selection) return null;

  const jsonPayload =
    selection.kind === 'filing'
      ? JSON.stringify(selection.record.rawRecord, null, 2)
      : JSON.stringify(
          selection.relatedRecords.length > 0
            ? selection.relatedRecords.map((r) => r.rawRecord)
            : {
                issue: selection.issue.title,
                affectedFilingIds: selection.issue.affectedFilingIds,
                affectedFinancialYears: selection.issue.affectedFinancialYears,
              },
          null,
          2
        );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(jsonPayload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={selection.kind === 'filing' ? `Filing ${selection.record.id} details` : selection.issue.title}
    >
      {/* Backdrop */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close details panel"
        className="animate-backdrop-in fixed inset-0 bg-slate-900/35 backdrop-blur-[1px] focus:outline-none"
      />

      {/* Slide-over panel */}
      <aside className="animate-drawer-in relative flex h-full w-full max-w-lg flex-col bg-white shadow-2xl border-l border-slate-200">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0 space-y-1.5">
            {selection.kind === 'filing' ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-[#EEF2FF] px-2 py-0.5 font-mono text-xs font-semibold text-[#3730A3] border border-[#C7D2FE]">
                    {selection.record.id}
                  </span>
                  <Badge tone="slate">{selection.record.form}</Badge>
                  {selection.record.status === 'duplicate_suppressed' && (
                    <Badge tone="rose">Duplicate suppressed</Badge>
                  )}
                  {selection.record.status === 'superseded_revision' && (
                    <Badge tone="purple">Superseded</Badge>
                  )}
                  {selection.record.status === 'conflicting_duplicate' && (
                    <Badge tone="amber">Conflicting</Badge>
                  )}
                  {selection.record.status === 'invalid' && <Badge tone="rose">Invalid</Badge>}
                </div>
                <h2 className="text-base font-semibold leading-snug text-slate-900 sm:text-lg">
                  {selection.title}
                </h2>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <IssueCategoryIcon category={selection.issue.category} />
                  <Badge tone={ACTION_LABEL[selection.issue.action].tone}>
                    {ACTION_LABEL[selection.issue.action].label}
                  </Badge>
                </div>
                <h2 className="text-base font-semibold leading-snug text-slate-900 sm:text-lg">
                  {selection.issue.title}
                </h2>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Summary / Original JSON tab switcher */}
        <div className="flex gap-1 border-b border-slate-200 bg-slate-50 px-5 pt-2">
          <button
            type="button"
            onClick={() => setInnerTab('summary')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition-colors cursor-pointer focus:outline-none ${
              innerTab === 'summary'
                ? 'border-[#4F46E5] text-[#3730A3]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Summary &amp; Notes
          </button>
          <button
            type="button"
            onClick={() => setInnerTab('json')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition-colors cursor-pointer focus:outline-none ${
              innerTab === 'json'
                ? 'border-[#4F46E5] text-[#3730A3]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
            Original JSON
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="scroll-subtle flex-1 overflow-y-auto px-5 py-4">
          {innerTab === 'summary' ? (
            selection.kind === 'filing' ? (
              <div className="space-y-4 text-sm">
                <p className="leading-relaxed text-slate-700">{selection.summary}</p>

                {/* Date & source metadata grid */}
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <div>
                    <div className="text-slate-500">Filing date</div>
                    <div className="mt-0.5 inline-flex items-center gap-1 font-semibold text-slate-900">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {selection.record.filedIso
                        ? formatDateReadable(selection.record.filedIso)
                        : selection.record.rawFiled ?? 'Invalid'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Reporting period</div>
                    <div className="mt-0.5 font-semibold text-[#3730A3]">
                      {selection.record.financialYear
                        ? formatFyLabel(selection.record.financialYear)
                        : 'Point-in-time event'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Raw array row</div>
                    <div className="mt-0.5 font-mono font-semibold text-slate-800">
                      #{selection.record.rawIndex + 1}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Processing status</div>
                    <div className="mt-0.5 font-semibold capitalize text-slate-800">
                      {selection.record.status.replace('_', ' ')}
                    </div>
                  </div>
                </div>

                {/* Key structured figures */}
                {selection.record.form === 'Accounts' && (
                  <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3.5 text-xs">
                    <div className="font-semibold uppercase tracking-wide text-slate-500">
                      Financial Figures (As Reported)
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-600">Raw revenue</span>
                      <span className="font-mono font-medium text-slate-900">
                        {formatRawAmountWithUnit(
                          selection.record.rawRevenue,
                          selection.record.rawUnit
                        )}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-600">Normalized revenue (INR)</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {formatInrExact(selection.record.revenueInr)} (
                        {formatInrCompact(selection.record.revenueInr)})
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-600">Raw profit / loss</span>
                      <span className="font-mono font-medium text-slate-900">
                        {formatRawAmountWithUnit(
                          selection.record.rawProfit,
                          selection.record.rawUnit
                        )}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1">
                      <span className="text-slate-600">Normalized profit / loss</span>
                      <span
                        className={`font-semibold tabular-nums ${
                          (selection.record.profitInr ?? 0) < 0
                            ? 'text-rose-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {formatInrExact(selection.record.profitInr)}
                        {(selection.record.profitInr ?? 0) < 0 ? ' (Loss)' : ''}
                      </span>
                    </div>
                  </div>
                )}

                {selection.record.form === 'Share allotment' && (
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Shares allotted</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {formatNumberIndian(selection.record.shares)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Amount raised</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {formatInrExact(selection.record.raisedInr)}
                      </span>
                    </div>
                  </div>
                )}

                {(selection.record.form === 'Loan registered' ||
                  selection.record.form === 'Loan repaid') && (
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Lender</span>
                      <span className="font-semibold text-slate-900">
                        {selection.record.lender ?? '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Amount</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {formatInrExact(selection.record.amountInr)}
                      </span>
                    </div>
                  </div>
                )}

                {/* Linked transparency notes */}
                {selection.linkedIssues.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Data Quality &amp; Handling Notes ({selection.linkedIssues.length})
                    </div>
                    {selection.linkedIssues.map((iss) => (
                      <div
                        key={iss.id}
                        className={`rounded-lg border p-3 text-xs leading-relaxed ${
                          iss.category === 'suspect'
                            ? 'border-amber-200 bg-amber-50 text-amber-950'
                            : iss.category === 'error'
                              ? 'border-rose-200 bg-rose-50 text-rose-950'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="font-semibold">{iss.title}</div>
                        <p className="mt-1">{iss.description}</p>
                        <p className="mt-1.5">
                          <strong>Handling:</strong> {iss.handling}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4 text-sm leading-relaxed text-slate-700">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    What was found
                  </div>
                  <p className="mt-1">{selection.issue.description}</p>
                </div>

                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Why it matters
                  </div>
                  <p className="mt-1">{selection.issue.whyItMatters}</p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    How it was handled
                  </div>
                  <p className="mt-1 text-slate-800">{selection.issue.handling}</p>
                </div>

                {(selection.issue.originalValue || selection.issue.normalizedValue) && (
                  <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-3.5 text-xs">
                    {selection.issue.originalValue && (
                      <div>
                        <div className="font-semibold uppercase tracking-wide text-slate-500">
                          Original
                        </div>
                        <div className="mt-0.5 break-words font-mono text-slate-800">
                          {selection.issue.originalValue}
                        </div>
                      </div>
                    )}
                    {selection.issue.normalizedValue && (
                      <div className="border-t border-slate-100 pt-2">
                        <div className="font-semibold uppercase tracking-wide text-slate-500">
                          Handled / Normalized
                        </div>
                        <div className="mt-0.5 break-words font-mono text-[#3730A3]">
                          {selection.issue.normalizedValue}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {selection.relatedRecords.length > 0 && onSelectFiling && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Jump to affected filing(s)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selection.relatedRecords.map((rec) => (
                        <button
                          key={rec.rowKey}
                          type="button"
                          onClick={() => onSelectFiling(rec)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-1.5 text-xs font-medium text-[#3730A3] transition-colors hover:bg-[#E0E7FF] cursor-pointer"
                        >
                          <span className="font-mono font-semibold">{rec.id}</span>
                          <span>· {rec.form}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  Unmodified source JSON record{selection.kind === 'issue' ? '(s)' : ''}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy JSON
                    </>
                  )}
                </button>
              </div>
              <pre className="scroll-subtle overflow-x-auto rounded-lg border border-slate-200 bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100">
                {jsonPayload}
              </pre>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

