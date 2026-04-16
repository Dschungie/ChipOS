function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderBootstrapInstallerHtml(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>ChipOS Server Bootstrap</title>
    <link rel="stylesheet" href="/app.css" />
  </head>
  <body>
    <div class="installer-shell">
      <aside class="control-rail">
        <div class="brand-block">
          <p class="eyebrow">Server Bootstrap Control</p>
          <h1>ChipOS Server Bootstrap</h1>
          <p class="lede">
            Deterministic bootstrap for the supported server-first ChipOS install path, with the last 25% reserved for ChipOS background expansion after handoff.
          </p>
          <div class="chip-row">
            <span class="chip accent">127.0.0.1 only</span>
            <span class="chip">Server path only</span>
            <span class="chip">Founders first</span>
            <span class="chip">Resume safe</span>
          </div>
        </div>

        <section class="panel">
          <div class="panel-heading">
            <div>
              <p class="eyebrow">Bootstrap Input</p>
              <h2>Server bootstrap controls</h2>
            </div>
            <button id="load-example-button" type="button" class="ghost">Load example</button>
          </div>

          <form id="installer-form" class="form-grid">
            <label>
              <span>Server host</span>
              <input id="server-host" name="serverHost" type="text" autocomplete="off" placeholder="203.0.113.10" />
            </label>
            <label>
              <span>Root password</span>
              <input id="root-password" name="rootPassword" type="password" autocomplete="off" />
            </label>
            <label>
              <span>Owner email</span>
              <input id="owner-email" name="ownerEmail" type="email" autocomplete="off" />
            </label>
            <label>
              <span>Owner password</span>
              <input id="owner-password" name="ownerPassword" type="password" autocomplete="off" />
            </label>
            <label>
              <span>Language</span>
              <select id="preferred-language" name="preferredLanguage">
                <option value="en">English</option>
                <option value="de">Deutsch</option>
                <option value="vi">Tieng Viet</option>
              </select>
            </label>
            <label>
              <span>Flavor</span>
              <select id="installer-flavor" name="installerFlavor">
                <option value="codex">Codex</option>
                <option value="claude">Claude</option>
              </select>
            </label>
            <label>
              <span>Engine auth</span>
              <select id="engine-auth-mode" name="engineAuthMode">
                <option value="account_login">Account login</option>
                <option value="api_key">API key</option>
              </select>
            </label>
            <label>
              <span>Engine account label</span>
              <input id="engine-account-label" name="engineAccountLabel" type="text" autocomplete="off" />
            </label>
            <label class="full-width" id="engine-api-key-field" hidden>
              <span>Engine API key</span>
              <input id="engine-api-key" name="engineApiKey" type="password" autocomplete="off" />
            </label>
          </form>
        </section>

        <section class="panel">
          <div class="panel-heading">
            <div>
              <p class="eyebrow">Execution</p>
              <h2>Run controls</h2>
            </div>
          </div>
          <div class="form-grid compact">
            <label>
              <span>Transport</span>
              <select id="transport">
                <option value="dry-run">Dry run</option>
                <option value="ssh">SSH</option>
              </select>
            </label>
            <label>
              <span>Max steps</span>
              <input id="max-steps" type="number" min="1" step="1" placeholder="All" />
            </label>
            <label class="full-width">
              <span>State file</span>
              <input id="state-file" type="text" autocomplete="off" placeholder="chipos-bootstrap-installer.json" />
            </label>
          </div>
          <div class="action-row">
            <button id="preview-plan-button" type="button" class="primary">Preview plan</button>
            <button id="run-bootstrap-button" type="button" class="secondary">Run bootstrap</button>
            <button id="resume-bootstrap-button" type="button" class="ghost">Resume</button>
            <button id="reload-checkpoint-button" type="button" class="ghost">Reload checkpoint</button>
          </div>
          <p id="status-banner" class="status-banner">Waiting for server bootstrap input.</p>
        </section>
      </aside>

      <main class="report-stage">
        <section class="hero-band">
          <div>
            <p class="eyebrow">Bootstrap report</p>
            <h2 id="report-headline">No bootstrap report yet.</h2>
            <p id="report-message" class="lede secondary">
              Preview the deterministic server plan or run bootstrap to generate founder-readable state.
            </p>
          </div>
          <div class="hero-metrics">
            <div class="metric">
              <span class="metric-label">Progress</span>
              <strong id="metric-progress">0%</strong>
            </div>
            <div class="metric">
              <span class="metric-label">Completed</span>
              <strong id="metric-completed">0/0</strong>
            </div>
            <div class="metric">
              <span class="metric-label">Mode</span>
              <strong id="metric-mode">Planned</strong>
            </div>
          </div>
        </section>

        <section class="report-grid">
          <section class="panel report-summary">
            <div class="panel-heading">
              <div>
                <p class="eyebrow">Founder guidance</p>
                <h3>Next move</h3>
              </div>
              <span id="transport-badge" class="chip">plan</span>
            </div>
            <div class="guidance-stack">
              <div class="guidance-block emphasis">
                <span class="guidance-label">Founder action</span>
                <p id="report-action">Run deterministic bootstrap to create the founder handoff.</p>
              </div>
              <div class="guidance-block">
                <span class="guidance-label">Guidance summary</span>
                <p id="report-guidance">The installer report will describe the current step, blocker, or safe resume path.</p>
              </div>
              <div class="guidance-block subtle">
                <span class="guidance-label">Expansion reserve</span>
                <p id="report-expansion">25% remains reserved for post-login background expansion.</p>
              </div>
            </div>
          </section>

          <section class="panel report-details">
            <div class="panel-heading">
              <div>
                <p class="eyebrow">Checkpoint</p>
                <h3>State details</h3>
              </div>
            </div>
            <dl class="detail-grid">
              <div>
                <dt>Current step</dt>
                <dd id="detail-current-step">Not started</dd>
              </div>
              <div>
                <dt>Blocked at</dt>
                <dd id="detail-blocked-step">None</dd>
              </div>
              <div>
                <dt>Last completed</dt>
                <dd id="detail-last-completed">None</dd>
              </div>
              <div>
                <dt>Checkpoint file</dt>
                <dd id="detail-state-file">No checkpoint yet</dd>
              </div>
            </dl>
            <div id="recovery-card" class="recovery-card is-progressing">
              <div class="recovery-card-header">
                <div>
                  <span class="guidance-label">Recovery path</span>
                  <h4 id="recovery-title">Bootstrap can continue safely.</h4>
                </div>
                <div class="chip-row">
                  <span id="recovery-tone-pill" class="chip accent">Progressing</span>
                  <span id="recovery-resume-pill" class="chip muted">Resume safe</span>
                </div>
              </div>
              <p id="recovery-summary" class="focused-step-detail">
                The installer will explain what broke, what to fix, and whether resuming is safe.
              </p>
              <p id="recovery-signin-hint" class="focused-step-detail" hidden>
                Sign in with the founder owner account after bootstrap reaches handoff.
              </p>
              <p id="recovery-live-summary" class="focused-step-detail" hidden>
                ChipOS is live. Background expansion now continues inside the app.
              </p>
              <div id="recovery-handoff-url" class="activity-log-command" hidden></div>
              <div id="recovery-founder-access" class="mini-list empty" hidden>
                Founder access details will appear here after the live handoff is prepared.
              </div>
              <p id="recovery-founder-access-summary" class="focused-step-detail" hidden>
                The installer will publish the founder access kit here once live sign-in is ready.
              </p>
              <div id="recovery-blocker" class="issue-item is-error" hidden></div>
              <div id="recovery-checklist" class="mini-list empty">Recovery guidance will appear here.</div>
              <div class="action-row recovery-actions">
                <button id="recovery-check-handoff-button" type="button" class="ghost" disabled hidden>Check live app</button>
                <button id="recovery-open-app-button" type="button" class="primary" disabled hidden>Open ChipOS app</button>
              </div>
            </div>
            <div class="focused-step-card" id="focused-step-card">
              <span class="guidance-label">Focused step</span>
              <h4 id="focused-step-title">Select a timeline or activity entry.</h4>
              <p id="focused-step-status" class="focused-step-status">The current bootstrap step will stay selected by default.</p>
              <p id="focused-step-detail" class="focused-step-detail">Click any installer activity item or timeline step to inspect it here.</p>
              <div id="focused-step-command" class="activity-log-command" hidden></div>
            </div>
            <div id="validation-issues" class="issue-stack empty">No validation issues.</div>
          </section>
        </section>

        <section class="panel timeline-panel">
          <div class="panel-heading">
            <div>
              <p class="eyebrow">Bootstrap spine</p>
              <h3>Deterministic steps</h3>
            </div>
            <span id="resume-pill" class="chip muted">Resume pending</span>
          </div>
          <div id="step-timeline" class="timeline"></div>
        </section>

        <section class="report-grid lower">
          <section class="panel">
            <div class="panel-heading">
              <div>
                <p class="eyebrow">Live motion</p>
                <h3>Installer activity log</h3>
              </div>
              <label class="activity-filter">
                <span>Status</span>
                <select id="activity-filter">
                  <option value="all">All</option>
                  <option value="running">Running</option>
                  <option value="failed">Blocked</option>
                  <option value="completed">Completed</option>
                </select>
              </label>
            </div>
            <div id="activity-log" class="activity-log empty">No executed steps yet.</div>
          </section>
          <section class="panel">
            <div class="panel-heading">
              <div>
                <p class="eyebrow">Remaining path</p>
                <h3>Remaining bootstrap steps</h3>
              </div>
            </div>
            <div id="remaining-steps" class="mini-list empty">The remaining bootstrap path will appear here.</div>
          </section>
        </section>
      </main>
    </div>

    <script src="/app.js"></script>
  </body>
</html>`;
}

export function renderBootstrapInstallerStyles(): string {
  return `
:root {
  --bg: #fff7fb;
  --bg-soft: #ffeaf4;
  --surface: rgba(255, 255, 255, 0.86);
  --surface-strong: rgba(255, 255, 255, 0.94);
  --surface-tint: rgba(255, 231, 242, 0.9);
  --border: rgba(190, 79, 132, 0.16);
  --border-strong: rgba(190, 79, 132, 0.28);
  --text: #3f1630;
  --muted: #875067;
  --accent: #ef5b98;
  --accent-strong: #cf2f77;
  --accent-soft: rgba(239, 91, 152, 0.16);
  --warning: #ff8f4d;
  --danger: #d93c67;
  --success: #2f9d73;
  --shadow: 0 24px 70px rgba(163, 63, 109, 0.14);
  --radius-xl: 28px;
  --radius-lg: 22px;
  --radius-md: 16px;
  --font-ui: "Space Grotesk", "Avenir Next", "Segoe UI", sans-serif;
  --font-display: "Fraunces", "Georgia", serif;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  min-height: 100vh;
  font-family: var(--font-ui);
  color: var(--text);
  background:
    radial-gradient(circle at top left, rgba(255, 170, 211, 0.34), transparent 28%),
    radial-gradient(circle at 85% 15%, rgba(255, 197, 111, 0.18), transparent 22%),
    linear-gradient(180deg, #fff8fc 0%, #ffeef5 48%, #fff9fc 100%);
}

button,
input,
select {
  font: inherit;
}

.installer-shell {
  display: grid;
  grid-template-columns: minmax(320px, 430px) minmax(0, 1fr);
  gap: 28px;
  min-height: 100vh;
  padding: 28px;
}

.control-rail,
.report-stage {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.brand-block,
.panel,
.hero-band {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--border);
  background: var(--surface);
  backdrop-filter: blur(18px);
  box-shadow: var(--shadow);
}

.brand-block {
  padding: 28px;
  border-radius: var(--radius-xl);
  background:
    linear-gradient(145deg, rgba(255,255,255,0.95), rgba(255, 237, 246, 0.92)),
    linear-gradient(135deg, rgba(255, 166, 208, 0.26), rgba(255, 214, 150, 0.1));
}

.hero-band {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 24px;
  padding: 30px;
  border-radius: var(--radius-xl);
  background:
    linear-gradient(135deg, rgba(255,255,255,0.96), rgba(255, 226, 240, 0.9)),
    linear-gradient(120deg, rgba(239,91,152,0.13), transparent 55%);
}

.panel {
  border-radius: var(--radius-lg);
  padding: 22px;
}

.panel-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 18px;
}

.eyebrow {
  margin: 0 0 8px;
  font-size: 0.76rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--accent-strong);
  font-weight: 700;
}

