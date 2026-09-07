import { PROVIDER_STATE_LABELS, type ProviderState } from "@growthos/core";
import { Badge } from "@/components/ui/badge";

/**
 * How a provider's real state is shown (production activation §22, §45).
 *
 * The backend already computes seven distinct states. The integrations page used to flatten them
 * into a live/not-live boolean, which meant every state that means "this looks on but is not
 * really on" — sandbox, degraded, blocked pending Meta's App Review — rendered as the same green
 * pill as genuinely live. The one question the owner comes to this page to answer is "can this
 * actually post to my Instagram, or do I still have to do it myself", and a boolean answered it
 * wrongly.
 */
const TONE: Record<ProviderState, "success" | "warning" | "muted" | "destructive" | "info"> = {
  LIVE: "success",
  SANDBOX: "info",
  DEGRADED: "warning",
  BLOCKED_EXTERNAL: "warning",
  NOT_CONFIGURED: "muted",
  MOCK: "muted",
  ERROR: "destructive",
};

/**
 * Customer-facing wording. The operator console keeps the exact state name; a salon owner needs
 * to know what it means for her business, not which enum member it is.
 */
const OWNER_LABEL: Record<ProviderState, string> = {
  LIVE: "Connected",
  SANDBOX: "Test mode",
  DEGRADED: "Needs attention",
  BLOCKED_EXTERNAL: "Waiting on approval",
  NOT_CONFIGURED: "Not connected",
  MOCK: "Demo mode",
  ERROR: "Not working",
};

export function ProviderStateBadge({
  state,
  audience = "customer",
}: {
  state: ProviderState;
  audience?: "customer" | "operator";
}) {
  return (
    <Badge variant={TONE[state]} data-testid={`provider-state-${state}`}>
      {audience === "operator" ? PROVIDER_STATE_LABELS[state] : OWNER_LABEL[state]}
    </Badge>
  );
}

export function providerOwnerLabel(state: ProviderState): string {
  return OWNER_LABEL[state];
}
