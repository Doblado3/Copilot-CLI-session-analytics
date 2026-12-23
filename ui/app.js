const sessionSelect = document.getElementById("session");
const detail = document.getElementById("detail");
const healthEl = document.getElementById("health");

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

const pad = (n) => String(n).padStart(2, "0");

// yyyy-mm-dd HH:mm in the machine's local time.
function formatTime(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function measureText(m, unit) {
  return m.status === "unknown" ? "Unknown" : `${Number(m.value).toLocaleString("en")} ${unit}`;
}

function row(label, value) {
  const tr = el("tr");
  tr.append(el("th", label), el("td", value));
  return tr;
}

async function post(path) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
}

function renderSession(s) {
  detail.replaceChildren();
  const status = s.inputTokens.status === "unknown" && s.nanoAiu.status === "unknown" ? "unknown" : "partial";
  const head = el("p");
  head.append("Completeness: ", el("span", status.toUpperCase(), `badge ${status}`));
  head.append(el("span", `  ${s.modelCalls} model calls, ${s.rootInteractions} root interactions`, "muted"));

  const table = el("table");
  table.append(
    row("Input tokens", measureText(s.inputTokens, "tokens")),
    row("Output tokens", measureText(s.outputTokens, "tokens")),
    row("Cache read", measureText(s.cacheReadTokens, "tokens")),
    row("Cache write", measureText(s.cacheWriteTokens, "tokens")),
    row("AI credits", measureText(s.aiCredits, "credits")),
    row("Observed activity", `${formatTime(s.firstActivityUtc)} to ${formatTime(s.lastActivityUtc)}`),
    row("Session end", s.endConfirmedAtUtc ? `Confirmed by you at ${formatTime(s.endConfirmedAtUtc)}` : "Not confirmed"),
  );
  detail.append(head, table);
  if (!s.endConfirmedAtUtc) {
    const button = el("button", "I have ended this session");
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await post(`/api/sessions/${encodeURIComponent(s.sessionId)}/confirm-ended`);
        await refresh();
      } catch (error) {
        detail.append(el("p", error.message, "error"));
        button.disabled = false;
      }
    });
    detail.append(button);
  }
}

function renderHealth(h) {
  const parts = [
    h.lastSuccessUtc ? `Last successful ingestion: ${formatTime(h.lastSuccessUtc)}` : "No successful ingestion yet",
    `rejected lines: ${h.rejectedLines}`,
    `source file truncations: ${h.truncations}`,
  ];
  healthEl.replaceChildren(el("span", parts.join(" · ")));
  if (h.lastError) healthEl.append(el("br"), el("span", h.lastError, "error"));
}

async function refresh() {
  const [healthResponse, sessionsResponse] = await Promise.all([fetch("/api/health"), fetch("/api/sessions")]);
  renderHealth(await healthResponse.json());
  const sessions = await sessionsResponse.json();
  const selected = sessionSelect.value;
  sessionSelect.replaceChildren(
    ...sessions.map((s) => {
      const option = el("option", s.name ?? s.sessionId);
      option.value = s.sessionId;
      return option;
    }),
  );
  if (sessions.length === 0) return;
  const current = sessions.find((s) => s.sessionId === selected) ?? sessions[0];
  sessionSelect.value = current.sessionId;
  renderSession(current);
}

sessionSelect.addEventListener("change", refresh);
refresh().catch((error) => healthEl.replaceChildren(el("span", error.message, "error")));
setInterval(() => refresh().catch(() => {}), 5000);
