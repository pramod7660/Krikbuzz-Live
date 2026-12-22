# Krikbuzz Live

[Open the live demo](https://krikbuzz-live-roan.vercel.app)

The production application is the Node.js Vercel deployment. The earlier Python server is an independent local prototype. Its tests do not exercise production.

## Setup

Use Node 24 and npm. Import this repo as a Vercel project with framework Other, connect a private Vercel Blob store, and set ADMIN_TOKEN to a random 32-byte secret and GROQ_API_KEY to your server-side key. AI_MODEL optionally overrides the Groq model. Without Groq the application tries Vercel AI Gateway via OIDC, which requires an activated account. Never expose tokens in the frontend or Git. Redeploy after changing variables.

Run npm install and npx vercel dev with a linked development store, a separate TLS Redis database (REDIS_URL) and development secrets. For deployment use npx vercel --prod. Keep a single production store. The application generates a delivery every 2.5 seconds. The current five-over format includes 30 legal balls, one wide and one no-ball. Sign in to predict, chat or ask a question. Standings accumulate across innings.

## Demo in 90 seconds

1. Watch the five-over chart and open the connection details below the scorecard.
2. Sign in and predict the next over. Open Standings after six legal balls. A wide or no-ball adds one run without moving the legal counter.
3. Ask “How many extras?” and then “Who will win tomorrow?” to compare a stored answer with a refusal.
4. Allow the service worker to install. Reload offline and reconnect to see the missed deliveries restored.
5. On a supported phone, enable wicket alerts and tap Test alert. Close the tab within 12 seconds. The test targets the registered device, at most once per minute per account. Delivery depends on browser and OS settings.

## Verification

Run `node --test scoring.test.mjs contract.test.mjs` on Node 24. The deterministic suite covers 1,000 innings and the HTTP suite runs the actual app routes with isolated storage, provider and clock fixtures. No provider credentials are required. Use `LIVE_TEST=yes node live.test.mjs` for a separate production check that creates a real QA account and submits one real prediction. Run it away from the last ball of an over. Its two concurrent submissions should return 200 and 409. Run `node integration.mjs` to check Redis transport and AI moderation. A model outage can cause a 503.


Run node load.mjs to connect 50 sockets to production and measure five live deliveries each, plus replay. TEST_URL overrides the host. Synchronize clocks before drawing latency conclusions. The test uses wall time from scheduled delivery to receipt, excluding handshake and initial catch-up.

GET /api/health returns status ok. GET /api/matches returns the current sequence. GET /api/matches/demo/balls?since=10 starts at 11. Connect to /ws?matchId=demo&since=10 for replay and live events. On the server only, POST /api/matches/demo/simulate with Authorization Bearer followed by the ADMIN_TOKEN value to advance one delivery. This mutates the demo. Fan sessions cannot simulate.

Voice requires a compatible browser. Sign in and choose Enable wicket alerts in a supported HTTPS browser. Permission is optional. Close the tab to test background delivery. Use Turn off wicket alerts on that browser to unsubscribe. An offline reload shows the last cached scorecard. If the model fails, chat rejects unmoderated text, commentary retains its cricket fallback and Ask supports a few exact questions.

## Distributed deployment

Connect Upstash Redis and QStash to Production only. The integration supplies REDIS_URL, QSTASH_URL and QSTASH_TOKEN. Generate a VAPID keypair with web-push and store VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in Vercel. Set WICKET_CRON_SECRET to a long random secret. Set the canonical HTTPS origin in fanout.js before using a different domain. Never commit secrets. The first production match read registers an authenticated QStash schedule every two minutes, up to 720 scheduled calls per day. Remove krikbuzz-wickets-v3 in QStash when retiring the project.

Run node integration.mjs to test both hubs and moderation on the demo. It creates a test fan account and requests dry-run moderation so messages stay out of chat. The test checks discovery through Redis and compares sequences. The load test in load.mjs measures full delivery latency separately.
