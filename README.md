# Krikbuzz Live

[Watch the live demo](https://krikbuzz-live-roan.vercel.app) · [Architecture and walkthrough](ARCHITECTURE.md) · [Environment template](.env.example)

A five-over cricket match centre for phones. Follow the score without signing in. Every 2.5 seconds the simulator releases a delivery. Each side plays 30 legal balls plus a wide and a no-ball. Standings carry across innings.

## Test logins

- **Guest.** Open the demo in a private window. Scores, replay, chat history and standings are public.
- **Fan.** Choose **Sign in → Create account**. Use a unique address such as `review-<unique-id>@example.invalid` and a new password of at least eight characters. No email verification is required. Sign out and sign in with that same pair.
- **Generated login.** Run `node reviewer.mjs` in a private terminal with Node 24. It creates one fan on the live demo, verifies login, then prints the unique credentials locally. Set `TEST_URL` to your own origin to test another deployment. Each run creates a persistent account. Avoid CI logs and shared passwords.
- **Admin.** Public registration always produces a fan. For admin testing, use your own development deployment and its server-side `ADMIN_TOKEN`. Never publish an admin token. A normal signed-in fan gets HTTP 403 on simulation.

## Setup

The deployed implementation uses Node.js, native HTTP, ws and browser JavaScript. The Python server is an earlier, independent prototype. Its tests cover only that prototype.

1. Install Node 24 and npm. Clone this repository and work from the root.
2. Install dependencies and copy the blank template.

```sh
npm install
cp .env.example .env.local
node --test scoring.test.mjs contract.test.mjs
```

3. Link a Vercel project with the Other preset using `npx vercel link`. Use a separate private Blob store and TLS Redis database for development. Supply `BLOB_READ_WRITE_TOKEN`, `REDIS_URL` and `GROQ_API_KEY` in the local environment. Set the same variable names with production-specific values in Vercel. Leave `AI_MODEL` blank for automatic model fallback.
4. Run `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` twice in a private terminal. Use separate values for `ADMIN_TOKEN` and `WICKET_CRON_SECRET`. For push, run `npx web-push generate-vapid-keys` and configure the public and private keys. See distributed deployment below for QStash.
5. Run `npx vercel dev`. For full WebSocket and push testing, use a linked HTTPS deployment. Confirm the origin in fanout.js before deploying your own copy. Deploy with `npx vercel --prod` only when ready. Keep actual environment files out of source control.

## Feature status

| Area | Evidence and limits |
| --- | --- |
| M1 Auth and roles | Fan signup, login and fan rejection on admin route tested live. Positive admin advance tested with local fixtures. |
| M2 Score and persistence | Compact Redis archives, 30 legal deliveries plus two extras. Automated checks across 1,000 innings. Fixed five-over contest, both teams bat the full allocation. |
| M3 Realtime | Two 50-client production runs delivered 500 of 500 measured updates. Slowest 66 ms, excluding connection setup. Replay also tested. These are sample results. |
| M4 Predictions | Redis checks the deadline and record version atomically. Concurrent live requests produced one 200 and one 409. |
| M5 Chat | Five attempts per ten seconds. Live dry-run model accepted a friendly message and rejected abuse with 422. Rate limit tested locally. |
| M6 AI | Model selects grounded phrases and intent labels. Server computes statistics. Model availability depends on quota. |
| M7 Interface | Chromium checked at eight widths from 320 to 1280 px. Manual assistive technology review remains open. |
| G1 and G2 | Two hubs exchanged Redis acknowledgements. Three highlights checked against delivery records. |
| Bonus | Offline reload and reconnect passed. Speech transcript simulated. Physical microphone and closed-tab Android push receipt remain unverified. |

## Required API contract

Use `demo` for `:id` and `<id>`. Authenticated requests carry `Authorization: Bearer <token>`.

| Method | Path | Body or result |
| --- | --- | --- |
| GET | `/api/health` | `{"status":"ok"}` |
| POST | `/api/auth/signup` | email, password, name → token and user |
| POST | `/api/auth/login` | email, password → token and user |
| GET | `/api/matches` | matches with the latest delivery |
| GET | `/api/matches/:id/balls?since=<seq>` | balls strictly after seq |
| WebSocket | `/ws?matchId=<id>&since=<seq>` | ordered replay then live messages with type ball and increasing integer seq |
| POST | `/api/matches/:id/predictions` | innings, over, bucket. Allowed buckets are `0-5`, `6-10`, `11+` |
| GET | `/api/matches/:id/leaderboard` | leaderboard |
| POST | `/api/matches/:id/chat` | text |
| POST | `/api/matches/:id/ask` | question → answer |
| POST | `/api/matches/:id/simulate` | Admin bearer only. Advances the live clock by one delivery. |

## AI usage log

| Date (IST) | Assistance | Verification |
| --- | --- | --- |
| 22 Dec 2026 | ChatGPT / Codex assisted with implementation, refactoring, testing, deployment and documentation. Work included replay, Redis, legal-ball accounting, AI guardrails, mobile UI and push. | Node fixtures, live endpoint checks, Redis peer test, Chromium and WebSocket load tests. |
| 23 Dec 2026 | Codex assisted with keyboard tabs, dialog focus, mobile sizing, optional score announcements, offline updates and chat scroll recovery. | Node regression tests and Chromium accessibility checks with axe. |
| 23 Dec 2026 | Codex reviewed wicket logs and added per-device retries, provider outcome logging and isolated push tests. | Run `node --test push.test.mjs` with Node 24. |
| Runtime | Groq selects delivery phrases, classifies match questions, evaluates chat and selects highlight overs. | The server supplies scores and filters output. Unsupported questions are refused. Chat fails closed during an outage. |

AI assistance included substantial code generation. This is a usage summary, not a complete prompt transcript. No provider credentials are required for the offline test suite.

## Demo in 90 seconds

1. Watch the five-over chart and open the connection details below the scorecard.
2. Sign in and predict the next over. Open Standings after six legal balls. A wide or no-ball adds one run without moving the legal counter.
3. Ask “How many extras?” and then “Who will win tomorrow?” to compare a stored answer with a refusal.
4. Allow the service worker to install. Reload offline and reconnect to see the missed deliveries restored.
5. On a supported phone, enable wicket alerts and tap Test alert. Close the tab within 12 seconds. The test targets the registered device, at most once per minute per account. Delivery depends on browser and OS settings.

## Accessibility and mobile controls

Press Tab for the skip link. Use Left, Right, Home and End to change the match view. Escape dismisses the sign-in dialog. **Pause score** freezes the visible score and commentary while the connection keeps receiving deliveries. Predictions resume with the score. **Announce scores** opts into spoken score updates through a screen reader. Fan chat preserves your reading position while new messages arrive.

Run the browser checks with Node 24 and an installed Chromium browser in a disposable checkout.

```sh
npm install --no-save playwright-core@1.53.2 axe-core@4.10.3
CHROME_PATH=/path/to/chromium node accessibility.mjs
```

The browser test opens the live site in a new session. Its synthetic chat messages stay in that browser. Automated rules cannot verify physical device gestures, screen-reader pronunciation or all WCAG criteria.

## Verification

Run `node --test scoring.test.mjs contract.test.mjs` on Node 24. The deterministic suite covers 1,000 innings and the HTTP suite runs the actual app routes with isolated storage, provider and clock fixtures. No provider credentials are required. Use `LIVE_TEST=yes node live.test.mjs` for a separate production check that creates a real QA account and submits one real prediction. Run it away from the last ball of an over. Its two concurrent submissions should return 200 and 409. Run `node integration.mjs` to check Redis transport and AI moderation. A model outage can cause a 503.


Run node load.mjs to connect 50 sockets to production and measure five live deliveries each, plus replay. TEST_URL overrides the host. Synchronize clocks before drawing latency conclusions. The test uses wall time from scheduled delivery to receipt, excluding handshake and initial catch-up.

GET /api/health returns status ok. GET /api/matches returns the current sequence. GET /api/matches/demo/balls?since=10 starts at 11. Connect to /ws?matchId=demo&since=10 for replay and live events. On the server only, POST /api/matches/demo/simulate with Authorization Bearer followed by the ADMIN_TOKEN value to advance one delivery. This mutates the demo. Fan sessions cannot simulate.

Voice requires a compatible browser. Sign in and choose Enable wicket alerts in a supported HTTPS browser. Permission is optional. Close the tab to test background delivery. Use Turn off wicket alerts on that browser to unsubscribe. An offline reload shows the last cached scorecard. If the model fails, chat rejects unmoderated text, commentary retains its cricket fallback and Ask supports a few exact questions.

## Distributed deployment

Connect Upstash Redis and QStash to Production only. The integration supplies REDIS_URL, QSTASH_URL and QSTASH_TOKEN. Generate a VAPID keypair with web-push and store VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in Vercel. Set WICKET_CRON_SECRET to a long random secret. Set the canonical HTTPS origin in fanout.js before using a different domain. Never commit secrets. The first production match read registers an authenticated QStash schedule every two minutes, up to 720 scheduled calls per day. Remove krikbuzz-wickets-v3 in QStash when retiring the project.

Run node integration.mjs to test both hubs and moderation on the demo. It creates a test fan account and requests dry-run moderation so messages stay out of chat. The test checks discovery through Redis and compares sequences. The load test in load.mjs measures full delivery latency separately.
