-- Which Brand Brain answers a model guessed (pilot UX §22, §31).
--
-- Extraction fills only the fields the owner left empty, then every screen showed the result as
-- though she had typed it. Captions are written from these values, so an invented USP or price
-- range became a claim made to her customers in her name, with nothing anywhere saying it was a
-- guess. This column names the fields still awaiting her confirmation.
--
-- Existing rows start empty: we do not know retroactively which values came from a model, and
-- marking everything as unconfirmed would be its own false claim.
ALTER TABLE "BrandBrain"
  ADD COLUMN "aiSuggestedFields" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
