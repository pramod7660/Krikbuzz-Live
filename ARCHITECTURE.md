# Production walkthrough

## State and reconnect

api/live.js exports the HTTP and WebSocket server from match.js. vercel.json preserves public API paths. The simulator derives the current sequence from a stored epoch, a 2500 ms period and an admin-controlled offset. Five-over innings alternate with no chase, extras or ties to real cricket. Each immutable Redis archive block holds 1,440 seeded ball codes, one per sequence. Index zero in block k represents sequence 1440k + 1. Each code is the last hex digit of the original 32-bit outcome seed. Replaying 30 codes reconstructs the entire innings including strike rotation. The clock gates access to future outcomes. Scheduled checks and reads create blocks as needed. Older missing blocks are materialized on replay. The live path can use the seed directly while a cache warms. AI wording is cached separately for one day and older replay uses factual templates. Instances can cache identical records and regenerate missing periods. The simulator uses a deterministic seed, so this is a demo rather than a game for prizes.

A socket advances one cursor through the stored records, yielding after 100 events or when buffered data is high. Another pass recalculates the head, so arrivals during replay follow earlier balls. The UI saves 40 events and reconnects from the most recent sequence. The API streams long histories. Expiring functions are expected to reconnect.

## Auth and contention

Users have salted scrypt password hashes. Random bearer sessions are stored by digest for 24 hours. Public signup always assigns fan. Simulation requires the server-only admin bearer secret. Chat and predictions share a Redis JSON value initialized once from the old private fans Blob. A Lua comparison of the original serialized value and the stored value makes each replacement atomic. Redis is required. Accounts, sessions and chat rate windows still use private Blob with conditional writes. Conflicts trigger a fresh read and validation before retry. One pick per user and ending sequence is accepted while the target is next. Bucket distance awards 10, 3 or 0 points. Scores derive from deterministic final over data. A separate per-user sliding window limits chat attempts. The last 100 messages are retained. Cross-instance chat and standings are refreshed at over boundaries.

## AI

ai.js uses the configured server provider. The model selects one approved cricket call per outcome in an innings batch. Each choice is restricted to the actual outcome. The server inserts the batter name and publishes updates separately. The innings summary selects three overs and renders their stored totals. Ask classifies the question into an allowlist and formats facts from a delivery snapshot. Model prose never supplies a statistic. Misclassification is still possible. Moderation rejects insults locally or by model decision and fails closed if unavailable.

## At 100,000 fans

The shared fan object, repeated reads and per-socket serialization will bottleneck. Move picks to a transactional database with unique keys and server-side deadlines. Use indexed aggregates and partition Redis channels by match. Keep durable cursor replay because pub/sub can lose events. Track connection startup separately from p95 delivery delay. Provider quotas, function duration and Blob operation limits require monitoring.

## Redis fan-out

The /ws and /api/relay entry points run the same server in separate functions. Each active instance subscribes once with a dedicated TLS connection. Other instances receive chat, administrative clock advances and over boundaries on the demo channel. Local clocks release individual balls from the same durable innings data to avoid a Redis command for every socket and ball. Missed publications are recoverable through sequence replay. Socket probes with proof=1 report anonymous instance IDs and Redis peer acknowledgements. Client input cannot publish arbitrary events. Pub/sub is best effort. The free Redis quota can be exhausted under sustained traffic.

## Background notifications

The service worker receives encrypted Web Push messages even when the page is closed and opens the scoreboard on tap. Only signed-in fans can register. The backend limits endpoints to recognized push services, saves subscriptions in Redis and removes expired endpoints. An expiring SET NX claim prevents duplicate sends for a sequence. Active hubs dispatch on wickets. An authenticated QStash sweep checks the recent sequence range when no hub is active. Push delivery is best effort with a 150-second TTL and depends on OS notification settings. The offline sweep can lag by two minutes plus provider delay.

## Twenty-minute walkthrough rehearsal

**0–3 minutes — live demo.** Show the score moving, then disconnect and reload. Explain that the worker caches the shell, while local storage keeps the latest 40 balls. The saved score is stale until the ordered replay arrives. Reconnect and check the sequence, not just the displayed total.

**3–7 minutes — trace a delivery.** In match.js follow current, archive, round and pump. If the last seen sequence is 100 and the server is at 104, send 101 through 104. If 105 arrives mid-replay, the next pass includes it. The cursor is per socket. Batch size and bufferedAmount stop a slow connection monopolizing the loop. A gap closes the client socket and the next connection uses the last accepted ball. Show load.mjs and explain why handshake latency is separate.

**7–10 minutes — contention.** Two tabs submit the same pick. Both read the same record. Only the first compare-and-set can succeed. The second rereads and sees the duplicate or a closed over. Explain the remaining small timing window between application validation and Redis commit. A production design would check the deadline inside a database transaction. Seven runs gives 10 points to the middle bucket and 3 to either neighbor.

**10–14 minutes — AI.** Ask who leads and then ask for tomorrow’s winner. Show question in match.js. The model selects an intent. A fixed formatter obtains numbers from a single sequence. It cannot directly write an answer. Wrong intent is still possible. Commentary chooses phrases by outcome asynchronously. Summaries select over IDs. Moderation fails closed when the model is down. Explain why those failure modes differ.

**14–17 minutes — two instances.** Open integration.mjs and trace hello and ack across Redis. Show how live balls follow the clock on both instances. Pub/sub alone cannot replay. For alerts, compare immediate wicket dispatch with the two-minute scheduled fallback. A Redis claim deduplicates attempts. A failed provider send after the claim can still lose an alert.

**17–20 minutes — scale.** At 100,000 fans one ball every 2.5 seconds implies 40,000 outbound deliveries per second on average and a burst of 100,000 at once. Benchmark serialization, egress, socket buffers and reconnect floods. Share serialized frames, shard gateways by match, cache recent replay, stagger reconnects and replace the shared fan record with indexed picks and incremental standings. The 50-client probe does not establish 100,000-client capacity.
