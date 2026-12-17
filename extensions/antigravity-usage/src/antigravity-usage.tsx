import {
  Action,
  ActionPanel,
  Color,
  Icon,
  Keyboard,
  List,
  getPreferenceValues,
  openExtensionPreferences,
  showToast,
  Toast,
} from "@raycast/api";
import { getProgressIcon } from "@raycast/utils";
import { useState } from "react";
import {
  formatAbsoluteResetTime,
  formatPercent,
  formatResetCountdown,
  formatUsageSummaryText,
  getDisplayFraction,
  getQuotaColorKey,
} from "./lib/parser";
import type { DisplayMode, NormalizedBucket } from "./lib/types";
import { useAntigravityUsage } from "./lib/use-antigravity-usage";

interface ExtensionPreferences {
  agyPath?: string;
}

function mapColor(key: ReturnType<typeof getQuotaColorKey>): Color {
  switch (key) {
    case "green":
      return Color.Green;
    case "yellow":
      return Color.Yellow;
    case "orange":
      return Color.Orange;
    case "red":
      return Color.Red;
  }
}

function formatUpdatedAt(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(timestamp));
}

function buildBucketMarkdown(bucket: NormalizedBucket, overview?: string): string {
  const lines: string[] = [`# ${bucket.groupName}`, `## ${bucket.name}`];
  if (bucket.description) {
    lines.push("", bucket.description);
  }
  if (bucket.groupDescription) {
    lines.push("", "### Included Models", bucket.groupDescription.replace(/^Models within this group:\s*/i, ""));
  }
  if (overview) {
    lines.push("", "---", `_${overview}_`);
  }
  return lines.join("\n");
}

