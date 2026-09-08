# Live provider activation (BRD §33)

Every provider has a real adapter and a mock. The registry picks the real one only when its
credentials exist, so adding a key is the whole activation step. **No secrets appear in this
repository** — all values come from environment variables.

Verify any change with `GET /api/health` (shows the active AI mode) and the Integrations page.

---

## 1. Anthropic / OpenAI (LLM)

| | |
|---|---|
| **Purpose** | Brand extraction, trend classification, opportunity generation, scripts, captions, localization |
| **Env vars** | `ANTHROPIC_API_KEY` or `OPENAI_API_KEY`; `AI_PROVIDER=auto\|anthropic\|openai\|mock` |
| **Account** | console.anthropic.com or platform.openai.com; a paid account with credit |
| **Sandbox** | None. Use a low spend cap on the provider dashboard. |
| **Setup** | 1. Create a key. 2. Set `ANTHROPIC_API_KEY` in the deployment env. 3. Leave `AI_PROVIDER=auto`. 4. Restart web + worker. |
| **Scopes** | N/A |
| **Test** | Open a brand → Blitz → "Generate today's ideas". Then check Admin → cost by provider shows `anthropic` with non-zero tokens. |
| **Success evidence** | `Generation` rows with `provider=anthropic`, non-zero `inputTokens`/`outputTokens`, `costUsd > 0`; `/api/health` reports `ai.mode` as `partial` or `live`. |
| **Rollback** | Unset the key, or set `AI_PROVIDER=mock`. The mock provider resumes immediately; no data migration. |
| **External approval** | None |
| **Cost note** | Tiering is cheap→Haiku 4.5, medium→Sonnet 5, premium→Opus 5. Most pilot traffic is cheap/medium. |

## 2. fal.ai (premium video + images)

| | |
|---|---|
| **Purpose** | The 3–7 second premium hook segment; optional AI images |
| **Env vars** | `FAL_KEY`; optional `VIDEO_PROVIDER`, `VIDEO_MODEL`, `VIDEO_COST_PER_SECOND_USD`, `MAX_PREMIUM_SECONDS_PER_RENDER` (default 10), `MAX_PREMIUM_COST_PER_RENDER` (default 1.5 USD) |
| **Account** | fal.ai account with billing enabled |
| **Sandbox** | None — every call costs money. The per-render caps are the protection. |
| **Setup** | 1. Create a key at fal.ai/dashboard/keys. 2. Set `FAL_KEY`. 3. Optionally pin `VIDEO_MODEL` (default `fal-ai/minimax/video-01`). 4. Set `MAX_PREMIUM_COST_PER_RENDER` low (e.g. `0.4`) for the first live test. 5. Restart. |
| **Scopes** | N/A |
| **Test (minimum spend)** | Pick a content item whose reel plan shows **3s** premium. Open Studio → the estimate panel must show provider `fal`, the model, 3s and a USD/INR figure **before** you click render. Render once. Do not test with a 30s fully generative format. |
| **Success evidence** | A `Generation` row with `kind=VIDEO`, `provider=fal`, `externalId` set, `actualDurationSec≈3`, `costUsd>0`; the final MP4 plays at 1080×1920 with the premium hook at the start. |
| **Rollback** | Unset `FAL_KEY`. Premium segments immediately fall back to deterministic rendering and are labelled as not-real. |
| **External approval** | None |

## 3. YouTube Data API (trend source + Shorts publishing)

| | |
|---|---|
| **Purpose** | Real India trend ingestion (`chart=mostPopular&regionCode=IN`); Shorts upload |
| **Env vars** | `YOUTUBE_API_KEY` (trends), `YOUTUBE_CLIENT_ID` + `YOUTUBE_CLIENT_SECRET` (publishing) |
| **Account** | Google Cloud project with **YouTube Data API v3** enabled |
| **Sandbox** | None; the API has a 10,000 unit/day quota. `videos.list` costs 1 unit, so trend ingestion is cheap. Uploads cost ~1600 units each. |
| **Setup** | 1. Create a GCP project. 2. Enable YouTube Data API v3. 3. Create an API key → `YOUTUBE_API_KEY`. 4. For publishing, create an OAuth client (Web) and add the redirect URI, then set client id/secret. 5. Restart. |
| **Scopes** | `https://www.googleapis.com/auth/youtube.upload` for publishing |
| **Test** | Trends: brand → Trends → "Refresh sources". A `TrendIngestionRun` for provider `YOUTUBE` should report `itemsFound > 0`, and those trends carry a **REAL** provenance badge. |
| **Success evidence** | `Trend` rows with `sourceProvider=YOUTUBE`, `sourceClass=REAL`, `verificationStatus=VERIFIED`. |
| **Rollback** | Unset the key. Curated trends continue to serve the pilot. |
| **External approval** | Publishing beyond your own channel needs an audit; trend reading does not. |

