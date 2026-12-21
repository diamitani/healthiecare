import { useEffect, useState } from 'react';

export interface DirectoryStats {
  totalListings: number;
  bySource: Record<string, number>;
  byVerificationStatus: Record<string, number>;
  statesCovered: number;
}

/** Live coverage counts from the official API; null until loaded. */
export function useDirectoryStats(): DirectoryStats | null {
  const [stats, setStats] = useState<DirectoryStats | null>(null);
  useEffect(() => {
    let active = true;
    fetch('/api/v1/stats')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (active && d && typeof d.totalListings === 'number') setStats(d); })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  return stats;
}

export const fmtCount = (n: number | undefined | null) =>
  n == null ? '…' : n.toLocaleString('en-US');
