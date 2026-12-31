import type { RawFilingRecord } from '../types/filings';

export type JsonParseResult =
  | { ok: true; data: unknown }
  | { ok: false; errorTitle: string; errorMessage: string };

export function parseRawJson(text: string): JsonParseResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      ok: false,
      errorTitle: 'Empty JSON input',
      errorMessage: 'The uploaded file or response body is empty. Please provide a valid JSON dataset.',
    };
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return { ok: true, data: parsed };
  } catch (err) {
    return {
      ok: false,
      errorTitle: 'Invalid JSON syntax',
      errorMessage:
        err instanceof Error
          ? `Could not parse JSON: ${err.message}`
          : 'The input could not be parsed as valid JSON.',
    };
  }
}

export interface ValidationResult {
  ok: boolean;
  isEmpty: boolean;
  companyName: string;
  datasetNote: string | null;
  records: RawFilingRecord[];
  errorTitle?: string;
  errorMessage?: string;
  errorDetails?: string[];
  topLevelWarnings: string[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates the outer structure of a filings dataset without throwing.
 * Individual record field validation runs inside normalize.ts so valid rows
 * can still be displayed alongside flagged malformed rows.
 */
export function validateDataset(raw: unknown): ValidationResult {
  const topLevelWarnings: string[] = [];

  if (raw === null || raw === undefined) {
    return {
      ok: false,
      isEmpty: false,
      companyName: 'Unknown Company',
      datasetNote: null,
      records: [],
      errorTitle: 'Missing dataset payload',
      errorMessage: 'Expected a JSON object with a "filings" array, but received null or undefined.',
      topLevelWarnings,
    };
  }

  if (Array.isArray(raw)) {
    return {
      ok: false,
      isEmpty: false,
      companyName: 'Unknown Company',
      datasetNote: null,
      records: [],
      errorTitle: 'Unexpected top-level structure',
      errorMessage:
        'Expected a JSON object containing "company" and "filings" fields, but received a bare array.',
      errorDetails: ['Wrap the array as { "company": "Company Name", "filings": [ ... ] }.'],
      topLevelWarnings,
    };
  }

  if (!isPlainObject(raw)) {
    return {
      ok: false,
      isEmpty: false,
      companyName: 'Unknown Company',
      datasetNote: null,
      records: [],
      errorTitle: 'Invalid dataset structure',
      errorMessage: `Expected a JSON object at the root, but received ${typeof raw}.`,
      topLevelWarnings,
    };
  }

  let companyName = 'Unnamed Company';
  if (typeof raw['company'] === 'string' && raw['company'].trim().length > 0) {
    companyName = raw['company'].trim();
  } else {
    topLevelWarnings.push(
      'The dataset does not include a valid "company" name string; displaying a fallback label.'
    );
  }

  const datasetNote =
    typeof raw['note'] === 'string' && raw['note'].trim().length > 0 ? raw['note'].trim() : null;

  if (!('filings' in raw)) {
    return {
      ok: false,
      isEmpty: false,
      companyName,
      datasetNote,
      records: [],
      errorTitle: 'Missing "filings" field',
      errorMessage: 'The uploaded JSON object does not contain a "filings" array.',
      errorDetails: ['Required format: { "company": "...", "filings": [ ... ] }.'],
      topLevelWarnings,
    };
  }

  if (!Array.isArray(raw['filings'])) {
    return {
      ok: false,
      isEmpty: false,
      companyName,
      datasetNote,
      records: [],
      errorTitle: 'Invalid "filings" field',
      errorMessage: `Expected "filings" to be an array, but received ${
        raw['filings'] === null ? 'null' : typeof raw['filings']
      }.`,
      topLevelWarnings,
    };
  }

  if (raw['filings'].length === 0) {
    return {
      ok: true,
      isEmpty: true,
      companyName,
      datasetNote,
      records: [],
      topLevelWarnings,
    };
  }

  const records: RawFilingRecord[] = [];
  raw['filings'].forEach((item, index) => {
    if (isPlainObject(item)) {
      records.push(item as RawFilingRecord);
    } else {
      // Preserve placeholder object so downstream validation surfaces the bad entry with its index
      records.push({
        __malformed: true,
        __rawValue: item,
        id: `INVALID_${index + 1}`,
      });
    }
  });

  return {
    ok: true,
    isEmpty: false,
    companyName,
    datasetNote,
    records,
    topLevelWarnings,
  };
}

