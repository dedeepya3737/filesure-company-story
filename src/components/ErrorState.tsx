import { AlertOctagon, RotateCcw } from 'lucide-react';

interface ErrorStateProps {
  title: string;
  message: string;
  details?: string[];
  sourceLabel?: string;
  isCustomUpload: boolean;
  onReset: () => void;
}

export function ErrorState({
  title,
  message,
  details,
  sourceLabel,
  isCustomUpload,
  onReset,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="mx-auto max-w-xl rounded-xl border border-rose-200 bg-white p-6 shadow-xs sm:p-8"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-700">
          <AlertOctagon className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 space-y-2">
          <h2 className="text-lg font-semibold text-[#0F172A]">{title}</h2>
          <p className="text-sm text-[#334155]">{message}</p>
          {sourceLabel && (
            <p className="text-xs text-[#64748B]">
              Source: <span className="font-mono">{sourceLabel}</span>
            </p>
          )}
          {details && details.length > 0 && (
            <ul className="list-disc space-y-1 rounded-lg border border-rose-100 bg-rose-50/60 p-3 pl-7 text-xs text-rose-900">
              {details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          )}
          <div className="pt-2">
            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#4F46E5] px-4 text-sm font-medium text-white hover:bg-[#3730A3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {isCustomUpload ? 'Restore original dataset' : 'Retry loading dataset'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

