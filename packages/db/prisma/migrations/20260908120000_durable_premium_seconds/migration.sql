-- Purchased premium seconds stop evaporating (pilot UX §34).
--
-- Credit packs sell credits AND premium seconds. The credits went into the ledger and lasted; the
-- seconds were recomputed on every read as "packs paid for since currentPeriodStart", so changing
-- plan — which resets that date — destroyed seconds the customer had already paid for, and so did
-- the ordinary monthly roll. This column is the other half of the sum: how many purchased seconds
-- have actually been rendered with. Everything else is derived from paid orders.
--
-- Existing rows start at 0. That errs in the customer's favour: nobody is retroactively billed for
-- seconds we previously threw away.
ALTER TABLE "Organization"
  ADD COLUMN "premiumSecondsPurchasedUsed" DOUBLE PRECISION NOT NULL DEFAULT 0;
