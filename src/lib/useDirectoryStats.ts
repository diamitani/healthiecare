import { useEffect, useState } from 'react';
import { safeJson } from './fetchJson.ts';

export interface DirectoryStats {
  totalListings: number;
  bySource: Record<string, number>;
  byVerificationStatus: Record<string, number>;
  statesCovered: number;
  byState?: Record<string, number>;
}

/** Live coverage counts from the official API; null until loaded. */
export function useDirectoryStats(): DirectoryStats | null {
  const [stats, setStats] = useState<DirectoryStats | null>(null);
  useEffect(() => {
    let active = true;
    fetch('/api/v1/stats')
      .then((r) => (r.ok ? safeJson(r) : null))
      .then((d) => { if (active && d && typeof d.totalListings === 'number') setStats(d); })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  return stats;
}

export const fmtCount = (n: number | undefined | null) =>
  n == null ? '…' : n.toLocaleString('en-US');
