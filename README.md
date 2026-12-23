# Housing Hues

The Housing Hues website uses static, accessible HTML with a shared editorial design system and the approved layered Marble Muse / HH cube homepage. Production remains on the existing Vercel project, connected to this repository’s `main` branch, at https://www.housinghues.co.za/.

## Development and release

Use Node 22 or later and Python 3 with `beautifulsoup4==4.13.4`. Copy `.env.example` to an untracked `.env.local` and supply the server-side configuration through the hosting provider. Run `npm run dev` for the local site, `npm test` for enquiry-handler tests, and `npm run check` for server syntax checks. `npm run build` renders shared navigation and page metadata, generates the sitemap and route manifest, and prepares the allowlisted `public` deployment directory. Run `python3 scripts/audit_site.py` after a build.

The optional browser audit scripts require Playwright and Chromium; the accessibility audit also requires axe-core. They support explicit dependency paths through `HH_PLAYWRIGHT_PATH`, `HH_CHROMIUM` and `HH_AXE_PATH`. These tools are not production dependencies. Browser form checks intercept external writes; the real storage transport was verified separately with tagged, non-customer records.

## Enquiries

`POST /api/enquiries` validates the complete brief and signs it with Ed25519. The `housing-hues-records` Edge Function in the agency’s authorized Supabase project verifies the signature and timestamp before storing one private JSON record per reference. Identical retries are accepted; changed data cannot silently replace a record with the same reference. The private bucket is `housing-hues-enquiries`; records can be reviewed by authorized project members through the Supabase dashboard. The production signing key belongs only in encrypted environment configuration, never in source control or browser code.

The original Supabase database remains a limited compatibility path only when preferred signed-storage configuration is absent. Private-store failures do not silently fall back or discard project details. The original table cannot hold the full new form; the compatibility path therefore rejects oversized records explicitly.

Email notifications are implemented through an optional Resend adapter, but **automatic delivery is not enabled until a provider credential and verified sender are configured**. Required server-side settings are `RESEND_API_KEY`, `HH_NOTIFICATION_FROM` and `HH_NOTIFICATION_TO` (the intended destination is `housinghues@gmail.com`). A successful storage response is not proof of email delivery. The interface states notification availability and offers prepared email and WhatsApp follow-ups that the visitor chooses to send.

## Content and operations

The Work archive and three dedicated case-study routes retain real project links and clear attribution. Summer Blow is listed as Klerksdorp Summer Blow, 19 December 2026, New Axis at Thys Joint. Talent availability is confirmed by enquiry. Operational support includes proposals, stakeholder documentation, agreement administration, research-supported campaign planning and coordination. Agreement administration is not legal advice.

Existing Vercel Web Analytics is retained. API logs record only enquiry references and error categories; contact details and messages are not intentionally logged. In-memory rate limiting is best effort per serverless instance. The public build excludes credentials, backend code, tests, caches and rejected visual concepts. The apex domain redirects to the verified www domain; both use HTTPS.
