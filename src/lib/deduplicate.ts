import type { NormalizedFiling } from '../types/filings';

export interface OutOfOrderTransition {
  prevId: string;
  prevFiledIso: string;
  prevIndex: number;
  currId: string;
  currFiledIso: string;
  currIndex: number;
}

export interface DeduplicationResult {
  records: NormalizedFiling[];
  suppressedDuplicates: NormalizedFiling[];
  conflictingIdGroups: Array<{ id: string; records: NormalizedFiling[] }>;
  outOfOrderTransitions: OutOfOrderTransition[];
}

function canonicalPayload(r: NormalizedFiling): string {
  return JSON.stringify({
    form: r.form,
    filedIso: r.filedIso ?? r.rawFiled,
    financialYear: r.financialYear,
    revenueInr: r.revenueInr,
    profitInr: r.profitInr,
    note: r.note,
    directors: r.directors,
    capitalInr: r.capitalInr,
    shareholders: r.shareholders,
    shares: r.shares,
    raisedInr: r.raisedInr,
    lender: r.lender ? r.lender.toLowerCase() : null,
    amountInr: r.amountInr,
    personName: r.personName ? r.personName.toLowerCase() : null,
  });
}

/**
 * 1) Records out-of-order transitions in the original array order.
 * 2) Suppresses exact semantic duplicates under the same `id`, keeping the canonical ISO-dated row.
 * 3) Preserves conflicting duplicates (same `id`, different payload) and marks all of them
 *    `conflicting_duplicate` so calculations exclude unresolved conflicting values.
 */
export function deduplicateRecords(input: NormalizedFiling[]): DeduplicationResult {
  const records = input.map((r) => ({ ...r }));
  const outOfOrderTransitions: OutOfOrderTransition[] = [];

  let prevValid: NormalizedFiling | null = null;
  for (const r of records) {
    if (!r.filedIso) continue;
    if (prevValid && prevValid.filedIso && r.filedIso < prevValid.filedIso) {
      outOfOrderTransitions.push({
        prevId: prevValid.id,
        prevFiledIso: prevValid.filedIso,
        prevIndex: prevValid.rawIndex,
        currId: r.id,
        currFiledIso: r.filedIso,
        currIndex: r.rawIndex,
      });
    }
    prevValid = r;
  }

  // Group non-invalid records by normalized filing id
  const byId = new Map<string, NormalizedFiling[]>();
  for (const r of records) {
    if (r.status === 'invalid') continue;
    const key = r.id.toUpperCase();
    const list = byId.get(key) ?? [];
    list.push(r);
    byId.set(key, list);
  }

  const suppressedDuplicates: NormalizedFiling[] = [];
  const conflictingIdGroups: Array<{ id: string; records: NormalizedFiling[] }> = [];

  for (const group of byId.values()) {
    if (group.length < 2) continue;

    // Group by semantic payload to distinguish exact duplicates from conflicts
    const byPayload = new Map<string, NormalizedFiling[]>();
    for (const r of group) {
      const payload = canonicalPayload(r);
      const bucket = byPayload.get(payload) ?? [];
      bucket.push(r);
      byPayload.set(payload, bucket);
    }

    if (byPayload.size === 1) {
      // Exact semantic duplicate — prefer ISO-formatted `filed` date as canonical
      const canonical = group.find((r) => r.dateFormatVariant === 'iso') ?? group[0];
      if (!canonical) continue;
      for (const r of group) {
        if (r.rowKey !== canonical.rowKey) {
          r.status = 'duplicate_suppressed';
          r.duplicateOfRowKey = canonical.rowKey;
          suppressedDuplicates.push(r);
        }
      }
    } else {
      // Conflicting duplicate values sharing the same ID:
      // First collapse identical copies inside each payload bucket (optional cleanliness),
      // then mark all remaining distinct versions as conflicting_duplicate.
      const distinctReps: NormalizedFiling[] = [];
      for (const bucket of byPayload.values()) {
        const rep = bucket.find((r) => r.dateFormatVariant === 'iso') ?? bucket[0];
        if (!rep) continue;
        distinctReps.push(rep);
        for (const r of bucket) {
          if (r.rowKey !== rep.rowKey) {
            r.status = 'duplicate_suppressed';
            r.duplicateOfRowKey = rep.rowKey;
            suppressedDuplicates.push(r);
          }
        }
      }
      for (const rep of distinctReps) {
        rep.status = 'conflicting_duplicate';
      }
      const firstId = distinctReps[0]?.id ?? group[0]?.id ?? 'UNKNOWN';
      conflictingIdGroups.push({ id: firstId, records: distinctReps });
    }
  }

  return {
    records,
    suppressedDuplicates,
    conflictingIdGroups,
    outOfOrderTransitions,
  };
}

