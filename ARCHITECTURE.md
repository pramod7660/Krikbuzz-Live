# Production walkthrough

## Architecture diagram

```mermaid
flowchart TD
  A["Fan browser"] --> B["HTTP routes in match.js"]
  A <--> C["WebSocket hubs via api/live.js and api/relay.js"]
  B <--> D["Redis data and Pub/Sub"]
  C <--> D
  B <--> E["Private Blob"]
  B --> F["Groq via ai.js"]
  C --> F
  G["QStash every two minutes"] --> B
  B --> H["Web Push"]
  C --> H
  H --> I["Service worker"]
  I --> A
```

## Data model

| Store | Record and key | Lifetime or constraint |
| --- | --- | --- |
| Private Blob | `accounts/<email digest>.json` stores ID, email, display name, role, salt and password hash | Unique account path |
| Private Blob | `sessions/<token digest>.json` stores user and expiry | Server rejects expired sessions after 24 hours |
| Private Blob | `rates/<uid>.json` stores recent attempt timestamps | Rolling ten-second window |
| Blob and Redis | `start.json`, `krikbuzz:epoch`, `krikbuzz:legacy-innings` | Preserve baseline time and format boundary |
| Redis | `krikbuzz:deliveries:v1:<block>` stores 1,440 outcome codes | Sequence identifies position. No expiry set by the app |
| Redis | `krikbuzz:v5:fans.json` contains offset, picks, standings and chat | One active pick per user and over ending sequence. Last 100 messages |
| Redis | `krikbuzz:v5:calls/v1/<innings>.json` and `krikbuzz:v5:summaries/<innings>.json` | Cached for 24 hours |
| Redis | `krikbuzz:subscriptions` hash and per-device, per-sequence send claims | Remove revoked subscriptions. Claims expire after ten minutes |
| Browser | sessionStorage holds the bearer session. localStorage holds recent deliveries. Cache API holds the shell | Last 40 deliveries for offline display |

## Trade-offs

- Replay derives scorecards from compact codes. This keeps storage small but requires preserving the simulator version. Since the seed is reproducible, the demo is unsuitable for wagering.
- One Redis value makes prediction retries straightforward. Heavy concurrent writes contend on the same key. At higher volume, split records and enforce uniqueness in a transactional store.
- Pub/Sub speeds up coordination but cannot replay missed events. The cursor and archive supply recovery. Redis remains a dependency for initialization and shared state.
- Restricting AI to labels and phrase choices protects statistical accuracy but limits expressiveness. Factual templates remain available when the provider throttles.
- Scheduled push reduces dependence on an open tab but adds delay and consumes free-tier quota. Notification delivery is best effort.

## State and reconnect

api/live.js exports the HTTP and WebSocket server from match.js. vercel.json preserves public API paths. The simulator derives the current sequence from a stored epoch, a 2500 ms period and an admin-controlled offset. Teams play a fixed five-over challenge in pairs. The second team sees the first total plus one as a target. Both sides play all five overs even if the target has been passed. A tie is possible. This is a simulation, not a professional rules engine. Each immutable Redis archive block holds 1,440 seeded ball codes, one per sequence. Index zero in block k represents sequence 1440k + 1. Each code is the last hex digit of the original 32-bit outcome seed. The Redis key krikbuzz:legacy-innings freezes the upgrade boundary. Earlier innings have 30 deliveries. New innings use 32 deliveries with one wide and one no-ball at seeded positions, a free hit and 30 legal balls. The archive reader joins adjacent blocks if necessary. cricket.js maps sequences in both directions and computes over boundaries, strike rotation and batter runs. Extra runs accrue to the team only. The clock gates access to future outcomes. Scheduled checks and reads create blocks as needed. Older missing blocks are materialized on replay. The live path can use the seed directly while a cache warms. AI wording is cached separately for one day and older replay uses factual templates. Instances can cache identical records and regenerate missing periods. The simulator uses a deterministic seed, so this is a demo rather than a game for prizes.

A socket advances one cursor through the stored records, yielding after 100 events or when buffered data is high. Another pass recalculates the head, so arrivals during replay follow earlier balls. The UI saves 40 events and reconnects from the most recent sequence. The API streams long histories. Expiring functions are expected to reconnect.

## Auth and contention

Users have salted scrypt password hashes. Random bearer sessions are stored by digest for 24 hours. Public signup always assigns fan. Simulation requires the server-only admin bearer secret. Chat and predictions share a Redis JSON value initialized once from the old private fans Blob. Redis Lua checks the original serialized value and the Redis server clock before replacing the record. The prediction deadline is epoch + (first sequence of requested over minus offset) × 2500 milliseconds. The comparison rejects equal or later times. An admin advance changes the same record, forcing concurrent writers to revalidate. Settled picks roll into cumulative scores on the next submission. Redis is required. Accounts, sessions and chat rate windows still use private Blob with conditional writes. Conflicts trigger a fresh read and validation before retry. One pick per user and ending sequence is accepted while the target is next. Bucket distance awards 10, 3 or 0 points. Scores derive from deterministic final over data. A separate per-user sliding window limits chat attempts. The last 100 messages are retained. Cross-instance chat and standings are refreshed at over boundaries.

## AI

ai.js uses the configured server provider. The model selects one approved cricket call per outcome in an innings batch. Each choice is restricted to the actual outcome. The server inserts the batter name and publishes updates separately. The innings summary selects three overs and renders their stored totals. Ask classifies the question into an allowlist and formats facts from a delivery snapshot. Model prose never supplies a statistic. Misclassification is still possible. Moderation rejects insults locally or by model decision and fails closed if unavailable.

## At 100,000 fans

