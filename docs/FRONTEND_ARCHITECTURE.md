# GrowthOS frontend architecture

## Shape

Next 15 App Router, React 19, Tailwind v4, in `apps/web`. Server components are the default;
`"use client"` is the exception and every one is a deliberate choice.

```
apps/web/src/
  app/
    (auth)/            login, signup
    onboarding/        first-run wizard
    app/               the customer product
      b/[brandId]/     everything scoped to one brand
      billing/ brands/ settings/ team/
    admin/             operator console — super-admin only
    api/               route handlers
    media/[...key]/    authorizing media proxy
  components/
    ui/                design-system primitives
    app/               product-level shared components
  lib/                 session, api client, formatting, vertical labels
```

## Rules that hold today

**Data comes from `@growthos/core`, never from Prisma in a page.** Pages call service functions
that enforce authorization (`authorizeBrand`, `requireUser`). A handful of pages still reach for
`prisma` directly for read-only lists; new code should not.

**URLs for media are resolved at render time.** `MediaAsset` stores a `storageKey` and nothing
else; `mediaUrl()` / `withMediaUrls()` derive the URL from the current origin and driver. Never
persist a URL — see [DEPLOYMENT.md](DEPLOYMENT.md).

**Customer and operator are different products.** `/admin` requires `isSuperAdmin`; the demo
account is deliberately a customer account. Operator-only data — provider model identifiers, job
attempts, storage keys, our cost of goods, what each pilot pays — must never render on a customer
route.

**Provider reality has one source.** `getProviderHealth()` feeds the doctor script, the operator
console and the customer Connections page. Do not hand-maintain a second list.

## Client components

The largest are, in order: the Studio editor (~1.3k lines), Blitz (~700), the Brand Brain editor
(~460), the leads conversion flow (~390). The Studio editor is the one genuine outlier and is a
known maintainability and bundle concern.

`router.refresh()` after a server mutation must come **before** closing a dialog. Closing first
re-renders the subtree and the refresh can lose the race, leaving the owner looking at a list
without the row she just created.

## Server/client boundary hazards

`@growthos/shared` is imported by client components, so it must stay browser-safe. Node-only
helpers live behind explicit subpaths (`@growthos/shared/temp-dirs`) rather than in the barrel —
putting `node:fs` in the barrel breaks `next build` with an unhelpful webpack error.

## The build

`pnpm build` = `prisma generate` → `next build` → `copy-standalone-assets.mjs`.

The copy step is not optional. Next's standalone output deliberately omits `.next/static` and
`public/`, and the ffmpeg binary is only present because it is named in
`outputFileTracingIncludes`. Skip any of that and the server boots, answers health checks, and
serves an unstyled app that cannot render video.

E2E runs against that standalone bundle, not `next start` — see
[README](../README.md#verification).

## Where the frontend is weakest

Named honestly, with detail in [UX_AUDIT.md](UX_AUDIT.md):

- No route-level `loading.tsx` on most brand routes, so navigation has no skeleton.
- Error boundaries print `error.message`, which can be a provider or Prisma exception.
- Forms: 106 of 119 controls have no accessible name; validation is visual-only.
- The mobile drawer has no focus trap and no Escape handling.
- Information architecture exposes implementation modules (Blitz, Studio, Competitors, Brand
  Brain) as navigation.


## Product modes

The app serves two product modes from one component tree. The rule is that mode is **data**, not a
condition scattered through JSX.

Four places branch on mode, and that is the complete list:

| Where | Why it must branch |
|---|---|
| `app/b/[brandId]/page.tsx` | Home is a different screen, not the business dashboard with tiles hidden |
| `app/b/[brandId]/analytics/page.tsx` | Performance measures audience, not money |
| `components/app/shell.tsx` → `navFor(mode)` | A nav table per mode, not conditionals per item |
| `components/app/storyboard.tsx` | A label map. "Ask them to book" is business language |

Everything else — the editor, the idea cards, the storyboard engine, the player, the export panel,
generation progress — is one component reading mode-shaped data.

`ShellBrand.mode` must be passed from every layout that renders `AppShell`. Omitting it silently
renders the business navigation for a creator, which is how a creator workspace ended up showing
Customers and Revenue links during development; the E2E now asserts their absence.
