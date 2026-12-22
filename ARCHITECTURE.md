# Walkthrough

## One source of truth

One aiohttp event loop owns demo, the simulator and SQLite in WAL mode. Every 2.5 seconds cricket.delivery creates a new snapshot from the previous one. One transaction stores the event and settles predictions before fan-out. The latest persisted snapshot resumes the sequence after restart. Teams alternate independent five-over innings. There is no chase. Wides and no-balls add one without advancing legal balls. Overs are quotient and remainder by six. Run rate is runs times six divided by legal deliveries, zero before the first legal delivery.

## Replay

The client stores the latest 40 balls locally. On a cold visit it fetches a recent window. On reconnect it sends the last sequence to /ws?matchId=demo&since=N. The server captures a high-water mark and registers the queue without yielding. A single sender streams N+1 through that mark from SQLite, then drains the queue in FIFO order. A gap causes another reconnect. Each socket has a bounded queue. A slow consumer eventually disconnects and replays. Commentary is a separate update keyed by sequence. Chat history and standings refresh after reconnect. The sequence guarantee applies to balls only.

## Contention and roles

The only eligible target is nextPick, a one-based innings and over. The first delivery including an extra locks an over. Checking eligibility and inserting have no await between them. A composite primary key prevents duplicate picks. Bucket distance 0, 1 or 2 earns 10, 3 or 0. A shortened final over settles on all-out. Pending picks for unplayed overs are void. Leaderboard totals accumulate across innings. Passwords use salted PBKDF2. Session tokens expire after 24 hours and only their hashes are stored. Protected requests re-read the role. Rate limiting is per process. Add edge limits for signup and login before exposing the service widely.

## Grounding

The model classifies a question into a small set of allowed intents. Only Python formats answers using the stored snapshot, so model output cannot directly introduce a number. Unsupported labels are refused. Intent classification can still pick the wrong fact. Commentary runs after publication, with only delivery outcome fields. A result cue and length filter reject common mistakes, but cannot prove all generated language is accurate. The fallback line remains on rejection. Moderation combines a local filter with a model verdict. No provider credentials are sent to the browser.

## At 100,000 fans

One process would run out of connection, CPU or network capacity. Repeated JSON serialization, SQLite writes, full history reads and leaderboard scans compete with fan-out. Measure event-loop delay, queue depth, commit latency, egress and provider errors. Move durable events and unique picks to PostgreSQL. Elect one fenced simulator writer per match. Publish committed sequence IDs through Redis to multiple socket workers. Subscribe before replay, deduplicate by sequence, and backfill gaps from storage because pub/sub is not durable. Share rate limits and cache serialized frames. Use a durable worker queue for commentary retries. This version has no Redis cluster, wicket push or AI innings recap.
