# Production walkthrough

## State and reconnect

api/live.js exports the HTTP and WebSocket server from match.js. vercel.json preserves public API paths. The simulator derives the current sequence from a stored epoch, a 2500 ms period and an admin-controlled offset. Five-over innings alternate with no chase, extras or ties to real cricket. Each innings is generated deterministically and persisted as a private JSON array of 30 sequenced delivery records before serving. Inactive intervals are materialized on replay. Instances can cache identical records and regenerate missing periods. The simulator uses a deterministic seed, so this is a demo rather than a game for prizes.

A socket advances one cursor through the stored records, yielding after 100 events or when buffered data is high. Another pass recalculates the head, so arrivals during replay follow earlier balls. The UI saves 40 events and reconnects from the most recent sequence. The API streams long histories. Expiring functions are expected to reconnect.

## Auth and contention

Users have salted scrypt password hashes. Random bearer sessions are stored by digest for 24 hours. Public signup always assigns fan. Simulation requires the server-only admin bearer secret. Chat and predictions share a private Blob with conditional ETag writes. Conflicts trigger a fresh read and validation before retry. One pick per user and ending sequence is accepted while the target is next. Bucket distance awards 10, 3 or 0 points. Scores derive from deterministic final over data. A separate per-user sliding window limits chat attempts. The last 100 messages are retained. Cross-instance chat and standings are refreshed on ball boundaries.

## AI

ai.js uses the configured server provider. The model selects one approved cricket call per outcome in an innings batch. Each choice is restricted to the actual outcome. The server inserts the batter name and publishes updates separately. The innings summary selects three overs and renders their stored totals. Ask classifies the question into an allowlist and formats facts from a delivery snapshot. Model prose never supplies a statistic. Misclassification is still possible. Moderation rejects insults locally or by model decision and fails closed if unavailable.

## At 100,000 fans

The shared fan object, repeated reads and per-socket serialization will bottleneck. Move picks to a transactional database with unique keys and server-side deadlines. Use shared rate limits, indexed aggregates and Redis pub/sub between regional hubs. Keep durable cursor replay because pub/sub can lose events. This build uses Blob coordination, not Redis. Track connection startup separately from p95 delivery delay. Provider quotas, function duration and Blob operation limits require monitoring.