## 4. Meta / Instagram (publishing)

| | |
|---|---|
| **Purpose** | Publishing Reels through the Instagram Content Publishing API |
| **Env vars** | `META_APP_ID`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN` |
| **Account** | Meta developer app; the salon needs an Instagram **Business or Creator** account linked to a Facebook Page |
| **Sandbox** | Development mode works for accounts with a role on the app — usable for one test salon before review. |
| **Setup** | 1. Create the app at developers.facebook.com. 2. Add Instagram Graph API. 3. Configure OAuth redirect. 4. Request `instagram_content_publish`, `instagram_basic`, `pages_show_list`. 5. Set env vars and restart. |
| **Scopes** | `instagram_content_publish`, `instagram_basic`, `pages_show_list`, `business_management` |
| **Test** | Connect the account on Integrations, then publish one item. Watch the publication move QUEUED → UPLOADING → PROCESSING → PUBLISHED. |
| **Success evidence** | `Publication` with `publishMode=API`, `providerKind` not `EXPORT`, a real `externalPostId` and a working `externalUrl`. |
| **Rollback** | Disconnect the account. Export-first publishing is always available and loses no attribution. |
| **External approval** | **App Review required for live publishing on accounts you do not control.** This is the one blocker the pilot deliberately routes around. |

### What is actually missing, in order

Credentials are not the only gap, and calling this "blocked on Meta" hides two things that are
ours to build. State: **`BLOCKED_EXTERNAL`** — but it is not blocked *only* externally.

1. **App Review** — external, Meta's decision. Needed for any account you do not control.
   Development mode covers one test salon with a role on the app, which is enough to prove the
   adapter before review.
2. **An OAuth consent flow — does not exist in this codebase.** There is no start route, no
   callback, no token exchange. `InstagramGraphPublisher.publish()` requires `accessToken` and
   `accountExternalId` from the `SocialAccount` row, and nothing can populate them today; the
   POST that creates a social account cannot even carry a `providerKind`. Setting `META_APP_ID`
   and `META_APP_SECRET` alone changes nothing, which is why Connections says "add a demo
   account" rather than offering a button that pretends otherwise. **This is engineering work
   that follows a credential, not something a key switches on.**
3. **Publicly fetchable media.** Meta pulls the video from a URL we hand it (`video_url`), so the
   app must be reachable from Meta's servers and the media URL must resolve for them. Publishing
   uses a 6-hour signed URL. On local-disk storage behind a laptop this cannot work — object
   storage and a public `APP_URL` are prerequisites, not optional polish.
4. **A Business or Creator account** linked to a Facebook Page, on the salon's side. A personal
   Instagram account cannot be published to by any API.

Until 1 and 2 are both done, export-first is not a fallback — it is the product. It carries
identical attribution, and the customer journey does not depend on this section at all.

## 5. WhatsApp Cloud API (messaging)

| | |
|---|---|
| **Purpose** | Outbound opportunity digests and inbound approve/reject replies. **Not needed for click attribution.** |
| **Env vars** | `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` |
| **Account** | Meta Business account, a verified business, a WhatsApp Business phone number |
| **Sandbox** | Yes — a test number can message a small allow-list without business verification. |
| **Setup** | 1. Add WhatsApp to the Meta app. 2. Get the test number's phone-number id and temporary token. 3. Set the webhook to `https://<host>/api/webhooks/whatsapp` with your verify token. 4. Set env vars and restart. |
| **Scopes** | `whatsapp_business_messaging`, `whatsapp_business_management` |
| **Test** | Integrations → "Send today's digest". The message should arrive; replying "approve 1" should flip the opportunity to APPROVED. |
| **Success evidence** | `WhatsAppMessage` rows with `providerKind=CLOUD` in both directions; the inbound one reaching `status=PROCESSED`. |
| **Rollback** | Unset the credentials; the mock provider records messages locally again. |
| **External approval** | Business verification and template approval for production messaging. |
| **Important** | Tracked click-to-chat (`wa.me`) attribution works **without any of this** and is the pilot path. |

