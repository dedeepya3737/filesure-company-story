import { AlertOctagon, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CompanyOverview } from './components/CompanyOverview';
import { CompanyTimeline } from './components/CompanyTimeline';
import { DataQualityPanel } from './components/DataQualityPanel';
import { EmptyState } from './components/EmptyState';
import { ErrorState } from './components/ErrorState';
import { FilingDrawer, type DrawerSelection } from './components/FilingDrawer';
import { FilingExplorer } from './components/FilingExplorer';
import { FinancialChart } from './components/FinancialChart';
import { FinancialTable } from './components/FinancialTable';
import { Header, type AppTab } from './components/Header';
import { useFilingsData } from './hooks/useFilingsData';
import type { DataQualityIssue, NormalizedFiling, TimelineEvent } from './types/filings';
import { formatFyLabel, formatInrCompact } from './utils/format';

const VALID_TABS: ReadonlySet<AppTab> = new Set(['overview', 'financials', 'timeline', 'audit']);

function readInitialTab(): AppTab {
  const hash = window.location.hash.replace('#', '') as AppTab;
  return VALID_TABS.has(hash) ? hash : 'overview';
}

function summarizeRecord(r: NormalizedFiling): { title: string; summary: string } {
  switch (r.form) {
    case 'Incorporation':
      return {
        title: 'Company incorporated',
        summary: `Registered with ${formatInrCompact(r.capitalInr)} initial capital${
          r.directors && r.directors.length > 0 ? ` and director(s): ${r.directors.join(', ')}` : ''
        }.`,
      };
    case 'Accounts':
      return {
        title: `${r.isRevisedNote ? 'Revised ' : ''}Accounts for ${formatFyLabel(r.financialYear)}`,
        summary: `Reported revenue ${formatInrCompact(r.revenueInr)} and net ${
          (r.profitInr ?? 0) < 0 ? 'loss' : 'profit'
        } ${formatInrCompact(r.profitInr, { showLossLabel: true })}.`,
      };
    case 'Annual return':
      return {
        title: `Annual return for ${formatFyLabel(r.financialYear)}`,
        summary:
          r.shareholders !== null
            ? `Recorded ${r.shareholders} shareholder(s).`
            : 'Shareholder count not specified.',
      };
    case 'Share allotment':
      return {
        title: 'Equity share allotment',
        summary: `Allotted ${r.shares ?? '—'} shares, raising ${formatInrCompact(r.raisedInr)}.`,
      };
    case 'Loan registered':
      return {
        title: 'Loan registration filed',
        summary: `${formatInrCompact(r.amountInr)} facility from ${r.lender ?? 'unspecified lender'}.`,
      };
    case 'Loan repaid':
      return {
        title: 'Loan repayment filed',
        summary: `Reported repayment of ${formatInrCompact(r.amountInr)} to ${
          r.lender ?? 'unspecified lender'
        }.`,
      };
    case 'Director joined':
      return { title: 'Director appointed', summary: `${r.personName ?? 'An individual'} joined the board.` };
    case 'Director left':
      return { title: 'Director stepped down', summary: `${r.personName ?? 'An individual'} left the board.` };
    default:
      return {
        title: `Filing: ${r.form}`,
        summary: 'Unrecognized filing category retained for inspection.',
      };
  }
}

