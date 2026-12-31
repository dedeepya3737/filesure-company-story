import { AlertTriangle, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { DataQualityIssue, NormalizedFiling } from '../types/filings';
import { formatDateReadable, formatFyLabel, formatInrCompact } from '../utils/format';
import { Badge } from './Badge';

interface FilingExplorerProps {
  records: NormalizedFiling[];
  issues: DataQualityIssue[];
  availableCalendarYears: number[];
  availableForms: string[];
  onSelectRecord: (record: NormalizedFiling, linkedIssues: DataQualityIssue[]) => void;
}

const PAGE_SIZES = [10, 25, 50];

export function FilingExplorer({
  records,
  issues,
  availableCalendarYears,
  availableForms,
  onSelectRecord,
}: FilingExplorerProps) {
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [formFilter, setFormFilter] = useState<string>('all');
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);

  const issuesByRowKey = useMemo(() => {
    const map = new Map<string, DataQualityIssue[]>();
    for (const iss of issues) {
      if (iss.affectedRowKeys.length === 0 || iss.id.startsWith('var-null-fy')) continue;
      for (const rk of iss.affectedRowKeys) {
        const list = map.get(rk) ?? [];
        list.push(iss);
        map.set(rk, list);
      }
    }
    return map;
  }, [issues]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (yearFilter !== 'all') {
        if (yearFilter === 'undated') {
          if (r.filedCalendarYear !== null) return false;
        } else if (String(r.filedCalendarYear) !== yearFilter) {
          return false;
        }
      }
      if (formFilter !== 'all' && r.form !== formFilter) return false;
      if (flaggedOnly) {
        const linked = issuesByRowKey.get(r.rowKey) ?? [];
        const hasWarn =
          r.status !== 'active' ||
          linked.some(
            (i) =>
              (i.category === 'error' && !i.id.startsWith('err-order')) ||
              i.category === 'suspect'
          );
        if (!hasWarn) return false;
      }
      if (q) {
        const haystack = [
          r.id,
          r.form,
          r.financialYear ?? '',
          r.filedIso ?? '',
          r.rawFiled ?? '',
          r.lender ?? '',
          r.personName ?? '',
          r.note ?? '',
          ...(r.directors ?? []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [records, search, yearFilter, formFilter, flaggedOnly, issuesByRowKey]);

  useEffect(() => {
    setPage(1);
  }, [search, yearFilter, formFilter, flaggedOnly, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageItems = filtered.slice(startIdx, startIdx + pageSize);

  const hasActiveFilters =
    search.trim().length > 0 || yearFilter !== 'all' || formFilter !== 'all' || flaggedOnly;

  const clearFilters = () => {
    setSearch('');
    setYearFilter('all');
    setFormFilter('all');
    setFlaggedOnly(false);
  };

  return (
    <section id="explorer" className="space-y-4">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Filing Explorer</h2>
        <p className="mt-1 text-sm text-slate-600">
          Search, filter, and click any record—including suppressed duplicates and superseded
          revisions—to inspect its original JSON in the side panel.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="space-y-3 border-b border-slate-200 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_150px_180px]">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, form, director, lender, FY..."
                aria-label="Search filings"
                className="min-h-10 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#C7D2FE]"
              />
            </div>

            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              aria-label="Filter by filing calendar year"
              className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#C7D2FE]"
            >
              <option value="all">All filing years</option>
              {availableCalendarYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
              {records.some((r) => r.filedCalendarYear === null) && (
                <option value="undated">Undated / invalid</option>
              )}
            </select>

            <select
              value={formFilter}
              onChange={(e) => setFormFilter(e.target.value)}
              aria-label="Filter by filing type"
              className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#C7D2FE]"
            >
              <option value="all">All filing types</option>
              {availableForms.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={flaggedOnly}
                  onChange={(e) => setFlaggedOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#4F46E5] focus:ring-[#4F46E5]"
                />
                <span>Warnings / non-active records only</span>
              </label>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 font-medium text-[#3730A3] hover:bg-[#EEF2FF] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear filters
                </button>
              )}
            </div>

            <div className="tabular-nums text-slate-500">
              Showing {filtered.length === 0 ? 0 : startIdx + 1}–
              {Math.min(startIdx + pageSize, filtered.length)} of {filtered.length} record(s)
            </div>
          </div>
        </div>

        <div className="hidden grid-cols-[84px_140px_112px_1fr_28px] gap-3 border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 sm:grid">
          <span>ID</span>
          <span>Filing Type</span>
          <span>Filed Date</span>
          <span>Summary / Flags</span>
          <span />
        </div>

        {pageItems.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No filings match your current search or filter criteria.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {pageItems.map((record) => {
              const linked = issuesByRowKey.get(record.rowKey) ?? [];
              const flagged = linked.some(
                (i) =>
                  (i.category === 'error' && !i.id.startsWith('err-order')) ||
                  i.category === 'suspect'
              );
              const quickSummary = (() => {
                if (record.form === 'Accounts') {
                  return `Rev ${formatInrCompact(record.revenueInr)} · Profit ${formatInrCompact(
                    record.profitInr,
                    { showLossLabel: true }
                  )}`;
                }
                if (record.form === 'Annual return' && record.shareholders !== null) {
                  return `${record.shareholders} shareholder(s)`;
                }
                if (record.form === 'Share allotment') {
                  return `${record.shares ?? '—'} shares · ${formatInrCompact(record.raisedInr)}`;
                }
                if (record.form === 'Loan registered' || record.form === 'Loan repaid') {
                  return `${record.lender ?? '—'} · ${formatInrCompact(record.amountInr)}`;
                }
                if (record.form === 'Director joined' || record.form === 'Director left') {
                  return record.personName ?? '—';
                }
                if (record.form === 'Incorporation') {
                  return `Capital ${formatInrCompact(record.capitalInr)}`;
                }
                return record.isKnownForm ? '—' : 'Unrecognized form';
              })();

              return (
                <button
                  key={record.rowKey}
                  type="button"
                  onClick={() => onSelectRecord(record, linked)}
                  className={`group flex w-full items-start gap-3 px-4 py-3 text-left transition-colors cursor-pointer hover:bg-[#EEF2FF]/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4F46E5] sm:items-center sm:px-5 ${
                    flagged ? 'bg-amber-50/30' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1 grid grid-cols-1 gap-1 sm:grid-cols-[84px_140px_112px_1fr] sm:items-center sm:gap-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900 group-hover:text-[#3730A3]">
                        {record.id}
                      </span>
                      <span className="text-[11px] text-slate-500 sm:hidden">
                        #{record.rawIndex + 1}
                      </span>
                    </div>

                    <div className="truncate text-sm font-medium text-slate-800">{record.form}</div>

                    <div className="text-xs tabular-nums text-slate-600">
                      {record.filedIso
                        ? formatDateReadable(record.filedIso)
                        : record.rawFiled ?? 'Invalid'}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                      {record.financialYear && (
                        <span className="rounded bg-[#EEF2FF] px-1.5 py-0.5 text-[11px] font-medium text-[#3730A3]">
                          {formatFyLabel(record.financialYear)}
                        </span>
                      )}
                      <span className="tabular-nums">{quickSummary}</span>
                      {record.status === 'duplicate_suppressed' && (
                        <Badge tone="rose">Duplicate suppressed</Badge>
                      )}
                      {record.status === 'superseded_revision' && (
                        <Badge tone="purple">Superseded</Badge>
                      )}
                      {record.status === 'conflicting_duplicate' && (
                        <Badge tone="amber">Conflicting</Badge>
                      )}
                      {record.status === 'invalid' && <Badge tone="rose">Invalid</Badge>}
                      {flagged && record.status === 'active' && (
                        <Badge
                          tone="amber"
                          icon={<AlertTriangle className="h-3 w-3" aria-hidden="true" />}
                        >
                          Flagged
                        </Badge>
                      )}
                    </div>
                  </div>

                  <span
                    className="mt-0.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#4F46E5] sm:mt-0"
                    aria-hidden="true"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs sm:flex-row sm:px-5">
          <div className="flex items-center gap-2 text-slate-600">
            <label htmlFor="page-size-select">Rows per page:</label>
            <select
              id="page-size-select"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs focus:border-[#4F46E5] focus:outline-none"
            >
              {PAGE_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Prev
            </button>
            <span className="px-2 tabular-nums text-slate-600">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
            >
              Next
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
