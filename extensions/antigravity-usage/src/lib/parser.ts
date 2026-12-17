import type {
  AgyUsageBucket,
  AgyUsageEnvelope,
  AgyUsageGroup,
  DisplayMode,
  NormalizedBucket,
  SortOrder,
  UsageSnapshot,
} from "./types";

export function clampFraction(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function isThirdPartyGroup(groupName: string, bucketId?: string): boolean {
  const lower = groupName.toLowerCase();
  if (bucketId?.toLowerCase().startsWith("3p-")) return true;
  if (lower.includes("gemini")) return false;
  return lower.includes("claude") || lower.includes("gpt") || lower.includes("third") || lower.includes("3p");
}

export function getShortGroupName(groupName: string): string {
  const lower = groupName.toLowerCase();
  if (lower.includes("gemini")) return "Gemini";
  if (lower.includes("claude") && lower.includes("gpt")) return "Claude/GPT";
  if (lower.includes("claude")) return "Claude";
  if (lower.includes("gpt")) return "GPT";
  return groupName.replace(/\s+models$/i, "").trim() || groupName;
}

export function getWindowLabel(windowValue?: string, bucketName?: string): string {
  const w = (windowValue ?? "").toLowerCase().trim();
  if (w === "5h" || w.includes("5-hour") || w.includes("five")) return "5h";
  if (w === "weekly" || w.includes("week") || w === "7d") return "Weekly";
  if (w === "daily" || w.includes("day") || w === "24h") return "Daily";

  const nameLower = (bucketName ?? "").toLowerCase();
  if (nameLower.includes("five hour") || nameLower.includes("5-hour") || nameLower.includes("5h")) return "5h";
  if (nameLower.includes("weekly") || nameLower.includes("week")) return "Weekly";
  if (nameLower.includes("daily")) return "Daily";
  return windowValue || bucketName || "Quota";
}

function getWindowPriority(windowLabel: string): number {
  if (windowLabel === "5h") return 0;
  if (windowLabel === "Daily") return 1;
  if (windowLabel === "Weekly") return 2;
  return 3;
}

function normalizeBucket(group: AgyUsageGroup, bucket: AgyUsageBucket, index: number): NormalizedBucket {
  const remainingFraction = clampFraction(bucket.remaining_fraction ?? 0);
  const usedFraction = clampFraction(1 - remainingFraction);
  const windowLabel = getWindowLabel(bucket.window, bucket.name);
  const shortGroup = getShortGroupName(group.name);
  const id =
    bucket.id || `${shortGroup.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${windowLabel.toLowerCase()}-${index}`;

  return {
    id,
    groupName: group.name,
    groupDescription: group.description,
    isThirdParty: isThirdPartyGroup(group.name, bucket.id),
    name: bucket.name || `${windowLabel} Limit Remaining`,
    shortTitle: `${shortGroup} ${windowLabel}`,
    window: bucket.window || windowLabel.toLowerCase(),
    windowLabel,
    description: bucket.description,
    remainingFraction,
    usedFraction,
    resetTime: bucket.reset_time || undefined,
  };
}

function parseTabSeparatedResponse(responseText: string): AgyUsageGroup[] {
  const groupMap = new Map<string, AgyUsageGroup>();
  const lines = responseText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines) {
    const parts = line.split("\t");
    if (parts.length < 3) continue;
    const [groupName, bucketName, pctText, resetTimeRaw] = parts;
    const match = pctText.match(/(\d+(?:\.\d+)?)\s*%/);
    if (!match) continue;
    const remainingFraction = clampFraction(Number(match[1]) / 100);
    const windowLabel = getWindowLabel(undefined, bucketName);
    const id = `${getShortGroupName(groupName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}-${windowLabel.toLowerCase()}`;

    let group = groupMap.get(groupName);
    if (!group) {
      group = { name: groupName, buckets: [] };
      groupMap.set(groupName, group);
    }
    group.buckets.push({
      id,
      name: bucketName,
      window: windowLabel.toLowerCase(),
      remaining_fraction: remainingFraction,
      reset_time: resetTimeRaw?.trim() || undefined,
    });
  }

  return Array.from(groupMap.values());
}

export function parseAgyUsageOutput(stdout: string, now: Date = new Date()): UsageSnapshot {
  const trimmed = stdout.trim();
  if (!trimmed) {
    throw new Error("Antigravity CLI returned an empty response.");
  }

  let envelope: AgyUsageEnvelope;
  try {
    envelope = JSON.parse(trimmed) as AgyUsageEnvelope;
  } catch {
    throw new Error("Could not parse JSON output from `agy usage --json`.");
  }

  if (envelope.status && envelope.status !== "SUCCESS") {
    throw new Error(envelope.error || `Antigravity CLI returned status ${envelope.status}.`);
  }

  const rawGroups =
    envelope.command?.data?.groups && envelope.command.data.groups.length > 0
      ? envelope.command.data.groups
      : envelope.response
        ? parseTabSeparatedResponse(envelope.response)
        : [];

  const buckets: NormalizedBucket[] = [];
  for (const group of rawGroups) {
    const groupBuckets = Array.isArray(group.buckets) ? group.buckets : [];
    groupBuckets.forEach((bucket, idx) => {
      buckets.push(normalizeBucket(group, bucket, idx));
    });
  }

  return {
    fetchedAt: now.getTime(),
    overviewDescription: envelope.command?.data?.description,
    groups: rawGroups,
    buckets,
  };
}

