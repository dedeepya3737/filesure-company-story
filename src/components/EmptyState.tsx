import { FolderOpen, RotateCcw } from 'lucide-react';

interface EmptyStateProps {
  companyName: string;
  isCustomUpload: boolean;
  onReset: () => void;
}

export function EmptyState({ companyName, isCustomUpload, onReset }: EmptyStateProps) {
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-8 text-center shadow-xs">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF2FF] text-[#4F46E5]">
        <FolderOpen className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-lg font-semibold text-[#0F172A]">
        No filings found for {companyName}
      </h2>
      <p className="mt-2 text-sm text-[#475569]">
        The JSON file loaded successfully, but its <code className="rounded bg-[#F1F5F9] px-1 py-0.5 text-xs">filings</code> array is empty.
        Upload another dataset with filing records or restore the original sample dataset.
      </p>
      {isCustomUpload && (
        <button
          type="button"
          onClick={onReset}
          className="mt-5 inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#4F46E5] px-4 text-sm font-medium text-white hover:bg-[#3730A3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Restore original dataset
        </button>
      )}
    </div>
  );
}