h1,
h2,
h3 {
  margin: 0;
  line-height: 1.02;
}

h1,
#report-headline {
  font-family: var(--font-display);
  font-weight: 700;
  letter-spacing: -0.03em;
}

h1 {
  font-size: clamp(2.5rem, 5vw, 4.3rem);
  margin-bottom: 14px;
}

h2 {
  font-size: clamp(1.4rem, 3vw, 2rem);
}

h3 {
  font-size: 1.12rem;
}

.lede {
  margin: 0;
  max-width: 44rem;
  line-height: 1.6;
  color: var(--text);
}

.lede.secondary {
  color: var(--muted);
}

.chip-row,
.action-row,
.hero-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.activity-filter {
  display: grid;
  gap: 8px;
  min-width: 140px;
}

.activity-filter span {
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  color: var(--muted);
  font-weight: 700;
}

.activity-filter select {
  min-height: 40px;
  padding-top: 8px;
  padding-bottom: 8px;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border-radius: 999px;
  padding: 8px 13px;
  background: rgba(255, 255, 255, 0.8);
  border: 1px solid var(--border);
  color: var(--muted);
  font-size: 0.84rem;
  font-weight: 600;
}

.chip.accent {
  color: var(--accent-strong);
  background: rgba(255, 228, 240, 0.94);
  border-color: rgba(207, 47, 119, 0.18);
}

.chip.muted {
  background: rgba(255,255,255,0.66);
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.form-grid.compact {
  gap: 12px;
}

.form-grid label {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.form-grid .full-width {
  grid-column: 1 / -1;
}

.form-grid span {
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--muted);
}

input,
select {
  width: 100%;
  min-height: 48px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--surface-strong);
  color: var(--text);
  padding: 12px 14px;
  outline: none;
  transition: border-color 140ms ease, box-shadow 140ms ease, transform 140ms ease;
}

input:focus,
select:focus {
  border-color: rgba(239, 91, 152, 0.55);
  box-shadow: 0 0 0 4px rgba(239, 91, 152, 0.12);
  transform: translateY(-1px);
}

input.is-invalid,
select.is-invalid {
  border-color: rgba(217, 60, 103, 0.55);
  box-shadow: 0 0 0 4px rgba(217, 60, 103, 0.12);
}

input.is-warning,
select.is-warning {
  border-color: rgba(255, 143, 77, 0.55);
  box-shadow: 0 0 0 4px rgba(255, 143, 77, 0.12);
}

button {
  min-height: 46px;
  border-radius: 999px;
  border: 1px solid transparent;
  padding: 0 18px;
  cursor: pointer;
  transition: transform 140ms ease, box-shadow 140ms ease, background 140ms ease, border-color 140ms ease;
}

button:hover {
  transform: translateY(-1px);
}