export function selectBuckets(
  buckets: NormalizedBucket[],
  options: { showThirdParty: boolean; sortOrder: SortOrder },
): NormalizedBucket[] {
  const filtered = options.showThirdParty ? [...buckets] : buckets.filter((b) => !b.isThirdParty);

  if (options.sortOrder === "most-used") {
    return filtered.sort((a, b) => {
      const diff = a.remainingFraction - b.remainingFraction;
      if (Math.abs(diff) > 0.0001) return diff;
      const winDiff = getWindowPriority(a.windowLabel) - getWindowPriority(b.windowLabel);
      if (winDiff !== 0) return winDiff;
      return Number(a.isThirdParty) - Number(b.isThirdParty);
    });
  }

  // Default order: keep groups together (Gemini first, then third-party), with 5h before Weekly inside each group.
  const groupOrder = new Map<string, number>();
  for (const b of filtered) {
    if (!groupOrder.has(b.groupName)) {
      groupOrder.set(b.groupName, groupOrder.size);
    }
  }
  return filtered.sort((a, b) => {
    const gDiff = (groupOrder.get(a.groupName) ?? 0) - (groupOrder.get(b.groupName) ?? 0);
    if (gDiff !== 0) return gDiff;
    return getWindowPriority(a.windowLabel) - getWindowPriority(b.windowLabel);
  });
}

export function getDisplayFraction(bucket: NormalizedBucket, mode: DisplayMode): number {
  return mode === "used" ? bucket.usedFraction : bucket.remainingFraction;
}

export function formatPercent(fraction: number): string {
  return `${Math.round(clampFraction(fraction) * 100)}%`;
}

export function getQuotaColorKey(remainingFraction: number): "green" | "yellow" | "orange" | "red" {
  const f = clampFraction(remainingFraction);
  if (f >= 0.5) return "green";
  if (f >= 0.25) return "yellow";
  if (f >= 0.1) return "orange";
  return "red";
}

export function formatResetCountdown(resetTimeIso?: string, now: Date = new Date()): string | undefined {
  if (!resetTimeIso) return undefined;
  const resetMs = Date.parse(resetTimeIso);
  if (!Number.isFinite(resetMs)) return undefined;

  const diffMs = resetMs - now.getTime();
  if (diffMs <= 0) return "now";

  const totalMinutes = Math.floor(diffMs / 60_000);
  if (totalMinutes < 1) return "<1m";

  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${minutes}m`;
}

export function formatAbsoluteResetTime(resetTimeIso?: string): string | undefined {
  if (!resetTimeIso) return undefined;
  const date = new Date(resetTimeIso);
  if (Number.isNaN(date.getTime())) return undefined;
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatGaugeSubtitle(
  bucket: NormalizedBucket,
  now: Date = new Date(),
  mode: DisplayMode = "used",
): string | undefined {
  const countdown = formatResetCountdown(bucket.resetTime, now);
  if (countdown) {
    return countdown === "now" ? "Resetting" : `Resets ${countdown}`;
  }
  if (bucket.remainingFraction >= 0.995) {
    return mode === "used" ? "Unused" : "Full";
  }
  return undefined;
}

export function formatBucketTooltip(
  bucket: NormalizedBucket,
  mode: DisplayMode,
  isStale: boolean,
  now: Date = new Date(),
): string {
  const pctLabel =
    mode === "used"
      ? `${formatPercent(bucket.usedFraction)} used (${formatPercent(bucket.remainingFraction)} remaining)`
      : `${formatPercent(bucket.remainingFraction)} remaining`;

  const parts = [`${bucket.groupName} · ${bucket.windowLabel}: ${pctLabel}`];
  const countdown = formatResetCountdown(bucket.resetTime, now);
  const abs = formatAbsoluteResetTime(bucket.resetTime);
  if (countdown && abs) {
    parts.push(`Resets in ${countdown} (${abs})`);
  } else if (bucket.description) {
    parts.push(bucket.description);
  }
  if (isStale) {
    parts.push("Showing cached data (last refresh failed)");
  }
  return parts.join(" · ");
}

export function formatUsageSummaryText(snapshot: UsageSnapshot, mode: DisplayMode, now: Date = new Date()): string {
  const lines = snapshot.buckets.map((bucket) => {
    const pct =
      mode === "used"
        ? `${formatPercent(bucket.usedFraction)} used`
        : `${formatPercent(bucket.remainingFraction)} remaining`;
    const countdown = formatResetCountdown(bucket.resetTime, now);
    const resetSuffix = countdown ? ` (resets in ${countdown})` : "";
    return `${bucket.groupName} - ${bucket.windowLabel}: ${pct}${resetSuffix}`;
  });
  return lines.join("\n");
}
