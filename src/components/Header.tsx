import { FileUp, RotateCcw } from 'lucide-react';
import { useRef } from 'react';

export type AppTab = 'overview' | 'financials' | 'timeline' | 'audit';

interface HeaderProps {
  companyName: string;
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  attentionCount: number;
  isCustomUpload: boolean;
  onUploadFile: (file: File) => void;
  onReset: () => void;
  showNav: boolean;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'financials', label: 'Financials' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'audit', label: 'Audit & Filings' },
];

export function Header({
  companyName,
  activeTab,
  onTabChange,
  attentionCount,
  isCustomUpload,
  onUploadFile,
  onReset,
  showNav,
}: HeaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    e.target.value = '';
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex min-h-16 items-center justify-between gap-3 py-2">
          <button
            type="button"
            onClick={() => onTabChange('overview')}
            className="flex min-w-0 items-center gap-2.5 rounded-lg text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:ring-offset-2"
          >
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#4F46E5] text-white shadow-xs"
              aria-hidden="true"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <rect x="4" y="3" width="12" height="18" rx="2" stroke="currentColor" strokeWidth="2" />
                <path d="M8 8h4M8 12h4M8 16h2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <circle cx="18" cy="17" r="3" fill="#C7D2FE" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold text-slate-900 sm:text-base">
                  Company Story
                </span>
                <span className="hidden rounded border border-[#C7D2FE] bg-[#EEF2FF] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[#3730A3] sm:inline-block">
                  Filing View
                </span>
              </div>
              <p className="truncate text-xs text-slate-500">{companyName}</p>
            </div>
          </button>

          {showNav && (
            <nav
              aria-label="Primary sections"
              role="tablist"
              className="hidden items-center gap-1 rounded-lg bg-slate-100/80 p-1 lg:flex"
            >
              {NAV_ITEMS.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onTabChange(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-medium transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] active:scale-[0.98] ${
                      isActive
                        ? 'bg-white text-[#3730A3] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.id === 'audit' && attentionCount > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                          isActive
                            ? 'bg-amber-100 text-[#92400E]'
                            : 'bg-amber-100/80 text-[#92400E]'
                        }`}
                      >
                        {attentionCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          <div className="flex shrink-0 items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="sr-only"
              aria-label="Upload filings JSON file"
            />
            {isCustomUpload && (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.98] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] sm:text-sm"
              >
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#4F46E5] px-3 text-xs font-medium text-white transition-all hover:bg-[#4338CA] active:scale-[0.98] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:ring-offset-2 sm:px-3.5 sm:text-sm"
            >
              <FileUp className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">Upload</span>
              <span className="hidden sm:inline">Upload JSON</span>
            </button>
          </div>
        </div>

        {showNav && (
          <nav
            aria-label="Section shortcuts"
            role="tablist"
            className="scroll-subtle -mx-4 flex gap-1 overflow-x-auto border-t border-slate-100 px-4 py-1.5 lg:hidden"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onTabChange(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#EEF2FF] text-[#3730A3] font-semibold'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.id === 'audit' && attentionCount > 0 && (
                    <span className="rounded-full bg-amber-100 px-1.5 py-0.2 text-[10px] font-semibold tabular-nums text-[#92400E]">
                      {attentionCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </header>
  );
}