The shared fan object, repeated reads and per-socket serialization will bottleneck. Move picks to a transactional database with unique keys and server-side deadlines. Use indexed aggregates and partition Redis channels by match. Keep durable cursor replay because pub/sub can lose events. Track connection startup separately from p95 delivery delay. Provider quotas, function duration and Blob operation limits require monitoring.

## Redis fan-out

The /ws and /api/relay entry points run the same server in separate functions. Each active instance subscribes once with a dedicated TLS connection. Other instances receive chat, administrative clock advances and innings starts on the deployment-specific demo channel. Local clocks release individual balls from the same durable innings data to avoid a Redis command for every socket and ball. Missed publications are recoverable through sequence replay. Socket probes with proof=1 report anonymous instance IDs and Redis peer acknowledgements. Client input cannot publish arbitrary events. Pub/sub is best effort. The free Redis quota can be exhausted under sustained traffic.

## Background notifications

The service worker receives encrypted Web Push messages even when the page is closed and opens the scoreboard on tap. Only signed-in fans can register. The backend limits endpoints to recognized push services, saves subscriptions in Redis and removes expired endpoints. Each device and sequence gets a 30-second Redis lease. Success and permanent errors extend it to ten minutes. Network errors, HTTP 408, 429 and 5xx allow another attempt in the overlapping 96-ball window. A provider acceptance does not prove display on the phone. Active hubs dispatch on wickets. An authenticated QStash sweep checks the recent sequence range when no hub is active. Push delivery is best effort with a 150-second TTL and depends on OS notification settings. The offline sweep can lag by two minutes plus provider delay.

## Twenty-minute walkthrough rehearsal

**0–3 minutes — live demo.** Show the score moving, then disconnect and reload. Explain that the worker caches the shell, while local storage keeps the latest 40 balls. The saved score is stale until the ordered replay arrives. Reconnect and check the sequence, not just the displayed total.

**3–7 minutes — trace a delivery.** In match.js follow current, archive, round and pump, then inspect score in cricket.js. If the last seen sequence is 100 and the server is at 104, send 101 through 104. If 105 arrives mid-replay, the next pass includes it. The cursor is per socket. Batch size and bufferedAmount stop a slow connection monopolizing the loop. A gap closes the client socket and the next connection uses the last accepted ball. Show load.mjs and explain why handshake latency is separate.

**7–10 minutes — contention.** Two tabs submit the same pick. Both read the same record. Only the first compare-and-set can succeed. The second rereads and sees the duplicate or a closed over. Show compareAndSet in cricket.js. The deadline is checked inside the atomic Redis operation using TIME. Even if a request passed application validation earlier, it can now be rejected at commit. Seven runs gives 10 points to the middle bucket and 3 to either neighbor.

**10–14 minutes — AI.** Ask who leads and then ask for tomorrow’s winner. Show question in match.js. The model selects an intent. A fixed formatter obtains numbers from a single sequence. It cannot directly write an answer. Wrong intent is still possible. Commentary chooses phrases by outcome asynchronously. Summaries select over IDs. Moderation fails closed when the model is down. Explain why those failure modes differ.

**14–17 minutes — two instances.** Open integration.mjs and trace hello and ack across Redis. Show how live balls follow the clock on both instances. Pub/sub alone cannot replay. For alerts, compare immediate wicket dispatch with the two-minute scheduled fallback. A Redis claim deduplicates attempts. A timeout after provider acceptance can cause a repeat. The service worker uses one notification tag per sequence.

**17–20 minutes — scale.** At 100,000 fans one ball every 2.5 seconds implies 40,000 outbound deliveries per second on average and a burst of 100,000 at once. Benchmark serialization, egress, socket buffers and reconnect floods. Share serialized frames, shard gateways by match, cache recent replay, retain jittered reconnects and replace the shared fan record with indexed picks and incremental standings. The 50-client probe does not establish 100,000-client capacity.


## Recovery and operations

The browser retries with exponential delay capped at 15 seconds plus jitter. Replayed deliveries update the cursor immediately. Large backlogs render at intervals and again at catch-up. The score chart uses the last delivery in each over, so extras count once.

Open Connection details to see a snapshot of Redis read time, sequence and wicket sweep lag. GET /api/matches/demo/status is a point-in-time diagnostic. The socket count is specific to the responding instance. GET /api/health remains the exact contract response. A gap much larger than 48 deliveries warrants checking scheduler logs and quotas. These diagnostics provide no uptime guarantee.

The two-minute schedule runs 720 times daily. Free allowances are shared with other project traffic. Each active hub emits one innings-start event per 80 seconds, in addition to chat and clock changes. Storage reads, AI calls, push volume and concurrency can still exhaust allowances. Monitor Redis commands, QStash messages, Blob usage, Vercel compute and Groq throttling. Retain the epoch and format boundary across deployments.

### Verifying a scheduled push without viewers

Filter production logs by POST /api/matches/demo/wickets. On the same request, look for qstash=true, localClients=0, wsRecent=false and accepted above zero. Each occupied hub refreshes a shared 75-second Redis marker on first connect, every 30 seconds and on final disconnect. The sweep samples it before and after dispatch. Allow old deployments to drain first. A missing pulse is evidence of inactivity, not a device inventory. Check for pulse write failures. Null means telemetry was unavailable. The accepted count is Web Push provider acceptance, not OS display. A duplicate means the device already has a delivery claim. Archive writes run independently of scheduled notifications.

Worker version krik-8 reports the browser notification API result and whether any app windows were open. Each receipt is a random, single-use value with six minutes to expire in Redis. No sign-in cookie is sent. Logs contain the sequence and two booleans only. A successful API call cannot prove a person saw the alert. Old workers and offline devices can leave gaps. To update, visit once in Chrome, let it load, then close all app tabs.
