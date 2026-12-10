import { Cache } from "@raycast/api";
import { useCallback, useEffect, useRef, useState } from "react";
import { classifyUsageError, fetchAntigravityUsage } from "./agy";
import type { UsageErrorInfo, UsageSnapshot } from "./types";

const cache = new Cache();
const CACHE_KEY = "antigravity-usage-snapshot-v1";

function readCachedSnapshot(): UsageSnapshot | undefined {
  const raw = cache.get(CACHE_KEY);
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as UsageSnapshot;
    if (parsed && Array.isArray(parsed.buckets)) {
      return parsed;
    }
  } catch {
    // Ignore corrupt cache entries.
  }
  return undefined;
}

function writeCachedSnapshot(snapshot: UsageSnapshot): void {
  try {
    cache.set(CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // Cache writes are best-effort.
  }
}

export interface UseAntigravityUsageResult {
  snapshot?: UsageSnapshot;
  isLoading: boolean;
  isStale: boolean;
  error?: UsageErrorInfo;
  revalidate: () => Promise<void>;
}

export function useAntigravityUsage(agyPath?: string): UseAntigravityUsageResult {
  const [snapshot, setSnapshot] = useState<UsageSnapshot | undefined>(() => readCachedSnapshot());
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isStale, setIsStale] = useState<boolean>(false);
  const [error, setError] = useState<UsageErrorInfo | undefined>(undefined);
  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    try {
      const fresh = await fetchAntigravityUsage(agyPath);
      if (!mountedRef.current || requestId !== requestIdRef.current) return;
      writeCachedSnapshot(fresh);
      setSnapshot(fresh);
      setIsStale(false);
      setError(undefined);
    } catch (err) {
      if (!mountedRef.current || requestId !== requestIdRef.current) return;
      const classified = classifyUsageError(err);
      setError(classified);
      setIsStale((prev) => prev || Boolean(readCachedSnapshot()));
    } finally {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [agyPath]);

  useEffect(() => {
    mountedRef.current = true;
    void load();
    return () => {
      mountedRef.current = false;
    };
  }, [load]);

  return {
    snapshot,
    isLoading,
    isStale: isStale && Boolean(snapshot),
    error,
    revalidate: load,
  };
}
