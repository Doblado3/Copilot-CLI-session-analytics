# Copilot-CLI-session-analytics
Build a personal, local dashboard to explore Copilot CLI usage during a session and over time. It should make usage easier to understand than scattered session summaries, and help the user relate changes in activity to changes in workflows, skills, models or habits.

## Run the tracer bullet (Windows, Node 24+)

1. `npm install`, then `npm run build`.
2. Start the collector and dashboard: `node dist\main.js`. It prints `http://127.0.0.1:47821/`. Collection runs whether or not the page is open.
3. Start Copilot CLI with the OTel file exporter writing where the collector reads, by setting `COPILOT_OTEL_FILE_EXPORTER_PATH` to `%LOCALAPPDATA%\CopilotAnalytics\otel.jsonl` in your launcher script.
4. Open the page. Totals are shown as partial (never complete), with times in your local time; after you end a session, press "I have ended this session" to record your confirmation.

Optional environment variables: `COPILOT_ANALYTICS_DATA_DIR`, `COPILOT_ANALYTICS_OTEL_FILE`, `COPILOT_ANALYTICS_DB`, `COPILOT_ANALYTICS_PORT`. Tests: `npm test`.