export default function AntigravityUsageCommand() {
  const { agyPath } = getPreferenceValues<ExtensionPreferences>();
  const [displayMode, setDisplayMode] = useState<DisplayMode>("used");
  const { snapshot, isLoading, isStale, error, revalidate } = useAntigravityUsage(agyPath);

  const now = new Date();
  const summaryText = snapshot ? formatUsageSummaryText(snapshot, displayMode, now) : "";

  async function handleRefresh() {
    await revalidate();
    await showToast({
      style: Toast.Style.Success,
      title: "Antigravity Usage Refreshed",
    });
  }

  // Group normalized buckets back by their model group, with 5h before Weekly.
  const groupedBuckets = new Map<string, NormalizedBucket[]>();
  if (snapshot) {
    for (const bucket of snapshot.buckets) {
      const existing = groupedBuckets.get(bucket.groupName) ?? [];
      existing.push(bucket);
      groupedBuckets.set(bucket.groupName, existing);
    }
    for (const [, list] of groupedBuckets) {
      list.sort((a, b) => (a.windowLabel === "5h" ? -1 : b.windowLabel === "5h" ? 1 : 0));
    }
  }

  const hasBuckets = Boolean(snapshot && snapshot.buckets.length > 0);

  return (
    <List
      isLoading={isLoading}
      isShowingDetail={hasBuckets}
      searchBarPlaceholder="Filter Antigravity model quotas..."
      searchBarAccessory={
        <List.Dropdown
          tooltip="Display Mode"
          value={displayMode}
          onChange={(val) => setDisplayMode(val as DisplayMode)}
        >
          <List.Dropdown.Item title="Used Quota" value="used" />
          <List.Dropdown.Item title="Remaining Quota" value="remaining" />
        </List.Dropdown>
      }
    >
      {!hasBuckets ? (
        <List.EmptyView
          icon={error ? Icon.ExclamationMark : Icon.Gauge}
          title={error ? error.title : "No Antigravity Quota Data"}
          description={error ? error.subtitle : "Run `agy` in a terminal to verify your sign-in, then refresh."}
          actions={
            <ActionPanel>
              <Action title="Refresh Usage" icon={Icon.ArrowClockwise} onAction={handleRefresh} />
              <Action title="Open Extension Preferences" icon={Icon.Gear} onAction={openExtensionPreferences} />
              <Action.OpenInBrowser
                title="Open Antigravity CLI Docs"
                url="https://antigravity.google/docs/cli/commands/usage"
              />
            </ActionPanel>
          }
        />
      ) : (
        Array.from(groupedBuckets.entries()).map(([groupName, buckets]) => (
          <List.Section
            key={groupName}
            title={groupName}
            subtitle={
              isStale
                ? "Cached (refresh failed)"
                : snapshot
                  ? `Updated ${formatUpdatedAt(snapshot.fetchedAt)}`
                  : undefined
            }
          >
            {buckets.map((bucket) => {
              const displayFraction = getDisplayFraction(bucket, displayMode);
              const pctText = formatPercent(displayFraction);
              const color = mapColor(getQuotaColorKey(bucket.remainingFraction));
              const countdown = formatResetCountdown(bucket.resetTime, now);
              const absReset = formatAbsoluteResetTime(bucket.resetTime);

              return (
                <List.Item
                  key={bucket.id}
                  id={bucket.id}
                  title={bucket.windowLabel === "5h" ? "5-Hour Window" : `${bucket.windowLabel} Window`}
                  subtitle={countdown ? `Resets in ${countdown}` : displayMode === "used" ? "Unused" : "Full"}
                  icon={getProgressIcon(displayFraction, color)}
                  accessories={[
                    {
                      tag: {
                        value: `${pctText} ${displayMode}`,
                        color,
                      },
                    },
                  ]}
                  detail={
                    <List.Item.Detail
                      markdown={buildBucketMarkdown(bucket, snapshot?.overviewDescription)}
                      metadata={
                        <List.Item.Detail.Metadata>
                          <List.Item.Detail.Metadata.Label title="Model Group" text={bucket.groupName} />
                          <List.Item.Detail.Metadata.Label title="Window" text={bucket.windowLabel} />
                          <List.Item.Detail.Metadata.Separator />
                          <List.Item.Detail.Metadata.TagList title="Quota">
                            {displayMode === "used" ? (
                              <>
                                <List.Item.Detail.Metadata.TagList.Item
                                  text={`${formatPercent(bucket.usedFraction)} used`}
                                  color={color}
                                />
                                <List.Item.Detail.Metadata.TagList.Item
                                  text={`${formatPercent(bucket.remainingFraction)} remaining`}
                                  color={Color.SecondaryText}
                                />
                              </>
                            ) : (
                              <>
                                <List.Item.Detail.Metadata.TagList.Item
                                  text={`${formatPercent(bucket.remainingFraction)} remaining`}
                                  color={color}
                                />
                                <List.Item.Detail.Metadata.TagList.Item
                                  text={`${formatPercent(bucket.usedFraction)} used`}
                                  color={Color.SecondaryText}
                                />
                              </>
                            )}
                          </List.Item.Detail.Metadata.TagList>
                          <List.Item.Detail.Metadata.Label
                            title="Resets In"
                            text={
                              countdown
                                ? `${countdown}${absReset ? ` (${absReset})` : ""}`
                                : displayMode === "used"
                                  ? "Not started (0% used)"
                                  : "Not started (100% full)"
                            }
                          />
                          {snapshot ? (
                            <List.Item.Detail.Metadata.Label
                              title="Last Updated"
                              text={
                                isStale
                                  ? `${formatUpdatedAt(snapshot.fetchedAt)} (stale)`
                                  : formatUpdatedAt(snapshot.fetchedAt)
                              }
                            />
                          ) : null}
                          {error && isStale ? (
                            <List.Item.Detail.Metadata.Label title="Last Refresh Error" text={error.subtitle} />
                          ) : null}
                        </List.Item.Detail.Metadata>
                      }
                    />
                  }
                  actions={
                    <ActionPanel>
                      <Action
                        title="Refresh Usage"
                        icon={Icon.ArrowClockwise}
                        shortcut={Keyboard.Shortcut.Common.Refresh}
                        onAction={handleRefresh}
                      />
                      <Action.CopyToClipboard title="Copy Usage Summary" content={summaryText} />
                      <Action.CopyToClipboard
                        title="Copy Window Summary"
                        content={`${bucket.groupName} (${bucket.windowLabel}): ${pctText} ${displayMode}${countdown ? `, resets in ${countdown}` : ""}`}
                      />
                      <Action title="Open Extension Preferences" icon={Icon.Gear} onAction={openExtensionPreferences} />
                      <Action.OpenInBrowser
                        title="Open Antigravity Usage Docs"
                        url="https://antigravity.google/docs/cli/commands/usage"
                      />
                    </ActionPanel>
                  }
                />
              );
            })}
          </List.Section>
        ))
      )}
    </List>
  );
}
