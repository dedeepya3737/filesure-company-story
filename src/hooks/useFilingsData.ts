import { useCallback, useEffect, useState } from 'react';
import { analyzeJsonText } from '../lib/analyze';
import type { CompanyAnalysis } from '../types/filings';

const DEFAULT_DATA_URL = '/filings.json';
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB safety guard

export interface FilingsState {
  loading: boolean;
  analysis: CompanyAnalysis | null;
  datasetVersion: number;
  isCustomUpload: boolean;
  uploadError: string | null;
  loadFile: (file: File) => void;
  resetToDefault: () => void;
}

export function useFilingsData(): FilingsState {
  const [loading, setLoading] = useState(true);
  const [analysis, setAnalysis] = useState<CompanyAnalysis | null>(null);
  const [datasetVersion, setDatasetVersion] = useState(0);
  const [isCustomUpload, setIsCustomUpload] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const loadDefault = useCallback(async () => {
    setLoading(true);
    setUploadError(null);
    try {
      const resp = await fetch(DEFAULT_DATA_URL, { cache: 'no-store' });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} while loading ${DEFAULT_DATA_URL}`);
      }
      const text = await resp.text();
      setAnalysis(analyzeJsonText(text, 'public/filings.json (original sample)'));
      setIsCustomUpload(false);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to fetch the default filings dataset.';
      setAnalysis({
        kind: 'error',
        errorTitle: 'Could not load bundled dataset',
        errorMessage: message,
        companyName: 'Dataset unavailable',
        datasetNote: null,
        sourceLabel: DEFAULT_DATA_URL,
        rawCount: 0,
        activeCount: 0,
        suppressedDuplicateCount: 0,
        filings: [],
        allRecordsSorted: [],
        financialRows: [],
        financialSummary: {
          latestRow: null,
          firstRow: null,
          peakRevenueRow: null,
          reportedYearCount: 0,
          missingYearCount: 0,
          conflictingYearCount: 0,
          lossYears: [],
          cumulativeRevenueInr: null,
          cumulativeProfitInr: null,
          revenueMultiple: null,
          revenueCagrPct: null,
          cagrSpanYears: null,
          hasPartialFirstYear: false,
        },
        timelineGroups: [],
        issues: [],
        issueCounts: { error: 0, suspect: 0, variation: 0, coverage: 0 },
        story: {
          headline: 'Dataset unavailable',
          summaryParagraph: message,
          chapters: [],
          highlights: [],
          caveats: [],
          milestones: [],
          incorporationDateIso: null,
          initialCapitalInr: null,
          foundingDirectors: [],
          latestKnownDirectors: [],
          latestKnownShareholders: null,
          totalEquityRaisedInr: null,
          equityAllotmentCount: 0,
        },
        availableCalendarYears: [],
        availableForms: [],
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDefault();
  }, [loadDefault]);

  const loadFile = useCallback((file: File) => {
    setUploadError(null);
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError(
        `File "${file.name}" exceeds the 10 MB browser upload limit (${(
          file.size /
          (1024 * 1024)
        ).toFixed(1)} MB).`
      );
      return;
    }

    setLoading(true);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const result = analyzeJsonText(content, `Uploaded: ${file.name}`);
      setAnalysis(result);
      setIsCustomUpload(true);
      setDatasetVersion((v) => v + 1);
      setLoading(false);
    };
    reader.onerror = () => {
      setUploadError(`Could not read "${file.name}". Please try again.`);
      setLoading(false);
    };
    reader.readAsText(file);
  }, []);

  const resetToDefault = useCallback(() => {
    setDatasetVersion((v) => v + 1);
    void loadDefault();
  }, [loadDefault]);

  return {
    loading,
    analysis,
    datasetVersion,
    isCustomUpload,
    uploadError,
    loadFile,
    resetToDefault,
  };
}

