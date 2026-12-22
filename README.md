# Krikbuzz Live

A phone-first, simulated five-over exhibition. Hyderabad Hawks and Mumbai Tide alternate independent innings. No external sports data is required.

## Run locally

Use Python 3.12 in the repository root.

```sh
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python test_live.py
python server.py
```

In Windows PowerShell activate with `.venv\Scripts\Activate.ps1`. Visit http://localhost:8080 and select Sign in then Create account. Use at least eight password characters. Watching is public. Sign in for predictions, chat and questions. Use two browser profiles to see fan interactions. For offline mode first open the page while connected. Voice input depends on browser speech recognition and microphone permission.

## Deploy one always-on container

Use a Docker host with HTTPS, WebSocket upgrades at /ws, a persistent writable disk at /data and automatic restarts. Disable sleep and keep one replica running through January 31, 2027. The container listens on PORT (default 8080). DB defaults to /data/match.db in Docker. Outside Docker it defaults to match.db.

```sh
docker build -t krikbuzz .
docker run -d --restart unless-stopped -p 8080:8080 -v krik-data:/data -e LLM_KEY -e LLM_MODEL krikbuzz
```

Set LLM_KEY privately on the host. Optional LLM_URL and LLM_MODEL select an OpenAI-compatible chat completions endpoint and model. Defaults are Groq and llama-3.1-8b-instant. Confirm availability and budget with your provider. The simulator alone can make 34,560 requests per day. Never commit keys. Without a key, commentary uses outcome text, chat only uses a basic word filter, and Q&A supports fixed phrases. This mode does not satisfy the AI requirements. With a key, an outage blocks unclassified chat, keeps local calls and refuses unavailable answers. Chat text and questions go to the configured provider. Use fictional data.

To promote a verified account on the host, open the configured file with sqlite3 and run
```sql
UPDATE users SET role='admin' WHERE email='replace-with-verified-address@example.org';
```
No user-supplied role is trusted. POST /api/matches/demo/simulate adds one delivery.

## Check before submission

- Check GET /api/health, sign up and log in, then open two browser profiles. Confirm each score changes within three seconds.
- Disconnect one client for ten seconds. On reconnect compare its feed with GET /api/matches/demo/balls?since=1. Sequence numbers never restart.
- Predict once, try again, and check Standings after the over. Try a message in each window, a sixth message within ten seconds, and an abusive message separately.
- With the LLM enabled, verify commentary changes, top scorer matches the batting card, and unsupported questions are refused. Inspect provider logs for successful requests.
- Run python probe.py https://YOUR-HOST against your own deployment with synchronized clocks. A local result cannot establish internet latency.
- Review ARCHITECTURE.md and every source file before the walkthrough. Do not submit until the deployed link and AI work.
