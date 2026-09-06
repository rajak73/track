import {
  CONVERSION_PAST_TENSE,
  verticalRegistry,
  type ConversionType,
  type VerticalDefinition,
} from "@growthos/shared";

/**
 * UI vertical vocabulary (BRD §19).
 *
 * One helper resolves every label the interface needs, so no page branches on a vertical
 * name and no salon term leaks into a generic screen.
 */
export interface VerticalLabels {
  vertical: VerticalDefinition;
  /** "Services" / "Menu" / "Products" / "Plans" */
  offerings: string;
  offeringSingular: string;
  /** "Bookings" / "Orders" / "Purchases" / "Signups" */
  conversions: string;
  conversionSingular: string;
  /** Label for the setup page in navigation. */
  setupLabel: string;
  /** What a tracked destination is called here. */
  destinationLabel: string;
  /** Staff action for recording an outcome: "Mark booked" / "Mark ordered". */
  markLabel: string;
}

export function verticalLabels(verticalKey: string | null | undefined): VerticalLabels {
  const v = verticalRegistry.get(verticalKey);
  const dest = v.attributionDestinations[0];
  const conversionType = (v.conversionTypes[0] ?? "CUSTOM") as ConversionType;
  return {
    vertical: v,
    markLabel: `Mark ${CONVERSION_PAST_TENSE[conversionType]}`,
    offerings: v.offeringLabel.plural,
    offeringSingular: v.offeringLabel.singular,
    conversions: v.conversionLabel.plural,
    conversionSingular: v.conversionLabel.singular,
    setupLabel: `${v.label.split(" ")[0]} setup`,
    destinationLabel:
      dest === "WHATSAPP"
        ? "WhatsApp"
        : dest === "STORE"
          ? "Store"
          : dest === "RESERVATION"
            ? "Reservations"
            : "Website",
  };
}