## 6. Razorpay (payments)

| | |
|---|---|
| **Purpose** | Subscription checkout and verified revenue events |
| **Env vars** | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| **Account** | Razorpay account; **test mode keys start with `rzp_test_`** |
| **Sandbox** | Yes — full test mode with test cards and UPI. Never use live keys for verification. |
| **Setup** | 1. Dashboard → Settings → API Keys → generate **test** keys. 2. Settings → Webhooks → add `https://<host>/api/webhooks/razorpay`, select `payment.captured` and `order.paid`, set a secret. 3. Set all three env vars and restart. |
| **Scopes** | N/A |
| **Test** | Billing → choose a plan → Razorpay checkout appears instead of mock checkout. Pay with test card `4111 1111 1111 1111`. Then re-deliver the same webhook from the dashboard and confirm **no duplicate** revenue row appears. |
| **Success evidence** | `PaymentOrder.status=PAID`; credits granted once; replaying the webhook is a no-op (idempotent on `(brand, source, externalId)`). |
| **Rollback** | Unset the keys → mock checkout returns. Existing orders are unaffected. |
| **External approval** | KYC for live mode. Test mode needs none. |
| **Warning** | Never configure live keys in a development environment. |

## 7. Sarvam AI (Indic translation + TTS)

| | |
|---|---|
| **Purpose** | Natural Hindi/Hinglish voiceover and translation |
| **Env vars** | `SARVAM_API_KEY` |
| **Account** | sarvam.ai account |
| **Sandbox** | Free tier credits |
| **Setup** | 1. Create a key. 2. Set `SARVAM_API_KEY`. 3. Restart. |
| **Test** | Render a `VOICEOVER_REEL` in Hindi. The audio track should be speech, not the silent placeholder WAV. |
| **Success evidence** | `Generation` with `kind=TTS`, `provider=sarvam`, `model=bulbul:v1`, `costUsd > 0`. |
| **Rollback** | Unset the key; the mock generates a valid silent WAV of the correct duration. |
| **External approval** | None |

---

## Storage and infrastructure

| Item | Env vars | Notes |
|---|---|---|
| **S3 / Cloudflare R2** | `STORAGE_DRIVER=s3`, `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL` | Without these, media is on local disk and served via `/media/*`. Local disk does not survive a container restart — set S3/R2 before onboarding real salons. |
| **Redis** | `REDIS_URL`, `JOB_DRIVER=bullmq` | Without Redis the inline driver runs jobs in the web process. Fine for 10–20 salons but the worker is preferred. |
| **Webhooks** | `WEBHOOK_SHARED_SECRET` | Required for the lead/revenue webhooks to accept anything. |
| **Token encryption** | `TOKEN_ENCRYPTION_KEY` (32 bytes base64) | Falls back to a key derived from `AUTH_SECRET`. Set it explicitly in production. |
| **Real customer gate** | `REAL_CUSTOMER_MODE` | Must be `true` before the in-app gate can be enabled at all. |

## Activation order for the pilot

1. `DATABASE_URL`, `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY`, `WEBHOOK_SHARED_SECRET` — required.
2. `STORAGE_DRIVER=s3` + bucket credentials — required before real media.
3. `ANTHROPIC_API_KEY` — makes copy genuinely brand-specific rather than template-shaped.
4. `SARVAM_API_KEY` — makes Hindi/Hinglish voiceover real.
5. `FAL_KEY` — makes the premium hook real pixels. Start with a low `MAX_PREMIUM_COST_PER_RENDER`.
6. `YOUTUBE_API_KEY` — adds a live trend source alongside curation.
7. Razorpay **test** keys — verifies the payment path without real charges.
8. Meta app — only if you decide to pursue App Review. **The pilot does not need it.**
