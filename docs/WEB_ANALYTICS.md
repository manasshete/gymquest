# Vercel Web Analytics

The Vercel project has Web Analytics enabled on its existing Hobby tier (50,000 monthly events, shared across the team; 30-day history; no custom events). It counts anonymous website visits and referrers; it does not count registrations or identify individual visitors. Registered accounts are measured separately in Supabase.

The first-party script runs only on the production website's root and download page. The beforeSend filter permits page views only and strips all query parameters and hash fragments, canonicalizes /download/, and drops auth callback URLs. The wrapper is not included in the portable Android/offline HTML. No user identifiers, fitness measurements, food information, chat text, or custom events are supplied to analytics. The download page privacy FAQ offers a local opt-out; the script also respects Global Privacy Control and Do Not Track. The preference applies to both browser routes on that device. See https://vercel.com/docs/analytics/privacy-policy and https://vercel.com/docs/analytics/redacting-sensitive-data.

Test the script with an isolated mock first-party analytics loader, then verify a real visit to production sends a successful view request. No paid tier or custom events are required.
