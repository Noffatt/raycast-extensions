export type DisplayMode = "remaining" | "used";
export type SortOrder = "most-used" | "default";
export type GaugeVariant = "ring" | "dial";

export interface AgyUsageBucket {
  id: string;
  name: string;
  description?: string;
  window?: string;
  remaining_fraction?: number;
  reset_time?: string;
}

export interface AgyUsageGroup {
  name: string;
  description?: string;
  buckets: AgyUsageBucket[];
}

export interface AgyUsageEnvelope {
  conversation_id?: string;
  status?: string;
  response?: string;
  error?: string;
  duration_seconds?: number;
  num_turns?: number;
  command?: {
    name?: string;
    data?: {
      description?: string;
      groups?: AgyUsageGroup[];
    };
  };
}

export interface NormalizedBucket {
  id: string;
  groupName: string;
  groupDescription?: string;
  isThirdParty: boolean;
  name: string;
  shortTitle: string;
  window: string;
  windowLabel: string;
  description?: string;
  remainingFraction: number;
  usedFraction: number;
  resetTime?: string;
}

export interface UsageSnapshot {
  fetchedAt: number;
  overviewDescription?: string;
  groups: AgyUsageGroup[];
  buckets: NormalizedBucket[];
}

export type UsageErrorKind = "not-installed" | "auth-required" | "api-key-mode" | "timeout" | "unknown";

export interface UsageErrorInfo {
  kind: UsageErrorKind;
  title: string;
  subtitle: string;
  detail: string;
}