export default function App() {
  const {
    loading,
    analysis,
    datasetVersion,
    isCustomUpload,
    uploadError,
    loadFile,
    resetToDefault,
  } = useFilingsData();
  const [activeTab, setActiveTab] = useState<AppTab>(() => readInitialTab());
  const [drawer, setDrawer] = useState<DrawerSelection | null>(null);

  const handleTabChange = useCallback((tab: AppTab) => {
    setActiveTab(tab);
    window.history.replaceState(null, '', `#${tab}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Reset to Overview and close drawer whenever user uploads a new dataset or clicks Reset
  useEffect(() => {
    if (datasetVersion === 0) return;
    setDrawer(null);
    setActiveTab('overview');
    window.history.replaceState(null, '', '#overview');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [datasetVersion]);

  const openFiling = useCallback(
    (record: NormalizedFiling, linkedIssues?: DataQualityIssue[]) => {
      if (!analysis) return;
      const linked =
        linkedIssues ??
        analysis.issues.filter(
          (i) => i.affectedRowKeys.includes(record.rowKey) && !i.id.startsWith('var-null-fy')
        );
      const { title, summary } = summarizeRecord(record);
      setDrawer({
        kind: 'filing',
        record,
        title,
        summary,
        linkedIssues: linked,
      });
    },
    [analysis]
  );

  const openFilingById = useCallback(
    (filingId: string) => {
      if (!analysis) return;
      const target =
        analysis.allRecordsSorted.find((r) => r.id === filingId && r.status === 'active') ??
        analysis.allRecordsSorted.find((r) => r.id === filingId);
      if (target) openFiling(target);
    },
    [analysis, openFiling]
  );

  const openTimelineEvent = useCallback((event: TimelineEvent) => {
    setDrawer({
      kind: 'filing',
      record: event.filing,
      title: event.title,
      summary: event.summary,
      linkedIssues: event.linkedIssues,
    });
  }, []);

  const openIssue = useCallback(
    (issue: DataQualityIssue) => {
      if (!analysis) return;
      const related = analysis.allRecordsSorted.filter((r) =>
        issue.affectedRowKeys.includes(r.rowKey)
      );
      setDrawer({
        kind: 'issue',
        issue,
        relatedRecords: related,
      });
    },
    [analysis]
  );

  const attentionCount =
    analysis?.kind === 'ready'
      ? analysis.issueCounts.error + analysis.issueCounts.suspect
      : 0;

  return (
    <div id="top" className="flex min-h-screen flex-col overflow-x-clip bg-[#F8FAFC] text-slate-900">
      <Header
        companyName={analysis?.companyName ?? 'Loading dataset...'}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        attentionCount={attentionCount}
        isCustomUpload={isCustomUpload}
        onUploadFile={loadFile}
        onReset={resetToDefault}
        showNav={analysis?.kind === 'ready'}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {uploadError && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{uploadError}</span>
          </div>
        )}

        {loading && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-slate-600 shadow-xs">
            <Loader2 className="h-7 w-7 animate-spin text-[#4F46E5]" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium">Analyzing company filings…</p>
          </div>
        )}

        {!loading && analysis?.kind === 'error' && (
          <ErrorState
            title={analysis.errorTitle ?? 'Unable to load dataset'}
            message={analysis.errorMessage ?? 'Please check your JSON format and try again.'}
            details={analysis.errorDetails}
            sourceLabel={analysis.sourceLabel}
            isCustomUpload={isCustomUpload}
            onReset={resetToDefault}
          />
        )}

        {!loading && analysis?.kind === 'empty' && (
          <EmptyState
            companyName={analysis.companyName}
            isCustomUpload={isCustomUpload}
            onReset={resetToDefault}
          />
        )}

        {!loading && analysis?.kind === 'ready' && (
          <div key={activeTab} className="animate-tab-in space-y-8">
            {activeTab === 'overview' && (
              <CompanyOverview
                analysis={analysis}
                onNavigateTab={handleTabChange}
                onInspectFilingId={openFilingById}
              />
            )}

            {activeTab === 'financials' && (
              <section id="financials" className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-slate-900">
                    Financial Performance
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    {analysis.financialRows.length > 0
                      ? 'Reported in Indian financial years (Apr–Mar). Mixed rupees, lakhs, and crores are normalized internally to INR without modifying reported figures.'
                      : 'No valid annual Accounts filings were found in this dataset.'}
                  </p>
                </div>
                {analysis.financialRows.length > 0 ? (
                  <>
                    <FinancialChart
                      rows={analysis.financialRows}
                      issues={analysis.issues}
                      onSelectFilingId={openFilingById}
                    />
                    <FinancialTable
                      rows={analysis.financialRows}
                      summary={analysis.financialSummary}
                    />
                  </>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-xs">
                    Add valid <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">Accounts</code>{' '}
                    filings to view revenue, profit/loss, margin, and YoY growth visualizations.
                  </div>
                )}
              </section>
            )}

            {activeTab === 'timeline' && (
              <CompanyTimeline
                groups={analysis.timelineGroups}
                onSelectEvent={openTimelineEvent}
              />
            )}

            {activeTab === 'audit' && (
              <div className="space-y-10">
                <DataQualityPanel
                  issues={analysis.issues}
                  counts={analysis.issueCounts}
                  onSelectIssue={openIssue}
                />
                <FilingExplorer
                  records={analysis.allRecordsSorted}
                  issues={analysis.issues}
                  availableCalendarYears={analysis.availableCalendarYears}
                  availableForms={analysis.availableForms}
                  onSelectRecord={openFiling}
                />
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="mt-auto border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="space-y-1">
            <p className="font-medium text-slate-700">
              Independent interview showcase — not the official FileSure website.
            </p>
            <p>
              Sample dataset source:{' '}
              <a
                href="https://careers.filesure.in/public/data/filings.json"
                target="_blank"
                rel="noreferrer"
                className="text-[#3730A3] underline underline-offset-2 hover:text-[#4F46E5]"
              >
                careers.filesure.in/public/data/filings.json
              </a>
              . All calculations run locally in your browser.
            </p>
          </div>
          {analysis?.kind === 'ready' && analysis.datasetNote && (
            <div className="text-slate-400 sm:text-right">{analysis.datasetNote}</div>
          )}
        </div>
      </footer>

      <FilingDrawer
        selection={drawer}
        onClose={() => setDrawer(null)}
        onSelectFiling={(rec) => openFiling(rec)}
      />
    </div>
  );
}
