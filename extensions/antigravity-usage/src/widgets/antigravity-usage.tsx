import {
  Action,
  ActionPanel,
  Color,
  Icon,
  LaunchType,
  Widget,
  getPreferenceValues,
  launchCommand,
  openCommandPreferences,
  openExtensionPreferences,
} from "@raycast/api";
import {
  formatBucketTooltip,
  formatGaugeSubtitle,
  formatPercent,
  formatUsageSummaryText,
  getDisplayFraction,
  getQuotaColorKey,
  selectBuckets,
} from "../lib/parser";
import type { DisplayMode, GaugeVariant, NormalizedBucket, SortOrder } from "../lib/types";
import { useAntigravityUsage } from "../lib/use-antigravity-usage";

interface WidgetPreferences {
  agyPath?: string;
  gaugeVariant?: GaugeVariant;
  displayMode?: DisplayMode;
  sortOrder?: SortOrder;
  showThirdParty?: boolean;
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

async function openFullUsageCommand(): Promise<void> {
  await launchCommand({ name: "antigravity-usage", type: LaunchType.UserInitiated });
}

export default function AntigravityUsageWidget() {
  const prefs = getPreferenceValues<WidgetPreferences>();
  const variant: GaugeVariant = prefs.gaugeVariant === "dial" ? "dial" : "ring";
  const displayMode: DisplayMode = prefs.displayMode === "remaining" ? "remaining" : "used";
  const sortOrder: SortOrder = prefs.sortOrder === "default" ? "default" : "most-used";
  const showThirdParty = prefs.showThirdParty ?? true;

  const { snapshot, isLoading, isStale, error, revalidate } = useAntigravityUsage(prefs.agyPath);

  const now = new Date();
  const buckets: NormalizedBucket[] = snapshot ? selectBuckets(snapshot.buckets, { showThirdParty, sortOrder }) : [];

  const summaryText = snapshot ? formatUsageSummaryText(snapshot, displayMode, now) : "";

  const cardActions = (
    <ActionPanel>
      <Action title="Open Antigravity Usage" icon={Icon.BarChart} onAction={openFullUsageCommand} />
      <Action title="Refresh Usage" icon={Icon.ArrowClockwise} onAction={revalidate} />
      {summaryText ? <Action.CopyToClipboard title="Copy Usage Summary" content={summaryText} /> : null}
      <Action title="Configure Widget" icon={Icon.Gear} onAction={openCommandPreferences} />
      <Action title="Configure Extension" icon={Icon.Cog} onAction={openExtensionPreferences} />
    </ActionPanel>
  );

  const emptyTitle = error ? error.title : "No Quota Data";
  const emptySubtitle = error ? error.subtitle : "No Antigravity model quotas reported yet.";

  return (
    <Widget.Gauges isLoading={isLoading} variant={variant} actions={cardActions}>
      <Widget.EmptyState title={emptyTitle} subtitle={emptySubtitle} />
      {buckets.map((bucket) => {
        const fraction = getDisplayFraction(bucket, displayMode);
        const value = formatPercent(fraction);
        const subtitle = formatGaugeSubtitle(bucket, now, displayMode);
        const color = mapColor(getQuotaColorKey(bucket.remainingFraction));
        const tooltip = formatBucketTooltip(bucket, displayMode, isStale, now);

        return (
          <Widget.Gauges.Item
            key={bucket.id}
            id={bucket.id}
            title={bucket.shortTitle}
            subtitle={subtitle}
            fraction={fraction}
            value={value}
            color={color}
            isStale={isStale}
            tooltip={tooltip}
            actions={
              <ActionPanel>
                <Action title="Open Antigravity Usage" icon={Icon.BarChart} onAction={openFullUsageCommand} />
                <Action title="Refresh Usage" icon={Icon.ArrowClockwise} onAction={revalidate} />
                <Action.CopyToClipboard title="Copy Quota Details" content={tooltip} />
                <Action title="Configure Widget" icon={Icon.Gear} onAction={openCommandPreferences} />
              </ActionPanel>
            }
          />
        );
      })}
    </Widget.Gauges>
  );
}
