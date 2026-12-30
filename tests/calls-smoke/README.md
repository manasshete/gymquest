# Local call smoke test (Linux)

Use Node 24. Install the main project dependencies with `npm ci`, then run
`npm install --prefix tests/calls-smoke`. From the project root, start a test Vite
server (no production environment variables):

```sh
VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_PUBLISHABLE_KEY=test npm run dev -- --host 127.0.0.1 --port 4174
```

In another terminal from the root, run `node tests/calls-smoke/smoke.mjs`.
The test runs real Chromium WebRTC peers with generated test audio/video on the
same machine and real call SQL in a disposable PGlite database; Firebase/Vault
transport is stubbed and only local host ICE candidates are used. No network calls
are made to the production Supabase project or actual friends. The test checks
voice/video negotiation, separate remote tracks, mute, camera toggle, end and decline.
It does not replace a physical Android device test, separate-network TURN testing,
or live notification delivery checks.