button.primary {
  background: linear-gradient(135deg, #f5649e, #ff7a88);
  color: white;
  box-shadow: 0 16px 30px rgba(217, 60, 103, 0.24);
}

button.secondary {
  background: linear-gradient(135deg, #ffd5e8, #ffe2c4);
  color: var(--accent-strong);
  border-color: rgba(239, 91, 152, 0.16);
}

button.ghost {
  background: rgba(255,255,255,0.8);
  color: var(--text);
  border-color: var(--border);
}

button:disabled {
  opacity: 0.6;
  cursor: wait;
  transform: none;
}

.status-banner {
  margin: 0;
  min-height: 48px;
  padding: 14px 16px;
  border-radius: 16px;
  background: linear-gradient(135deg, rgba(255, 232, 242, 0.95), rgba(255,255,255,0.94));
  border: 1px solid var(--border);
  color: var(--muted);
}

.status-banner.is-error {
  border-color: rgba(217, 60, 103, 0.24);
  background: rgba(255, 230, 238, 0.96);
  color: var(--danger);
}

.status-banner.is-success {
  border-color: rgba(47, 157, 115, 0.22);
  background: rgba(233, 255, 246, 0.94);
  color: var(--success);
}

.status-banner.is-warning {
  border-color: rgba(255, 143, 77, 0.26);
  background: rgba(255, 245, 236, 0.96);
  color: var(--warning);
}

.hero-metrics {
  justify-content: flex-end;
  align-items: stretch;
}

.metric {
  min-width: 122px;
  padding: 16px 18px;
  border-radius: 18px;
  background: rgba(255,255,255,0.74);
  border: 1px solid var(--border);
}

.metric-label {
  display: block;
  font-size: 0.76rem;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  color: var(--muted);
  margin-bottom: 10px;
}

.metric strong {
  font-size: 1.4rem;
}

.report-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
  gap: 24px;
}

.report-grid.lower {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.guidance-stack {
  display: grid;
  gap: 12px;
}

.guidance-block {
  padding: 16px;
  border-radius: 18px;
  background: rgba(255,255,255,0.78);
  border: 1px solid rgba(190, 79, 132, 0.12);
}

.guidance-block.emphasis {
  background: linear-gradient(135deg, rgba(255, 225, 238, 0.98), rgba(255, 243, 234, 0.95));
}

.guidance-block.subtle {
  background: rgba(255, 249, 252, 0.76);
}

.guidance-label {
  display: block;
  font-size: 0.76rem;
  text-transform: uppercase;
  letter-spacing: 0.14em;
  color: var(--accent-strong);
  margin-bottom: 8px;
}

.guidance-block p {
  margin: 0;
  line-height: 1.55;
}

.recovery-card {
  margin-top: 18px;
  padding: 16px;
  border-radius: 18px;
  border: 1px solid rgba(190, 79, 132, 0.16);
  background: linear-gradient(135deg, rgba(255, 244, 249, 0.98), rgba(255, 250, 252, 0.98));
  display: grid;
  gap: 12px;
}

.recovery-card-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.recovery-card h4 {
  margin: 0;
  font-size: 1.04rem;
}

.recovery-card.is-attention {
  border-color: rgba(255, 143, 77, 0.26);
  background: linear-gradient(135deg, rgba(255, 244, 235, 0.98), rgba(255, 250, 246, 0.98));
}

.recovery-card.is-restart {
  border-color: rgba(217, 60, 103, 0.24);
  background: linear-gradient(135deg, rgba(255, 235, 242, 0.98), rgba(255, 247, 250, 0.98));
}

.recovery-card.is-ready {
  border-color: rgba(47, 157, 115, 0.24);
  background: linear-gradient(135deg, rgba(236, 255, 246, 0.98), rgba(248, 255, 252, 0.98));
}

.recovery-card.is-live {
  border-color: rgba(24, 146, 109, 0.28);
  background: linear-gradient(135deg, rgba(228, 255, 244, 0.98), rgba(243, 255, 250, 0.98));
  box-shadow: 0 14px 28px rgba(31, 142, 108, 0.12);
}

.focused-step-card {
  margin-top: 18px;
  padding: 16px;
  border-radius: 18px;
  background: linear-gradient(135deg, rgba(255, 233, 243, 0.94), rgba(255, 249, 252, 0.98));
  border: 1px solid rgba(190, 79, 132, 0.16);
}

.focused-step-card h4 {
  margin: 0 0 8px;
  font-size: 1.04rem;
}

.focused-step-status,
.focused-step-detail {
  margin: 0;
  line-height: 1.55;
  color: var(--muted);
}

.focused-step-status {
  margin-bottom: 8px;
  font-weight: 600;
}

.detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin: 0;
}

.detail-grid div {
  padding: 14px 16px;
  border-radius: 16px;
  background: rgba(255,255,255,0.74);
  border: 1px solid rgba(190, 79, 132, 0.12);
}

.detail-grid dt {
  font-size: 0.76rem;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  color: var(--muted);
  margin-bottom: 8px;
}

.detail-grid dd {
  margin: 0;
  line-height: 1.4;
  font-weight: 600;
}

.issue-stack,
.mini-list,
.activity-log {
  display: grid;
  gap: 10px;
}

.issue-stack {
  margin-top: 16px;
}

.issue-stack.empty,
.mini-list.empty,
.activity-log.empty {
  color: var(--muted);
}

.issue-item,
.mini-list-item {
  padding: 14px 16px;
  border-radius: 16px;
  border: 1px solid rgba(190, 79, 132, 0.12);
  background: rgba(255,255,255,0.72);
}

.activity-log {
  max-height: 360px;
  overflow: auto;
  padding-right: 4px;
}

.activity-log-item {
  display: grid;
  gap: 8px;
  padding: 14px 16px;
  border-radius: 18px;
  border: 1px solid rgba(190, 79, 132, 0.12);
  background: rgba(255,255,255,0.78);
}

.activity-log-item.is-running,
.activity-log-item.is-latest,
.activity-log-item.is-selected {
  border-color: rgba(239, 91, 152, 0.26);
  box-shadow: 0 14px 28px rgba(217, 60, 103, 0.12);
}

.activity-log-item.is-completed {
  border-color: rgba(47, 157, 115, 0.18);
  background: rgba(242, 255, 248, 0.94);
}

.activity-log-item.is-failed {
  border-color: rgba(217, 60, 103, 0.22);
  background: rgba(255, 238, 244, 0.96);
}

.activity-log-item.is-running {
  background: rgba(255, 242, 248, 0.98);
}

.activity-log-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.activity-log-title {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.activity-log-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 82px;
  padding: 7px 10px;
  border-radius: 999px;
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  font-weight: 700;
  background: rgba(255, 228, 240, 0.92);
  color: var(--accent-strong);
}

.activity-log-item.is-completed .activity-log-badge {
  background: rgba(224, 255, 241, 0.96);
  color: var(--success);
}

.activity-log-item.is-failed .activity-log-badge {
  background: rgba(255, 226, 235, 0.96);
  color: var(--danger);
}

.activity-log-item strong {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.activity-log-time {
  color: var(--muted);
  font-size: 0.82rem;
  white-space: nowrap;
}

.activity-log-item p {
  margin: 0;
  line-height: 1.5;
  color: var(--muted);
}

.activity-log-item[data-step-id] {
  cursor: pointer;
}

.activity-log-command {
  padding: 10px 12px;
  border-radius: 14px;
  background: rgba(255,255,255,0.72);
  border: 1px dashed rgba(190, 79, 132, 0.16);
  font-family: "IBM Plex Mono", "SFMono-Regular", monospace;
  font-size: 0.78rem;
  color: #6a2346;
  word-break: break-all;
}

.issue-item.is-error {
  border-color: rgba(217, 60, 103, 0.2);
  background: rgba(255, 236, 242, 0.98);
}

.issue-item.is-warning {
  border-color: rgba(255, 143, 77, 0.22);
  background: rgba(255, 245, 236, 0.98);
}

.timeline {
  display: grid;
  gap: 14px;
}

.timeline-step {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 16px;
  align-items: start;
  padding: 16px 18px;
  border-radius: 22px;
  border: 1px solid rgba(190, 79, 132, 0.12);
  background: rgba(255,255,255,0.76);
  transition: transform 160ms ease, border-color 160ms ease, box-shadow 160ms ease;
}

.timeline-step.is-running,
.timeline-step.is-current,
.timeline-step.is-selected {
  border-color: rgba(239, 91, 152, 0.3);
  box-shadow: 0 20px 42px rgba(217, 60, 103, 0.14);
  transform: translateY(-1px);
}

.timeline-step.is-failed {
  border-color: rgba(217, 60, 103, 0.24);
  background: rgba(255, 239, 244, 0.98);
}

.timeline-step.is-completed {
  background: rgba(243, 255, 249, 0.92);
  border-color: rgba(47, 157, 115, 0.18);
}

.timeline-step.is-pending {
  opacity: 0.95;
}

.timeline-marker {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 227, 239, 0.98);
  color: var(--accent-strong);
  font-weight: 700;
  border: 1px solid rgba(239, 91, 152, 0.18);
}

.timeline-step.is-completed .timeline-marker {
  background: rgba(224, 255, 241, 0.95);
  color: var(--success);
  border-color: rgba(47, 157, 115, 0.16);
}

.timeline-step.is-failed .timeline-marker {
  background: rgba(255, 228, 236, 0.95);
  color: var(--danger);
  border-color: rgba(217, 60, 103, 0.18);
}

.timeline-content h4 {
  margin: 0 0 8px;
  font-size: 1.05rem;
}

.timeline-content p {
  margin: 0;
  color: var(--muted);
  line-height: 1.55;
}

.timeline-step[data-step-id] {
  cursor: pointer;
}

.timeline-meta {
  display: grid;
  justify-items: end;
  gap: 8px;
}

.meta-status {
  font-size: 0.76rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
}

.meta-progress {
  font-weight: 700;
}

@media (max-width: 1120px) {
  .installer-shell,
  .report-grid,
  .report-grid.lower,
  .hero-band {
    grid-template-columns: 1fr;
  }

  .hero-metrics {
    justify-content: flex-start;
  }
}

@media (max-width: 720px) {
  .installer-shell {
    padding: 16px;
    gap: 18px;
  }

  .panel,
  .brand-block,
  .hero-band {
    padding: 18px;
  }

  .form-grid,
  .detail-grid {
    grid-template-columns: 1fr;
  }

  .action-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .timeline-step {
    grid-template-columns: auto 1fr;
  }

  .timeline-meta {
    grid-column: 2;
    justify-items: start;
  }
}
`;
}

export function renderBootstrapInstallerScript(): string {
  return `
const CHECKPOINT_REFRESH_MS = 1200;
const HANDOFF_CONFIRMATION_REFRESH_MS = 1500;

const state = {
  issues: [],
  formIssues: [],
  snapshot: null,
  report: null,
  checkpoint: null,
  stateFilePath: '',
  handoffCheck: null,
  handoffSession: null,
  handoffCheckLoading: false,
  handoffSessionLoading: false,
  handoffCheckKey: '',
  handoffConfirmation: null,
  handoffConfirmationLoading: false,
  handoffConfirmationToken: '',
  handoffConfirmationRefreshTimer: 0,
  busy: false,
  checkpointRefreshTimer: 0,
  checkpointRefreshLoading: false,
  liveCheckpointRefreshActive: false,
  lastActivityLogLength: 0,
  selectedStepId: '',
  activityFilter: 'all',
};

function $(id) {
  return document.getElementById(id);
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function installerPayload() {
  const authMode = $('engine-auth-mode').value;
  const payload = {
    installer: {
      serverHost: $('server-host').value.trim(),
      rootPassword: $('root-password').value,
      ownerEmail: $('owner-email').value.trim(),
      ownerPassword: $('owner-password').value,
      preferredLanguage: $('preferred-language').value,
      installerFlavor: $('installer-flavor').value,
      engineAuthMode: authMode,
    },
    transport: $('transport').value,
  };
  const accountLabel = $('engine-account-label').value.trim();
  const apiKey = $('engine-api-key').value.trim();
  const stateFile = $('state-file').value.trim();
  const maxSteps = $('max-steps').value.trim();
  if (accountLabel) payload.installer.engineAccountLabel = accountLabel;
  if (apiKey) payload.installer.engineApiKey = apiKey;
  if (stateFile) payload.stateFile = stateFile;
  if (maxSteps) payload.maxSteps = Number(maxSteps);
  return payload;
}

function installerFieldId(field) {
  switch (field) {
    case 'serverHost': return 'server-host';
    case 'rootPassword': return 'root-password';
    case 'ownerEmail': return 'owner-email';
    case 'ownerPassword': return 'owner-password';
    case 'engineAccountLabel': return 'engine-account-label';
    case 'engineApiKey': return 'engine-api-key';
    default: return '';
  }
}

function applyFormIssues(issues) {
  state.formIssues = Array.isArray(issues) ? issues : [];
  const errorFields = new Set(state.formIssues.filter(function (issue) {
    return issue.severity === 'error';
  }).map(function (issue) { return issue.field; }));
  const warningFields = new Set(state.formIssues.filter(function (issue) {
    return issue.severity === 'warning';
  }).map(function (issue) { return issue.field; }));
  ['serverHost', 'rootPassword', 'ownerEmail', 'ownerPassword', 'engineAccountLabel', 'engineApiKey']
    .forEach(function (field) {
      const fieldId = installerFieldId(field);
      if (!fieldId) return;
      const element = $(fieldId);
      if (!element) return;
      element.classList.toggle('is-invalid', errorFields.has(field));
      element.classList.toggle('is-warning', !errorFields.has(field) && warningFields.has(field));
    });
  renderIssues();
}

function validateInstallerForm(options) {
  const issues = [];
  const serverHost = $('server-host').value.trim();
  const rootPassword = $('root-password').value.trim();
  const ownerEmail = $('owner-email').value.trim();
  const ownerPassword = $('owner-password').value.trim();
  const authMode = $('engine-auth-mode').value;
  const engineAccountLabel = $('engine-account-label').value.trim();
  const engineApiKey = $('engine-api-key').value.trim();

  if (!serverHost) {
    issues.push({
      code: 'server_host_required',
      field: 'serverHost',
      severity: 'error',
      message: 'Server IP or domain is required for bootstrap.',
    });
  } else {
    const unsafeHost = /[\\s\\x60"'$&;|<>\\\\]/.test(serverHost);
    const allowedHost = /^[a-zA-Z0-9._:\\-\\[\\]]+$/.test(serverHost);
    const hasBracket = serverHost.includes('[') || serverHost.includes(']');
    const isBracketed =
      serverHost.startsWith('[') &&
      serverHost.endsWith(']') &&
      serverHost.indexOf('[') === 0 &&
      serverHost.lastIndexOf(']') === serverHost.length - 1;
    const hasColon = serverHost.includes(':');
    const invalidBracketUsage = hasBracket && !isBracketed;
    const invalidColonUsage = hasColon && !isBracketed;
    if (unsafeHost || !allowedHost || invalidBracketUsage || invalidColonUsage) {
      issues.push({
        code: 'server_host_invalid',
        field: 'serverHost',
        severity: 'error',
        message:
          'Server host must be a valid hostname or IP address without spaces or shell characters. IPv6 addresses must be bracketed (for example [2001:db8::1]); port overrides are not supported.',
      });
    }
  }

  if (!rootPassword) {
    issues.push({
      code: 'root_password_required',
      field: 'rootPassword',
      severity: 'error',
      message: 'Root password is required for deterministic bootstrap.',
    });
  } else if (rootPassword.length < 8) {
    issues.push({
      code: 'root_password_too_short',
      field: 'rootPassword',
      severity: 'error',
      message: 'Root password must be at least 8 characters long.',
    });
  }

  if (!ownerEmail) {
    issues.push({
      code: 'owner_email_required',
      field: 'ownerEmail',
      severity: 'error',
      message: 'Owner email is required for the first login path.',
    });
  } else if (!ownerEmail.includes('@')) {
    issues.push({
      code: 'owner_email_invalid',
      field: 'ownerEmail',
      severity: 'error',
      message: 'Owner email must look like a valid email address.',
    });
  }

  if (!ownerPassword) {
    issues.push({
      code: 'owner_password_required',
      field: 'ownerPassword',
      severity: 'error',
      message: 'Owner password is required for bootstrap.',
    });
  } else if (ownerPassword.length < 12) {
    issues.push({
      code: 'owner_password_too_short',
      field: 'ownerPassword',
      severity: 'error',
      message: 'Owner password must be at least 12 characters long.',
    });
  }

  if (authMode === 'api_key' && !engineApiKey) {
    issues.push({
      code: 'engine_api_key_required',
      field: 'engineApiKey',
      severity: 'error',
      message: 'API key engine mode requires an engine API key.',
    });
  }

  if (authMode === 'account_login' && !engineAccountLabel) {
    issues.push({
      code: 'engine_account_label_missing',
      field: 'engineAccountLabel',
      severity: 'warning',
      message: 'Subscription login works better when the installer records an account label.',
    });
  }

  applyFormIssues(issues);

  const hasError = issues.some(function (issue) { return issue.severity === 'error'; });
  const hasWarning = issues.some(function (issue) { return issue.severity === 'warning'; });
  if (options && options.silent) return !hasError;
  if (hasError) {
    setStatus('Installer input needs attention before continuing.', 'error');
    return false;
  }
  if (hasWarning) {
    setStatus('Installer input has warnings. You can continue if the values are intentional.', 'warning');
  }
  return true;
}

async function fetchCheckpointPayload() {
  const stateFile = $('state-file').value.trim();
  const suffix = stateFile ? '?stateFile=' + encodeURIComponent(stateFile) : '';
  return requestJson('/installer/checkpoint' + suffix);
}

function hydrateInstallerForm(installer) {
  if (!installer) return;
  $('server-host').value = installer.serverHost || '';
  $('root-password').value = installer.rootPassword || '';
  $('owner-email').value = installer.ownerEmail || '';
  $('owner-password').value = installer.ownerPassword || '';
  $('preferred-language').value = installer.preferredLanguage || 'en';
  $('installer-flavor').value = installer.installerFlavor || 'codex';
  $('engine-auth-mode').value = installer.engineAuthMode || 'account_login';
  $('engine-account-label').value = installer.engineAccountLabel || '';
  $('engine-api-key').value = installer.engineApiKey || '';
  updateEngineAuthFields();
}

async function requestJson(path, options) {
  const response = await fetch(path, Object.assign({
    headers: { 'content-type': 'application/json' },
  }, options || {}));
  const data = await response.json().catch(function () { return {}; });
  if (!response.ok) {
    const error = new Error(data && data.error ? data.error : 'Installer request failed.');
    error.status = response.status;
    error.payload = data;
    throw error;
  }
  return data;
}

function setBusy(nextBusy) {
  state.busy = nextBusy;
  document.body.classList.toggle('is-busy', nextBusy);
  ['preview-plan-button', 'run-bootstrap-button', 'resume-bootstrap-button', 'reload-checkpoint-button', 'load-example-button']
    .forEach(function (id) {
      $(id).disabled = nextBusy;
    });
}

function clearCheckpointRefresh() {
  if (state.checkpointRefreshTimer) {
    clearTimeout(state.checkpointRefreshTimer);
    state.checkpointRefreshTimer = 0;
  }
}

function setStatus(message, tone) {
  const banner = $('status-banner');
  banner.textContent = message;
  banner.className = 'status-banner' + (tone ? ' is-' + tone : '');
}

function clearHandoffCheck() {
  state.handoffCheck = null;
  state.handoffCheckLoading = false;
  state.handoffSessionLoading = false;
  state.handoffCheckKey = '';
}

function clearHandoffSession() {
  state.handoffSession = null;
}

function clearHandoffConfirmationRefresh() {
  if (state.handoffConfirmationRefreshTimer) {
    clearTimeout(state.handoffConfirmationRefreshTimer);
    state.handoffConfirmationRefreshTimer = 0;
  }
}

function clearHandoffConfirmation() {
  clearHandoffConfirmationRefresh();
  state.handoffConfirmation = null;
  state.handoffConfirmationLoading = false;
  state.handoffConfirmationToken = '';
}

function handoffProbeKey() {
  const report = state.report;
  const ownerEmail = handoffOwnerEmail();
  return report && report.browserHandoffUrl
    ? report.browserHandoffUrl + '|' + ownerEmail
    : '';
}

function applyEnvelope(payload) {
  state.issues = payload.issues || [];
  state.report = payload.report || null;
  state.stateFilePath = payload.stateFilePath || '';
  if (payload.mode === 'checkpoint') {
    state.checkpoint = payload.checkpoint || null;
    state.snapshot = payload.checkpoint ? payload.checkpoint.snapshot : null;
  } else {
    state.checkpoint = null;
    state.snapshot = payload.snapshot || null;
  }
  if (!(state.report && state.report.resumeMode === 'handoff_ready' && state.report.browserHandoffUrl)) {
    clearHandoffCheck();
    clearHandoffSession();
    clearHandoffConfirmation();
  }
  syncSelectedStep();
  render();
  if (state.report && state.report.resumeMode === 'handoff_ready' && state.report.browserHandoffUrl) {
    void refreshHandoffCheck({ silent: true });
  }
}

function checkpointReloadPath() {
  const stateFile = state.stateFilePath || $('state-file').value.trim();
  const suffix = stateFile ? '?stateFile=' + encodeURIComponent(stateFile) : '';
  return '/installer/checkpoint' + suffix;
}

function startCheckpointRefresh() {
  state.liveCheckpointRefreshActive = true;
  clearCheckpointRefresh();
  state.checkpointRefreshTimer = setTimeout(refreshCheckpointDuringRun, CHECKPOINT_REFRESH_MS);
}

function stopCheckpointRefresh() {
  state.liveCheckpointRefreshActive = false;
  state.checkpointRefreshLoading = false;
  clearCheckpointRefresh();
}

function issueClass(issue) {
  return 'issue-item ' + (issue.severity === 'error' ? 'is-error' : 'is-warning');
}

function timelineStepClass(step, report) {
  const parts = ['timeline-step', 'is-' + step.status];
  if (report && report.currentStep && report.currentStep.stepId === step.stepId) parts.push('is-current');
  if (state.selectedStepId && state.selectedStepId === step.stepId) parts.push('is-selected');
  return parts.join(' ');
}

function timelineStatusLabel(step) {
  switch (step.status) {
    case 'completed': return 'Completed';
    case 'failed': return 'Blocked';
    case 'running': return 'Running';
    case 'skipped': return 'Skipped';
    default: return 'Pending';
  }
}

function renderIssues() {
  const host = $('validation-issues');
  const allIssues = state.formIssues.concat(state.issues);
  if (!allIssues.length) {
    host.className = 'issue-stack empty';
    host.textContent = 'No validation issues.';
    return;
  }
  host.className = 'issue-stack';
  host.innerHTML = allIssues.map(function (issue) {
    return '<div class="' + issueClass(issue) + '">' +
      '<strong>' + escapeHtml(issue.field) + '</strong>' +
      '<p>' + escapeHtml(issue.message) + '</p>' +
      '</div>';
  }).join('');
}

function renderTimeline() {
  const host = $('step-timeline');
  const snapshot = state.snapshot;
  const report = state.report;
  if (!snapshot || !snapshot.steps || !snapshot.steps.length) {
    host.innerHTML = '<div class="mini-list empty">The deterministic step timeline will appear here.</div>';
    return;
  }
  host.innerHTML = snapshot.steps.map(function (step, index) {
    return '<article class="' + escapeHtml(timelineStepClass(step, report)) + '" data-step-id="' + escapeHtml(step.stepId) + '" tabindex="0" role="button" aria-label="Focus bootstrap step ' + escapeHtml(step.title) + '">' +
      '<div class="timeline-marker">' + escapeHtml(String(index + 1)) + '</div>' +
      '<div class="timeline-content">' +
        '<h4>' + escapeHtml(step.title) + '</h4>' +
        '<p>' + escapeHtml(step.detail) + '</p>' +
        (step.errorSummary ? '<p class="error-copy">' + escapeHtml(step.errorSummary) + '</p>' : '') +
      '</div>' +
      '<div class="timeline-meta">' +
        '<span class="meta-status">' + escapeHtml(timelineStatusLabel(step)) + '</span>' +
        '<span class="meta-progress">' + escapeHtml(step.progressStart + '%-' + step.progressEnd + '%') + '</span>' +
      '</div>' +
    '</article>';
  }).join('');
  host.querySelectorAll('[data-step-id]').forEach(function (element) {
    element.addEventListener('click', function () {
      selectInstallerStep(element.getAttribute('data-step-id'), { revealTimeline: false });
    });
    element.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      selectInstallerStep(element.getAttribute('data-step-id'), { revealTimeline: false });
    });
  });
}

function renderMiniList(hostId, items, emptyMessage) {
  const host = $(hostId);
  if (!items || !items.length) {
    host.className = 'mini-list empty';
    host.textContent = emptyMessage;
    return;
  }
  host.className = 'mini-list';
  host.innerHTML = items.map(function (item) {
    return '<div class="mini-list-item">' +
      '<strong>' + escapeHtml(item.title) + '</strong>' +
      '<p>' + escapeHtml(item.detail || item.summary || '') + '</p>' +
      '</div>';
  }).join('');
}

function recoveryToneLabel(report) {
  if (state.handoffConfirmation && state.handoffConfirmation.status === 'confirmed') {
    return 'Live';
  }
  switch (report && report.recoveryTone) {
    case 'attention':
      return 'Needs a fix';
    case 'restart':
      return 'Restart safer';
    case 'ready':
      return 'Handoff ready';
    default:
      return 'Progressing';
  }
}

function recoveryResumeLabel(report) {
  if (state.handoffConfirmation && state.handoffConfirmation.status === 'confirmed') {
    return 'Live confirmed';
  }
  if (!report) return 'Resume pending';
  if (report.resumeMode === 'handoff_ready') return 'Resume not needed';
  if (report.resumeRecommended) return 'Resume safe';
  return 'Resume blocked';
}

function handoffSessionConfirmed() {
  return Boolean(state.handoffConfirmation && state.handoffConfirmation.status === 'confirmed');
}

function founderAccessKit() {
  return state.handoffSession && state.handoffSession.founderAccessKit
    ? state.handoffSession.founderAccessKit
    : null;
}

function dateTimeLabel(iso) {
  if (!iso) return 'Not available';
  try {
    return new Date(iso).toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch (error) {
    return String(iso);
  }
}

function installerLiveHeadline(report) {
  if (handoffSessionConfirmed()) {
    return 'ChipOS is live for the founder.';
  }
  return report ? report.founderHeadline : 'No bootstrap report yet.';
}

function installerLiveMessage(report) {
  if (handoffSessionConfirmed()) {
    const progress = state.handoffConfirmation && state.handoffConfirmation.setupProgress;
    if (progress) {
      const eta =
        Number.isFinite(Number(progress.estimatedMinutesRemaining))
          ? ' About ' + String(Math.max(0, Math.round(Number(progress.estimatedMinutesRemaining)))) + ' min remaining.'
          : '';
      const founderChat =
        typeof progress.founderCanChat === 'boolean'
          ? progress.founderCanChat
            ? ' Founder can already keep chatting in General.'
            : ' Founder chat is still blocked until this setup lane unlocks.'
          : '';
      return (
        'The first live founder session is confirmed. Background expansion is now ' +
        String(progress.percentComplete) +
        '% complete inside the app.' +
        eta +
        founderChat
      );
    }
    return 'The first live founder session is confirmed. ChipOS now finishes its remaining background expansion inside the app.';
  }
  return report ? report.founderMessage : 'Preview the deterministic server plan or run bootstrap to generate founder-readable state.';
}

function installerLiveAction(report) {
  if (handoffSessionConfirmed()) {
    return 'Continue inside the live ChipOS app while background setup, starter skills, and health work keep progressing there.';
  }
  return report ? report.founderAction : 'Run deterministic bootstrap to create the founder handoff.';
}

function installerLiveGuidance(report) {
  if (handoffSessionConfirmed()) {
    return 'Deterministic bootstrap is complete to the founder handoff. The remaining 25% is now the governed in-app expansion path.';
  }
  return report ? report.guidanceSummary : 'The installer report will describe the current step, blocker, or safe resume path.';
}

function installerLiveExpansion(report) {
  if (handoffSessionConfirmed()) {
    const progress = state.handoffConfirmation && state.handoffConfirmation.setupProgress;
    if (progress) {
      const step = progress.currentStepTitle ? ' Current step: ' + progress.currentStepTitle + '.' : '';
      const eta =
        Number.isFinite(Number(progress.estimatedMinutesRemaining))
          ? ' ETA ~' + String(Math.max(0, Math.round(Number(progress.estimatedMinutesRemaining)))) + ' min remaining.'
          : '';
      const founderChat =
        typeof progress.founderCanChat === 'boolean'
          ? ' Founder chat: ' + (progress.founderCanChat ? 'ready' : 'not yet') + '.'
          : '';
      return (
        'Background expansion: ' +
        String(progress.completedStepCount) +
        '/' +
        String(progress.totalStepCount) +
        ' steps complete (' +
        String(progress.percentComplete) +
        '%).' +
        step +
        eta +
        founderChat
      );
    }
    return 'The reserved 25% is now active inside live ChipOS as background expansion.';
  }
  return report ? report.backgroundExpansionLine : '25% remains reserved for post-login background expansion.';
}

function installerLiveMode(report) {
  if (handoffSessionConfirmed()) return 'Live';
  return report ? String(report.resumeMode || 'planned').replace(/_/g, ' ') : 'Planned';
}

function handoffOwnerEmail() {
  return state.snapshot && state.snapshot.configuration
    ? state.snapshot.configuration.ownerEmail || ''
    : '';
}

function renderRecovery() {
  const report = state.report;
  const host = $('recovery-card');
  const handoffHost = $('recovery-handoff-url');
  const founderAccessHost = $('recovery-founder-access');
  const founderAccessSummary = $('recovery-founder-access-summary');
  const blockerHost = $('recovery-blocker');
  const signInHint = $('recovery-signin-hint');
  const liveSummary = $('recovery-live-summary');
  const openAppButton = $('recovery-open-app-button');
  const checkHandoffButton = $('recovery-check-handoff-button');
  const canOpenApp = Boolean(report && report.browserHandoffUrl && report.resumeMode === 'handoff_ready');
  const ownerEmail = handoffOwnerEmail();
  const accessKit = founderAccessKit();
  host.className = 'recovery-card is-' + escapeHtml(handoffSessionConfirmed() ? 'live' : (report ? report.recoveryTone : 'progressing'));
  $('recovery-title').textContent = handoffSessionConfirmed()
    ? 'Founder session confirmed in live ChipOS.'
    : report ? report.recoveryHeadline : 'Bootstrap can continue safely.';
  $('recovery-summary').textContent = handoffSessionConfirmed()
    ? 'Deterministic bootstrap has done its job. The founder is now inside the live app and ChipOS can keep finishing the remaining background expansion there.'
    : report
      ? report.recoverySummary
      : 'The installer will explain what broke, what to fix, and whether resuming is safe.';
  $('recovery-tone-pill').textContent = recoveryToneLabel(report);
  $('recovery-resume-pill').textContent = recoveryResumeLabel(report);

  if (report && report.browserHandoffUrl && report.resumeMode === 'handoff_ready') {
    handoffHost.hidden = false;
    handoffHost.textContent = report.browserHandoffUrl;
  } else {
    handoffHost.hidden = true;
    handoffHost.textContent = '';
  }

  if (accessKit) {
    founderAccessHost.hidden = false;
    founderAccessSummary.hidden = false;
    founderAccessSummary.textContent = handoffSessionConfirmed()
      ? 'Founder handoff is active. These are the current live ChipOS access details.'
      : 'Founder handoff is prepared. Use this access kit to enter the live ChipOS interface.';
    renderMiniList('recovery-founder-access', [
      { title: 'Preview URL', detail: accessKit.previewUrl },
      { title: 'Founder access URL', detail: accessKit.accessUrl },
      { title: 'Access mode', detail: String(accessKit.accessMode || '').replace(/_/g, ' ') },
      { title: 'Founder account', detail: accessKit.ownerEmail },
      { title: 'Expires', detail: dateTimeLabel(accessKit.expiresAt) },
      { title: 'Next step', detail: accessKit.nextStep },
    ], 'Founder access details will appear here after the live handoff is prepared.');
  } else {
    founderAccessHost.hidden = true;
    founderAccessSummary.hidden = true;
    founderAccessSummary.textContent = '';
    founderAccessHost.className = 'mini-list empty';
    founderAccessHost.textContent = 'Founder access details will appear here after the live handoff is prepared.';
  }

  if (canOpenApp && handoffSessionConfirmed()) {
    signInHint.hidden = false;
    signInHint.textContent = 'First live founder session confirmed. You can keep working in the live ChipOS app.';
    liveSummary.hidden = false;
    if (state.handoffConfirmation && state.handoffConfirmation.setupProgress) {
      const progress = state.handoffConfirmation.setupProgress;
      const eta =
        Number.isFinite(Number(progress.estimatedMinutesRemaining))
          ? ' ETA ~' + String(Math.max(0, Math.round(Number(progress.estimatedMinutesRemaining)))) + ' min remaining.'
          : '';
      const founderChat =
        typeof progress.founderCanChat === 'boolean'
          ? ' Founder chat: ' + (progress.founderCanChat ? 'ready' : 'not yet') + '.'
          : '';
      liveSummary.textContent =
        'Background expansion is ' +
        String(progress.percentComplete) +
        '% complete (' +
        String(progress.completedStepCount) +
        '/' +
        String(progress.totalStepCount) +
        ' steps).' +
        (progress.currentStepTitle ? ' Current step: ' + progress.currentStepTitle + '.' : '') +
        eta +
        founderChat;
    } else {
      liveSummary.textContent = state.handoffConfirmation && state.handoffConfirmation.confirmedAt
        ? 'Confirmed at ' + activityTimeLabel(state.handoffConfirmation.confirmedAt) + '. ChipOS is now finishing background expansion inside the app.'
        : 'ChipOS is now live. Background expansion continues inside the app.';
    }
  } else if (canOpenApp && state.handoffCheckLoading) {
    signInHint.hidden = false;
    signInHint.textContent = 'Checking whether live founder sign-in is ready...';
    liveSummary.hidden = true;
    liveSummary.textContent = '';
  } else if (canOpenApp && state.handoffCheck && state.handoffCheck.ownerLoginReady) {
    signInHint.hidden = false;
    signInHint.textContent = ownerEmail
      ? 'Live app is reachable and ready. The founder still needs to complete first sign-in as ' + ownerEmail + '.'
      : 'Live app is reachable and ready for founder sign-in.';
    liveSummary.hidden = true;
    liveSummary.textContent = '';
  } else if (canOpenApp && state.handoffCheck && state.handoffCheck.appReachable) {
    signInHint.hidden = false;
    signInHint.textContent = 'Live app is reachable, but founder sign-in is not ready yet. Recheck the handoff state in a moment.';
    liveSummary.hidden = true;
    liveSummary.textContent = '';
  } else if (canOpenApp && ownerEmail) {
    signInHint.hidden = false;
    signInHint.textContent = 'Open the live app, then sign in as ' + ownerEmail + '.';
    liveSummary.hidden = true;
    liveSummary.textContent = '';
  } else {
    signInHint.hidden = true;
    signInHint.textContent = '';
    liveSummary.hidden = true;
    liveSummary.textContent = '';
  }

  if (report && report.blockerSummary && report.resumeMode !== 'handoff_ready') {
    blockerHost.hidden = false;
    blockerHost.innerHTML = '<strong>Blocker summary</strong><p>' + escapeHtml(report.blockerSummary) + '</p>';
  } else {
    blockerHost.hidden = true;
    blockerHost.innerHTML = '';
  }

  renderMiniList(
    'recovery-checklist',
    report
      ? report.recoveryChecklist.map(function (item, index) {
          return {
            title: 'Step ' + String(index + 1),
            detail: item,
          };
        })
      : [],
    'Recovery guidance will appear here.'
  );

  openAppButton.hidden = !canOpenApp;
  openAppButton.disabled = !canOpenApp || state.handoffSessionLoading;
  openAppButton.textContent = state.handoffSessionLoading
    ? 'Preparing sign-in...'
    : handoffSessionConfirmed()
      ? 'Return to live ChipOS'
      : 'Open ChipOS app';
  checkHandoffButton.hidden = !canOpenApp || handoffSessionConfirmed();
  checkHandoffButton.disabled = !canOpenApp || state.handoffCheckLoading;
  checkHandoffButton.textContent = state.handoffCheckLoading ? 'Checking live app...' : 'Check live app';
}

function stepTitleForHistory(stepId) {
  const snapshot = state.snapshot;
  if (!snapshot || !snapshot.steps) return stepId || 'Bootstrap step';
  const step = snapshot.steps.find(function (entry) {
    return entry.stepId === stepId;
  });
  return step ? step.title : (stepId || 'Bootstrap step');
}

function activityTimeLabel(iso) {
  if (!iso) return 'Waiting';
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch (error) {
    return String(iso);
  }
}

function activityStatusLabel(record) {
  switch (record.status) {
    case 'completed': return 'Completed';
    case 'failed': return 'Blocked';
    case 'running': return 'Running';
    case 'skipped': return 'Skipped';
    default: return 'Pending';
  }
}

function activityLogItemClass(record, index, total) {
  const parts = ['activity-log-item', 'is-' + record.status];
  if (index === total - 1) parts.push('is-latest');
  if (state.selectedStepId && state.selectedStepId === record.stepId) parts.push('is-selected');
  return parts.join(' ');
}

function filteredActivityHistory() {
  const checkpoint = state.checkpoint;
  const history = checkpoint && Array.isArray(checkpoint.history)
    ? checkpoint.history
    : [];
  if (state.activityFilter === 'all') return history;
  return history.filter(function (record) {
    return record.status === state.activityFilter;
  });
}

function activityLogEmptyMessage() {
  switch (state.activityFilter) {
    case 'running':
      return 'No running bootstrap steps right now.';
    case 'failed':
      return 'No blocked bootstrap steps yet.';
    case 'completed':
      return 'No completed bootstrap steps yet.';
    default:
      return 'No executed steps yet.';
  }
}

function stepById(stepId) {
  const snapshot = state.snapshot;
  if (!snapshot || !snapshot.steps || !stepId) return null;
  return snapshot.steps.find(function (step) {
    return step.stepId === stepId;
  }) || null;
}

function defaultSelectedStepId() {
  if (state.selectedStepId && stepById(state.selectedStepId)) return state.selectedStepId;
  if (state.report && state.report.currentStep) return state.report.currentStep.stepId;
  if (state.report && state.report.blockedStep) return state.report.blockedStep.stepId;
  if (state.report && state.report.lastCompletedStep) return state.report.lastCompletedStep.stepId;
  if (state.snapshot && state.snapshot.steps && state.snapshot.steps[0]) return state.snapshot.steps[0].stepId;
  return '';
}

function syncSelectedStep() {
  state.selectedStepId = defaultSelectedStepId();
}

function selectedStepRecord(stepId) {
  const checkpoint = state.checkpoint;
  if (!checkpoint || !Array.isArray(checkpoint.history) || !stepId) return null;
  for (let index = checkpoint.history.length - 1; index >= 0; index -= 1) {
    if (checkpoint.history[index].stepId === stepId) return checkpoint.history[index];
  }
  return null;
}

function selectInstallerStep(stepId, options) {
  const normalized = String(stepId || '').trim();
  if (!normalized || !stepById(normalized)) return;
  state.selectedStepId = normalized;
  render();
  if (options && options.revealTimeline) {
    requestAnimationFrame(function () {
      const element = document.querySelector('[data-step-id="' + normalized.replace(/"/g, '&quot;') + '"]');
      if (element && element.scrollIntoView) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  }
}

function renderActivityLog() {
  const host = $('activity-log');
  const history = filteredActivityHistory();
  if (!history.length) {
    host.className = 'activity-log empty';
    host.textContent = activityLogEmptyMessage();
    state.lastActivityLogLength = 0;
    return;
  }
  host.className = 'activity-log';
  host.innerHTML = history.map(function (record, index) {
    const commandPreview = Array.isArray(record.commandPreview) && record.commandPreview.length
      ? '<div class="activity-log-command">' + escapeHtml(record.commandPreview[0]) + '</div>'
      : '';
    return '<article class="' + escapeHtml(activityLogItemClass(record, index, history.length)) + '" data-step-id="' + escapeHtml(record.stepId) + '" tabindex="0" role="button" aria-label="Focus bootstrap step ' + escapeHtml(stepTitleForHistory(record.stepId)) + '">' +
      '<div class="activity-log-header">' +
        '<div class="activity-log-title">' +
          '<span class="activity-log-badge">' + escapeHtml(activityStatusLabel(record)) + '</span>' +
          '<strong>' + escapeHtml(stepTitleForHistory(record.stepId)) + '</strong>' +
        '</div>' +
        '<span class="activity-log-time">' + escapeHtml(activityTimeLabel(record.at)) + '</span>' +
      '</div>' +
      '<p>' + escapeHtml(record.summary || '') + '</p>' +
      commandPreview +
    '</article>';
  }).join('');
  host.querySelectorAll('[data-step-id]').forEach(function (element) {
    element.addEventListener('click', function () {
      selectInstallerStep(element.getAttribute('data-step-id'), { revealTimeline: true });
    });
    element.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      selectInstallerStep(element.getAttribute('data-step-id'), { revealTimeline: true });
    });
  });
  if (history.length > state.lastActivityLogLength) {
    requestAnimationFrame(function () {
      host.scrollTop = host.scrollHeight;
    });
  }
  state.lastActivityLogLength = history.length;
}

function renderFocusedStep() {
  const step = stepById(state.selectedStepId);
  const record = selectedStepRecord(state.selectedStepId);
  $('focused-step-title').textContent = step ? step.title : 'Select a timeline or activity entry.';
  $('focused-step-status').textContent = step
    ? timelineStatusLabel(step) + (record && record.at ? ' at ' + activityTimeLabel(record.at) : '')
    : 'The current bootstrap step will stay selected by default.';
  $('focused-step-detail').textContent = step
    ? (record && record.summary ? record.summary : step.detail)
    : 'Click any installer activity item or timeline step to inspect it here.';
  const commandHost = $('focused-step-command');
  const commandPreview = record && Array.isArray(record.commandPreview) && record.commandPreview.length
    ? record.commandPreview[0]
    : '';
  if (commandPreview) {
    commandHost.hidden = false;
    commandHost.textContent = commandPreview;
  } else {
    commandHost.hidden = true;
    commandHost.textContent = '';
  }
}

function renderReport() {
  const report = state.report;
  $('report-headline').textContent = installerLiveHeadline(report);
  $('report-message').textContent = installerLiveMessage(report);
  $('metric-progress').textContent = report ? report.percentComplete + '%' : '0%';
  $('metric-completed').textContent = report ? report.completedStepCount + '/' + report.totalStepCount : '0/0';
  $('metric-mode').textContent = installerLiveMode(report);
  $('report-action').textContent = installerLiveAction(report);
  $('report-guidance').textContent = installerLiveGuidance(report);
  $('report-expansion').textContent = installerLiveExpansion(report);
  $('detail-current-step').textContent = handoffSessionConfirmed()
    ? 'Founder session confirmed in live ChipOS'
    : report && report.currentStep ? report.currentStep.title : 'Not started';
  $('detail-blocked-step').textContent = report && report.blockedStep ? report.blockedStep.title : 'None';
  $('detail-last-completed').textContent = report && report.lastCompletedStep ? report.lastCompletedStep.title : 'None';
  $('detail-state-file').textContent = state.stateFilePath || $('state-file').value.trim() || 'No checkpoint yet';
  $('transport-badge').textContent = report && report.transportName ? report.transportName : 'plan';
  $('resume-pill').textContent = handoffSessionConfirmed()
    ? 'Live confirmed'
    : report
      ? (report.resumeRecommended ? 'Resume available' : 'Handoff ready')
      : 'Resume pending';
  renderIssues();
  renderRecovery();
  renderFocusedStep();
  renderTimeline();
  renderMiniList('remaining-steps', report ? report.remainingSteps : [], 'The remaining bootstrap path will appear here.');
}

function render() {
  renderReport();
  renderActivityLog();
}

function handleActivityFilterChange() {
  state.activityFilter = $('activity-filter').value || 'all';
  renderActivityLog();
}

function updateEngineAuthFields() {
  const usesApiKey = $('engine-auth-mode').value === 'api_key';
  $('engine-api-key-field').hidden = !usesApiKey;
  validateInstallerForm({ silent: true });
}

function handleInstallerFieldInput() {
  validateInstallerForm({ silent: true });
}

async function loadExample() {
  setBusy(true);
  setStatus('Loading example bootstrap input...');
  try {
    const payload = await requestJson('/installer/example');
    hydrateInstallerForm(payload.installer);
    setStatus('Example bootstrap input loaded.', 'success');
  } catch (error) {
    setStatus(error.message || 'Could not load example input.', 'error');
  } finally {
    setBusy(false);
  }
}

async function previewPlan() {
  if (!validateInstallerForm()) {
    return;
  }
  setBusy(true);
  setStatus('Building deterministic bootstrap plan...');
  try {
    const payload = await requestJson('/installer/plan', {
      method: 'POST',
      body: JSON.stringify(installerPayload()),
    });
    applyEnvelope(payload);
    setStatus('Bootstrap plan ready for founder review.', 'success');
  } catch (error) {
    const response = error.payload;
    if (response && response.issues) applyEnvelope({ mode: 'plan', snapshot: state.snapshot, report: state.report, issues: response.issues });
    setStatus(error.message || 'Could not build the bootstrap plan.', 'error');
    render();
  } finally {
    setBusy(false);
  }
}

async function runBootstrap(path) {
  const isResume = path.indexOf('resume') >= 0;
  if (!validateInstallerForm()) {
    return;
  }
  setBusy(true);
  if (isResume && !state.checkpoint) {
    setStatus('Checking for checkpoint before resume...');
    try {
      const payload = await fetchCheckpointPayload();
      applyEnvelope(payload);
      $('state-file').value = payload.stateFilePath || $('state-file').value;
    } catch (error) {
      setStatus(error.message || 'No checkpoint available yet.', 'error');
      setBusy(false);
      return;
    }
  }
  startCheckpointRefresh();
  setStatus(path.indexOf('resume') >= 0 ? 'Resuming deterministic bootstrap...' : 'Running deterministic bootstrap...');
  try {
    const payload = await requestJson(path, {
      method: 'POST',
      body: JSON.stringify(installerPayload()),
    });
    applyEnvelope(payload);
    $('state-file').value = payload.stateFilePath || $('state-file').value;
    setStatus(payload.report && payload.report.resumeMode === 'handoff_ready'
      ? 'Bootstrap reached founder handoff.'
      : 'Bootstrap report updated.', payload.report && payload.report.blockedStep ? 'error' : 'success');
  } catch (error) {
    const response = error.payload;
    if (response && response.issues) {
      state.issues = response.issues;
      renderIssues();
    }
    setStatus(error.message || 'Bootstrap execution failed.', 'error');
  } finally {
    stopCheckpointRefresh();
    setBusy(false);
  }
}

async function refreshCheckpointDuringRun() {
  if (!state.liveCheckpointRefreshActive || state.checkpointRefreshLoading) return;
  state.checkpointRefreshLoading = true;
  try {
    const payload = await requestJson(checkpointReloadPath());
    applyEnvelope(payload);
    $('state-file').value = payload.stateFilePath || $('state-file').value;
    if (payload.report && payload.report.resumeMode === 'handoff_ready') {
      setStatus('Bootstrap reached founder handoff.', 'success');
    } else if (payload.report && payload.report.blockedStep) {
      setStatus('Bootstrap needs your attention at "' + payload.report.blockedStep.title + '".', 'error');
    } else if (payload.report && payload.report.currentStep) {
      setStatus('Running deterministic bootstrap: ' + payload.report.currentStep.title + '.');
    }
  } catch (error) {
    // Keep polling quietly until the run request either creates or updates the checkpoint.
  } finally {
    state.checkpointRefreshLoading = false;
    if (state.liveCheckpointRefreshActive) {
      state.checkpointRefreshTimer = setTimeout(refreshCheckpointDuringRun, CHECKPOINT_REFRESH_MS);
    }
  }
}

async function reloadCheckpoint() {
  setBusy(true);
  setStatus('Reloading checkpoint report...');
  try {
    const payload = await fetchCheckpointPayload();
    applyEnvelope(payload);
    $('state-file').value = payload.stateFilePath || $('state-file').value;
    setStatus('Checkpoint report reloaded.', 'success');
  } catch (error) {
    setStatus(error.message || 'No checkpoint available yet.', 'error');
  } finally {
    setBusy(false);
  }
}

function handoffProbePayload() {
  const report = state.report;
  return {
    installer: installerPayload().installer,
    browserHandoffUrl: report && report.browserHandoffUrl ? report.browserHandoffUrl : '',
  };
}

function handoffOpenUrl(report, handoffSession) {
  if (handoffSession && handoffSession.sessionHandoffUrl) return handoffSession.sessionHandoffUrl;
  if (!report || !report.browserHandoffUrl) return '';
  const url = new URL(report.browserHandoffUrl);
  if (report.companyId) url.searchParams.set('companyId', report.companyId);
  if (report.workspaceId) url.searchParams.set('workspaceId', report.workspaceId);
  if (report.ownerEmail) url.searchParams.set('ownerEmail', report.ownerEmail);
  url.searchParams.set('installerHandoff', '1');
  return url.toString();
}

async function refreshHandoffCheck(options) {
  const report = state.report;
  if (!report || report.resumeMode !== 'handoff_ready' || !report.browserHandoffUrl) {
    clearHandoffCheck();
    renderRecovery();
    return null;
  }
  const probeKey = handoffProbeKey();
  if (!options?.force && state.handoffCheck && state.handoffCheckKey === probeKey) {
    return state.handoffCheck;
  }
  state.handoffCheckLoading = true;
  state.handoffCheckKey = probeKey;
  renderRecovery();
  try {
    const payload = await requestJson('/installer/handoff/check', {
      method: 'POST',
      body: JSON.stringify(handoffProbePayload()),
    });
    state.handoffCheck = payload;
    if (!options?.silent) {
      setStatus(
        payload.summary,
        payload.ownerLoginReady ? 'success' : payload.appReachable ? 'error' : 'error'
      );
    }
    return payload;
  } catch (error) {
    state.handoffCheck = null;
    if (!options?.silent) {
      setStatus(error.message || 'Could not check the live ChipOS app.', 'error');
    }
    return null;
  } finally {
    state.handoffCheckLoading = false;
    renderRecovery();
  }
}

function handoffConfirmationStatusPath() {
  if (!state.handoffConfirmationToken) return '';
  return '/installer/handoff/status?confirmationToken=' + encodeURIComponent(state.handoffConfirmationToken);
}

function startHandoffConfirmationRefresh() {
  clearHandoffConfirmationRefresh();
  if (!state.handoffConfirmationToken) return;
  state.handoffConfirmationRefreshTimer = setTimeout(refreshHandoffConfirmationStatus, HANDOFF_CONFIRMATION_REFRESH_MS);
}

async function refreshHandoffConfirmationStatus() {
  if (!state.handoffConfirmationToken || state.handoffConfirmationLoading) return;
  state.handoffConfirmationLoading = true;
  try {
    const payload = await requestJson(handoffConfirmationStatusPath());
    state.handoffConfirmation = payload;
    if (payload && payload.status === 'confirmed') {
      clearHandoffConfirmationRefresh();
      setStatus(payload.summary || 'First live founder session confirmed.', 'success');
    } else {
      startHandoffConfirmationRefresh();
    }
  } catch (error) {
    const status = error && typeof error === 'object' && 'status' in error
      ? Number(error.status)
      : 0;
    const message = error && error.message ? String(error.message) : '';
    if (status === 410 || /expired/i.test(message)) {
      clearHandoffConfirmationRefresh();
      state.handoffConfirmationToken = '';
      state.handoffConfirmation = null;
      setStatus(
        message || 'Installer handoff confirmation expired. Open live ChipOS again to create a new handoff.',
        'error'
      );
      return;
    }
    startHandoffConfirmationRefresh();
  } finally {
    state.handoffConfirmationLoading = false;
    renderRecovery();
  }
}

function openHandoffApp() {
  const report = state.report;
  if (!report || report.resumeMode !== 'handoff_ready' || !report.browserHandoffUrl) {
    setStatus('ChipOS is not ready for app handoff yet.', 'error');
    return;
  }
  clearHandoffSession();
  state.handoffSessionLoading = true;
  renderRecovery();
  requestJson('/installer/handoff/session', {
    method: 'POST',
    body: JSON.stringify(Object.assign({}, handoffProbePayload(), {
      installerOrigin: window.location.origin
    })),
  }).then(function (payload) {
    state.handoffSession = payload;
    state.handoffConfirmationToken = payload.confirmationToken || '';
    state.handoffConfirmation = state.handoffConfirmationToken
      ? {
          ok: true,
          confirmationToken: state.handoffConfirmationToken,
          status: 'pending',
          summary: 'Waiting for the first live founder session.'
        }
      : null;
    if (state.handoffConfirmationToken) {
      startHandoffConfirmationRefresh();
    }
    const targetUrl = handoffOpenUrl(report, payload) || report.browserHandoffUrl;
    const opened = window.open(targetUrl, '_blank', 'noopener');
    if (!opened) {
      window.location.href = targetUrl;
      return;
    }
    setStatus(payload.summary || 'Opened the live ChipOS app in a new tab.', 'success');
  }).catch(function (error) {
    clearHandoffSession();
    setStatus(error.message || 'Could not prepare the live ChipOS app handoff.', 'error');
  }).finally(function () {
    state.handoffSessionLoading = false;
    renderRecovery();
  });
}

$('load-example-button').addEventListener('click', loadExample);
$('preview-plan-button').addEventListener('click', previewPlan);
$('run-bootstrap-button').addEventListener('click', function () { runBootstrap('/installer/run'); });
$('resume-bootstrap-button').addEventListener('click', function () { runBootstrap('/installer/resume'); });
$('reload-checkpoint-button').addEventListener('click', reloadCheckpoint);
$('recovery-open-app-button').addEventListener('click', openHandoffApp);
$('recovery-check-handoff-button').addEventListener('click', function () {
  refreshHandoffCheck({ force: true }).catch(function (error) {
    setStatus(error.message || 'Could not check the live ChipOS app.', 'error');
  });
});
$('engine-auth-mode').addEventListener('change', updateEngineAuthFields);
$('server-host').addEventListener('input', handleInstallerFieldInput);
$('root-password').addEventListener('input', handleInstallerFieldInput);
$('owner-email').addEventListener('input', handleInstallerFieldInput);
$('owner-password').addEventListener('input', handleInstallerFieldInput);
$('engine-account-label').addEventListener('input', handleInstallerFieldInput);
$('engine-api-key').addEventListener('input', handleInstallerFieldInput);
$('activity-filter').addEventListener('change', handleActivityFilterChange);

loadExample().then(previewPlan);
`;
}
