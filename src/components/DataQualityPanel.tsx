import { AlertOctagon, AlertTriangle, ChevronRight, Info, Layers } from 'lucide-react';
import { useState } from 'react';
import type { AnomalyCategory, DataQualityIssue, HandlingAction } from '../types/filings';
import { formatFyLabel } from '../utils/format';
import { Badge, type BadgeTone } from './Badge';

interface DataQualityPanelProps {
  issues: DataQualityIssue[];
  counts: Record<AnomalyCategory, number>;
  onSelectIssue: (issue: DataQualityIssue) => void;
}

type FilterTab = 'all' | AnomalyCategory;

const CATEGORY_META: Record<
  AnomalyCategory,
  { label: string; shortLabel: string; tone: BadgeTone; description: string }
> = {
  error: {
    label: 'Errors & Processing Issues',
    shortLabel: 'Errors',
    tone: 'rose',
    description: 'Confirmed format, ordering, duplicate, or schema problems handled deterministically.',
  },
  suspect: {
    label: 'Suspected Anomalies (Verify)',
    shortLabel: 'Verify',
    tone: 'amber',
    description: 'Potential inconsistencies that cannot be proven from JSON alone; retained or flagged for human review.',
  },
  variation: {
    label: 'Normal Schema & Data Variations',
    shortLabel: 'Variations',
    tone: 'purple',
    description: 'Expected filing variations such as null FYs on corporate events, revisions, mixed units, and loss years.',
  },
  coverage: {
    label: 'Missing Info & Coverage Limits',
    shortLabel: 'Coverage',
    tone: 'slate',
    description: 'Records or corporate metadata absent from this export (not allegations of non-compliance).',
  },
};

const ACTION_LABEL: Record<HandlingAction, { label: string; tone: BadgeTone }> = {
  corrected: { label: 'Corrected / Normalized', tone: 'purple' },
  excluded: { label: 'Excluded from math', tone: 'rose' },
  retained: { label: 'Retained generically', tone: 'slate' },
  flagged: { label: 'Flagged for verification', tone: 'amber' },
  superseded: { label: 'Superseded (kept for audit)', tone: 'purple' },
  noted: { label: 'Noted for context', tone: 'slate' },
};

function CategoryIcon({ category }: { category: AnomalyCategory }) {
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

export function DataQualityPanel({ issues, counts, onSelectIssue }: DataQualityPanelProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>('all');

  const filtered =
    activeTab === 'all' ? issues : issues.filter((iss) => iss.category === activeTab);

  const tabs: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: 'all', label: 'All findings', count: issues.length },
    { id: 'error', label: 'Errors', count: counts.error },
    { id: 'suspect', label: 'Verify', count: counts.suspect },
    { id: 'variation', label: 'Variations', count: counts.variation },
    { id: 'coverage', label: 'Coverage', count: counts.coverage },
  ];

  return (
    <section id="data-quality" className="space-y-4">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">
          Data Quality &amp; Transparency
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Confirmed errors are separated from suspected anomalies, normal variations, and missing
          coverage. Click any card to inspect the full explanation and affected records.
        </p>
      </div>

      {/* Category summary tiles */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(['error', 'suspect', 'variation', 'coverage'] as AnomalyCategory[]).map((cat) => {
          const meta = CATEGORY_META[cat];
          const isSelected = activeTab === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveTab(isSelected ? 'all' : cat)}
              className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] ${
                isSelected
                  ? 'border-[#4F46E5] bg-[#EEF2FF] shadow-xs'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">{meta.shortLabel}</span>
                <CategoryIcon category={cat} />
              </div>
              <div className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
                {counts[cat]}
              </div>
              <p className="mt-1 text-[11px] leading-snug text-slate-500">{meta.description}</p>
            </button>
          );
        })}
      </div>

      {/* Filter tab strip */}
      <div
        role="tablist"
        aria-label="Filter data quality findings"
        className="scroll-subtle flex gap-1.5 overflow-x-auto pb-1"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-all cursor-pointer active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] ${
              activeTab === tab.id
                ? 'border-[#4F46E5] bg-[#4F46E5] text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 md:col-span-2">
            No findings in this category for the current dataset.
          </div>
        ) : (
          filtered.map((iss) => {
            const meta = CATEGORY_META[iss.category];
            const actionMeta = ACTION_LABEL[iss.action];
            return (
              <button
                key={iss.id}
                type="button"
                onClick={() => onSelectIssue(iss)}
                className="group flex w-full items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-xs transition-all cursor-pointer hover:border-[#4F46E5]/60 hover:shadow-sm active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5">
                    <CategoryIcon category={iss.category} />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={meta.tone}>{meta.shortLabel}</Badge>
                      <Badge tone={actionMeta.tone}>{actionMeta.label}</Badge>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 group-hover:text-[#3730A3]">
                      {iss.title}
                    </h3>
                    {(iss.affectedFilingIds.length > 0 ||
                      iss.affectedFinancialYears.length > 0) && (
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500">
                        {iss.affectedFilingIds.length > 0 && (
                          <span className="font-mono text-slate-600">
                            {iss.affectedFilingIds.join(', ')}
                          </span>
                        )}
                        {iss.affectedFinancialYears.length > 0 && (
                          <span>
                            {iss.affectedFinancialYears.map(formatFyLabel).join(', ')}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <span
                  className="mt-1 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#4F46E5]"
                  aria-hidden="true"
                >
                  <ChevronRight className="h-4 w-4" />
                </span>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}
