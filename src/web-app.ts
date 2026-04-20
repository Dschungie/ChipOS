function escapeInlineScript(value: string): string {
  return value.replace(/<\/script/gi, "<\\/script");
}

export function renderWebAppHtml(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>ChipOS</title>
    <meta name="description" content="ChipOS founder workspace">
    <link rel="stylesheet" href="/app.css">
  </head>
  <body>
    <div class="page-shell">
      <header class="hero">
        <div class="hero-copy">
          <p class="eyebrow">ChipOS</p>
          <h1>Talk to your server and let ChipOS turn it into company software.</h1>
          <p class="hero-text">
            This is the first built-in founder workspace for ChipOS. Connect one company, open the
            founder workspace, and let the backend choose the right engine, project context, and safety path.
          </p>
        </div>
        <div class="hero-card">
          <p class="hero-card-label">Current Shape</p>
          <ul class="hero-list">
            <li>One active founder chat</li>
            <li>One bound project per channel</li>
            <li>Primary engine with local fallback</li>
            <li>Audit-first, skill-first execution</li>
          </ul>
        </div>
      </header>

      <section class="connection card">
        <div class="section-heading">
          <h2>Connect</h2>
          <p>Founders can connect with owner email and password. Direct API key access stays available as an advanced session-only fallback.</p>
        </div>
        <form id="connection-form" class="connection-form">
          <label>
            <span>Company ID</span>
            <input id="company-id" name="companyId" autocomplete="off" placeholder="c62">
          </label>
          <label>
            <span>Workspace ID</span>
            <input id="workspace-id" name="workspaceId" autocomplete="off" placeholder="w62">
          </label>
          <label>
            <span>Owner Email</span>
            <input id="owner-email" name="ownerEmail" type="email" autocomplete="off" placeholder="founder@example.com">
          </label>
          <label>
            <span>Password</span>
            <input id="owner-password" name="ownerPassword" type="password" autocomplete="current-password" placeholder="Enter owner password">
          </label>
          <label class="grow">
            <span>API Key (advanced session-only optional)</span>
            <input id="api-key" name="apiKey" type="password" autocomplete="off" placeholder="chipos_...">
          </label>
          <div class="connection-actions">
            <button id="connect-button" type="submit">Open Workspace</button>
            <button id="disconnect-button" type="button" class="secondary">Clear</button>
          </div>
        </form>
        <p id="connection-status" class="status-line muted">No company connected yet.</p>
      </section>

      <div class="workspace-grid">
        <aside class="sidebar">
          <section class="card">
            <div class="section-heading">
              <h2>Session</h2>
              <p>Active workstream, active project, engine mode, and recovery state.</p>
            </div>
            <div id="session-summary" class="stack"></div>
          </section>

          <section class="card">
            <div class="section-heading">
              <h2>Background Setup</h2>
              <p>ChipOS stays usable after bootstrap while structured expansion continues in the background.</p>
            </div>
            <div id="setup-progress" class="stack"></div>
          </section>

          <section class="card">
            <div class="section-heading">
              <h2>Imported Skills</h2>
              <p>External skill metadata that ChipOS has absorbed into the governed company lifecycle.</p>
            </div>
            <form id="imported-skill-form" class="engine-form">
              <label>
                <span>OpenClaw reference</span>
                <input id="imported-skill-reference" name="reference" autocomplete="off" placeholder="/srv/skills/browser-intake or https://example.com/SKILL.md">
              </label>
              <div class="connection-actions">
                <button id="import-openclaw-skill-button" type="submit" class="ghost">Import OpenClaw skill</button>
              </div>
            </form>
            <div id="imported-skills" class="stack"></div>
          </section>

          <section class="card">
            <div class="section-heading">
              <h2>Channels</h2>
              <p>General is the founder root. Additional workstreams stay durable beneath it.</p>
            </div>
            <div id="channels" class="stack"></div>
            <div class="connection-actions">
              <button id="create-channel-button" type="button" class="ghost">Create workstream</button>
            </div>
          </section>

          <section class="card">
            <div class="section-heading">
              <h2>Choose How ChipOS Runs</h2>
              <p>Choose how ChipOS should think and run. API keys are advanced; Codex CLI or Claude CLI account paths come first when safely available.</p>
            </div>
            <form id="engine-form" class="engine-form">
              <label>
                <span>Execution path</span>
                <select id="engine-execution-path" name="executionPath">
                  <option value="codex_cli">Use Codex CLI</option>
                  <option value="claude_cli">Use Claude CLI</option>
                  <option value="api_key">Connect API key</option>
                  <option value="local_model_later">Use local model later</option>
                  <option value="human_guidance">Get guidance</option>
                </select>
              </label>
              <label>
                <span>Engine</span>
                <select id="engine-installer-flavor" name="installerFlavor">
                  <option value="codex">Codex</option>
                  <option value="claude">Claude Code</option>
                </select>
              </label>
              <label>
                <span>Access</span>
                <select id="engine-auth-mode" name="authMode">
                  <option value="account_login">CLI / account gateway</option>
                  <option value="api_key">API key (advanced)</option>
                </select>
              </label>
              <label>
                <span>Account label</span>
                <input id="engine-account-label" name="accountLabel" autocomplete="off" placeholder="founder@example.com or team key">
              </label>
              <label>
                <span>API key (only for API-key verification)</span>
                <input id="engine-api-key" name="engineApiKey" type="password" autocomplete="off" placeholder="sk-... or anthropic key">
              </label>
              <div class="connection-actions">
                <button id="save-engine-button" type="submit">Verify selected path</button>
                <button id="open-engine-history-button" type="button" class="ghost">Related history</button>
              </div>
            </form>
            <p id="engine-status" class="status-line muted">Engine state follows the active founder workspace.</p>
          </section>

          <section class="card">
            <div class="section-heading">
              <h2>Execution Policy</h2>
              <p>Control whether ChipOS spends local model capacity first or prefers the primary engine.</p>
            </div>
            <form id="policy-form" class="engine-form">
              <label>
                <span>Execution bias</span>
                <select id="policy-execution-bias" name="executionBias">
                  <option value="prefer_local">Prefer local</option>
                  <option value="balanced">Balanced</option>
                  <option value="prefer_cloud">Prefer primary engine</option>
                </select>
              </label>
              <div class="connection-actions">
                <button id="save-policy-button" type="submit">Save policy</button>
              </div>
            </form>
            <div id="policy-engine-readiness" class="stack"></div>
            <p id="policy-status" class="status-line muted">Execution policy follows the active company.</p>
          </section>

          <section class="card">
            <div class="section-heading">
              <h2>Warnings</h2>
              <p>ChipOS surfaces degraded engine and recovery state here.</p>
            </div>
            <div id="warnings" class="stack"></div>
          </section>

          <section class="card">
            <div class="section-heading">
              <h2>Frontier Work</h2>
              <p>ChipOS can split larger crawl or enrichment objectives into bounded worker shards here.</p>
            </div>
            <div id="frontiers" class="stack"></div>
            <form id="frontier-form" class="engine-form">
              <label>
                <span>Workload title</span>
                <input id="frontier-title" name="title" autocomplete="off" placeholder="SEA chamber crawl">
              </label>
              <label>
                <span>Kind</span>
                <select id="frontier-kind" name="kind">
                  <option value="crawl">Crawl</option>
                  <option value="website_enrichment">Website enrichment</option>
                  <option value="org_exec_import">Org exec import</option>
                  <option value="job_scrape">Job scrape</option>
                  <option value="custom">Custom</option>
                </select>
              </label>
              <label>
                <span>Shard strategy</span>
                <select id="frontier-strategy" name="shardStrategy">
                  <option value="item_batch">Item batch</option>
                  <option value="alphabet_range">Alphabet range</option>
                  <option value="page_window">Page window</option>
                  <option value="domain_batch">Domain batch</option>
                  <option value="manual">Manual</option>
                </select>
              </label>
              <label>
                <span>Source label (optional)</span>
                <input id="frontier-source-label" name="sourceLabel" autocomplete="off" placeholder="Vietnam chamber directory">
              </label>
              <label>
                <span>Objective</span>
                <textarea id="frontier-objective" name="objective" rows="4" placeholder="Crawl this directory in bounded shards, extract companies, and return structured merge data."></textarea>
              </label>
              <label>
                <span>Manual shards (optional)</span>
                <textarea id="frontier-shards" name="shards" rows="5" placeholder="One shard per line: label | objective | coverage key(optional) | cursor(optional)"></textarea>
              </label>
              <div class="connection-actions">
                <button id="create-frontier-button" type="submit">Create frontier</button>
              </div>
            </form>
            <div class="connection-actions">
              <button id="refresh-frontiers-button" type="button" class="ghost">Refresh frontiers</button>
            </div>
          </section>

          <section class="card">
            <div class="section-heading">
              <h2>Selected Frontier</h2>
              <p>Inspect shard quality, merge confidence, coverage progress, and the next frontier action.</p>
            </div>
            <div id="frontier-detail" class="stack"></div>
          </section>

          <section class="card">
            <div class="section-heading">
              <h2>Worker Lineage</h2>
              <p>Inspect the active backend worker and older rotated sessions without reloading the workspace.</p>
            </div>
            <div id="worker-sessions" class="stack"></div>
            <div class="connection-actions">
              <button id="load-worker-sessions-button" type="button" class="ghost">Load older sessions</button>
            </div>
          </section>

          <section class="card">
            <div class="section-heading">
              <h2>Selected Worker</h2>
              <p>Inspect one worker session’s handoff, related tasks, and visible messages.</p>
            </div>
            <div id="worker-session-detail" class="stack"></div>
          </section>

          <section class="card">
            <div class="section-heading">
              <h2>Selected Task</h2>
              <p>Inspect one task’s plan, result, retrieval trace, visible messages, and audit context.</p>
            </div>
            <div id="task-detail" class="stack"></div>
          </section>

          <section class="card">
            <div class="section-heading">
              <h2>Next Actions</h2>
              <p>The audit-first planner suggests the safest useful next move.</p>
            </div>
            <div id="next-actions" class="stack"></div>
          </section>

          <section class="card">
            <div class="section-heading">
              <h2>Operational History</h2>
              <p>Recent setup, skill, engine, recovery, and frontier notes ChipOS is retaining for this workspace.</p>
            </div>
            <div id="workflow-memory" class="stack"></div>
            <div class="connection-actions">
              <button id="toggle-workflow-memory-scope-button" type="button" class="ghost">Focus active frontier</button>
              <button id="toggle-workflow-memory-category-button" type="button" class="ghost">Frontier only</button>
              <button id="toggle-workflow-memory-filter-button" type="button" class="ghost">Show follow-up only</button>
              <button id="toggle-workflow-memory-status-button" type="button" class="ghost">Needs attention</button>
              <button id="toggle-workflow-memory-range-button" type="button" class="ghost">Recent 24h</button>
              <button id="clear-workflow-memory-focus-button" type="button" class="ghost">Clear focus</button>
              <button id="refresh-workflow-memory-button" type="button" class="ghost">Refresh memory</button>
              <button id="load-older-workflow-memory-button" type="button" class="ghost">Load older history</button>
            </div>
            <label class="task-label" for="workflow-memory-search">Search operational history</label>
            <div class="task-actions">
              <input id="workflow-memory-search" type="search" placeholder="Search notes, tags, task ids, or frontier labels" />
              <button id="search-workflow-memory-button" type="button" class="ghost">Search history</button>
            </div>
          </section>

          <section class="card">
            <div class="section-heading">
              <h2>Server Projects</h2>
              <p>Discovered candidates can be adopted into the founder root directly.</p>
            </div>
            <div id="discovered-projects" class="stack"></div>
            <div class="connection-actions">
              <button id="load-discovered-projects-button" type="button" class="ghost">Load more projects</button>
            </div>
          </section>
        </aside>

        <main class="main-column">
          <section class="card">
            <div class="section-heading">
              <h2 id="main-channel-title">Founder Workspace</h2>
              <p id="main-channel-description">The founder-facing channel for onboarding, planning, and work requests.</p>
            </div>
            <div id="manual-message" class="manual-message"></div>
            <div id="suggested-prompts" class="prompt-grid"></div>
            <div class="connection-actions">
              <button id="load-older-messages-button" type="button" class="ghost">Load older messages</button>
            </div>
            <div id="channel-messages" class="task-list"></div>
            <form id="task-form" class="task-form">
              <label id="task-input-label" for="task-input" class="task-label">What should ChipOS do next?</label>
              <textarea
                id="task-input"
                name="task"
                rows="6"
                placeholder="Example: Review the active project and tell me what ChipOS should add to itself next."
              ></textarea>
              <div class="task-actions">
                <button id="send-task-button" type="submit">Send to ChipOS</button>
                <span id="task-status" class="status-line muted">Waiting for your next instruction.</span>
                <button id="task-status-action" type="button" class="ghost status-action" hidden>Review setup</button>
              </div>
            </form>
            <div id="background-activity" class="stack"></div>
          </section>

          <section class="card">
            <div class="section-heading">
              <h2>Recent Work</h2>
              <p>Latest task records from the active channel and project.</p>
            </div>
            <div class="connection-actions">
              <button id="load-older-tasks-button" type="button" class="ghost">Load older work</button>
            </div>
            <div id="recent-tasks" class="task-list"></div>
          </section>
        </main>
      </div>
    </div>
    <script type="module" src="/app.js"></script>
  </body>
</html>`;
}

export function renderWebAppStyles(): string {
  return `:root {
  --bg: #fbf1f7;
  --panel: rgba(255, 248, 252, 0.94);
  --panel-strong: #fff8fc;
  --line: rgba(126, 74, 104, 0.18);
  --text: #25161f;
  --muted: #7a5c6d;
  --accent: #df6f96;
  --accent-strong: #c95586;
  --accent-soft: rgba(223, 111, 150, 0.16);
  --accent-soft-strong: rgba(223, 111, 150, 0.24);
  --warn: #ad4b73;
  --warn-soft: rgba(173, 75, 115, 0.12);
  --shadow: 0 18px 50px rgba(140, 76, 109, 0.12);
}

* {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  min-height: 100%;
  color: var(--text);
  background:
    radial-gradient(circle at top left, rgba(244, 168, 202, 0.38), transparent 34%),
    radial-gradient(circle at top right, rgba(236, 129, 173, 0.2), transparent 30%),
    linear-gradient(180deg, #fff7fb 0%, #f8e8f2 100%);
  font-family: "Iowan Old Style", "Palatino Linotype", Georgia, serif;
}

body {
  padding: 32px 20px 40px;
}

button,
input,
textarea {
  font: inherit;
}

.page-shell {
  max-width: 1360px;
  margin: 0 auto;
}

.hero {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(280px, 0.8fr);
  gap: 20px;
  align-items: stretch;
  margin-bottom: 20px;
}

.hero-copy,
.hero-card,
.card {
  background: var(--panel);
  border: 1px solid var(--line);
  box-shadow: var(--shadow);
  border-radius: 28px;
  backdrop-filter: blur(10px);
}

.hero-copy {
  padding: 28px;
}

.hero-card {
  padding: 24px;
  background:
    linear-gradient(160deg, rgba(223, 111, 150, 0.16), rgba(255, 248, 252, 0.98)),
    var(--panel);
}

.eyebrow,
.hero-card-label,
.section-heading p,
.muted,
.pill,
.task-meta {
  font-family: "SFMono-Regular", "Menlo", "Monaco", "Liberation Mono", monospace;
}

.eyebrow,
.hero-card-label {
  margin: 0 0 10px;
  color: var(--accent);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  font-size: 12px;
}

h1,
h2,
h3,
p {
  margin: 0;
}

h1 {
  font-size: clamp(2rem, 4vw, 3.5rem);
  line-height: 0.95;
  max-width: 14ch;
}

.hero-text {
  margin-top: 16px;
  color: var(--muted);
  font-size: 1.05rem;
  line-height: 1.6;
  max-width: 62ch;
}

.hero-list {
  margin: 14px 0 0;
  padding-left: 18px;
  color: var(--muted);
  line-height: 1.65;
}

.card,
.connection {
  padding: 22px;
}

.main-column > .card:first-child {
  background:
    linear-gradient(180deg, rgba(255, 252, 254, 0.98), rgba(255, 246, 251, 0.96)),
    var(--panel-strong);
}

.connection {
  margin-bottom: 20px;
}

.section-heading {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 18px;
}

.section-heading h2 {
  font-size: 1.35rem;
  letter-spacing: -0.02em;
}

.section-heading p {
  color: var(--muted);
  font-size: 0.82rem;
  line-height: 1.55;
}

.connection-form,
.engine-form,
.task-form {
  display: grid;
  gap: 14px;
}

.connection-form {
  grid-template-columns: repeat(4, minmax(160px, 220px)) minmax(240px, 1fr) auto;
  align-items: end;
}

.connection-form label,
.engine-form label,
.task-form {
  display: contents;
}

.connection-form label > span,
.engine-form label > span,
.task-label {
  display: block;
  margin-bottom: 8px;
  color: var(--muted);
  font-size: 0.9rem;
}

.connection-form input,
.engine-form input,
.engine-form select,
textarea {
  width: 100%;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: rgba(255, 249, 252, 0.96);
  color: var(--text);
  padding: 14px 16px;
  outline: none;
  transition: border-color 160ms ease, transform 160ms ease, background 160ms ease;
}

.connection-form input:focus,
.engine-form input:focus,
.engine-form select:focus,
textarea:focus {
  border-color: rgba(223, 111, 150, 0.58);
  transform: translateY(-1px);
  background: #fffdfd;
}

.connection-actions,
.task-actions {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}

.engine-form {
  grid-template-columns: 1fr;
}

button {
  appearance: none;
  border: none;
  border-radius: 999px;
  padding: 13px 18px;
  cursor: pointer;
  background: linear-gradient(135deg, #df6f96, #f2a1bc);
  color: white;
  box-shadow: 0 14px 26px rgba(223, 111, 150, 0.22);
  transition: transform 160ms ease, box-shadow 160ms ease, opacity 160ms ease;
}

button:hover {
  transform: translateY(-1px);
  box-shadow: 0 18px 30px rgba(223, 111, 150, 0.28);
}

button.secondary {
  background: rgba(102, 63, 86, 0.08);
  color: var(--text);
  box-shadow: none;
}

button.ghost {
  background: rgba(255, 248, 252, 0.74);
  color: var(--accent);
  box-shadow: none;
  border: 1px solid rgba(223, 111, 150, 0.26);
}

button.ghost:hover {
  box-shadow: none;
  background: rgba(255, 244, 249, 0.96);
}

button:disabled {
  opacity: 0.58;
  cursor: wait;
  transform: none;
  box-shadow: none;
}

.status-line {
  min-height: 1.3em;
  font-size: 0.92rem;
}

.status-action {
  padding: 9px 13px;
  font-size: 0.82rem;
}

.status-action[hidden] {
  display: none;
}

.background-activity {
  margin-top: 14px;
  display: grid;
  gap: 10px;
}

.background-activity-card {
  padding: 12px 14px;
  border-radius: 16px;
  border: 1px solid rgba(126, 74, 104, 0.08);
  background: rgba(255, 249, 252, 0.82);
}

.background-activity-card.is-error {
  border-color: rgba(173, 75, 115, 0.16);
  background: rgba(255, 242, 247, 0.9);
}

.background-activity-card.is-stale {
  opacity: 0.72;
  background: rgba(255, 249, 252, 0.58);
}

.background-activity-card p {
  color: var(--muted);
  line-height: 1.5;
}

.background-activity-note {
  margin-top: 6px;
  font-size: 0.82rem;
  color: rgba(126, 74, 104, 0.78);
}

.background-activity-separator {
  padding-top: 4px;
  font-size: 0.76rem;
  color: rgba(126, 74, 104, 0.7);
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.muted {
  color: var(--muted);
}

.workspace-grid {
  display: grid;
  grid-template-columns: minmax(290px, 360px) minmax(0, 1fr);
  gap: 20px;
}

.sidebar,
.main-column {
  display: grid;
  gap: 20px;
  align-self: start;
}

.stack {
  display: grid;
  gap: 12px;
}

.manual-message {
  padding: 18px;
  border-radius: 20px;
  background:
    linear-gradient(135deg, rgba(223, 111, 150, 0.18), rgba(255, 247, 251, 0.98)),
    rgba(255, 249, 252, 0.94);
  border: 1px solid rgba(223, 111, 150, 0.12);
  line-height: 1.7;
  margin-bottom: 16px;
}

.prompt-grid {
  display: grid;
  gap: 10px;
  margin-bottom: 18px;
}

.prompt-button {
  justify-content: flex-start;
  text-align: left;
  background: rgba(255, 250, 252, 0.98);
  color: var(--text);
  box-shadow: none;
  border: 1px solid rgba(126, 74, 104, 0.08);
}

.prompt-button:hover {
  box-shadow: none;
  background: rgba(255, 245, 250, 0.98);
}

.task-form {
  display: block;
}

textarea {
  min-height: 150px;
  resize: vertical;
}

.pill-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  border-radius: 999px;
  border: 1px solid rgba(126, 74, 104, 0.08);
  background: rgba(124, 82, 104, 0.07);
  color: var(--text);
  font-size: 0.75rem;
}

.pill.success {
  border-color: rgba(201, 85, 134, 0.08);
  background: linear-gradient(135deg, #df6f96, #f0a8c4);
  color: #fff9fc;
}

.pill.warn {
  border-color: rgba(173, 75, 115, 0.12);
  background: rgba(173, 75, 115, 0.14);
  color: var(--warn);
}

.pill.source {
  border-color: rgba(223, 111, 150, 0.18);
  background: rgba(255, 242, 247, 0.92);
  color: rgba(126, 32, 73, 0.92);
}

.pill.source.setup-progress {
  border-color: rgba(216, 118, 161, 0.18);
  background: rgba(255, 236, 245, 0.96);
}

.pill.source.starter-skill-install {
  border-color: rgba(232, 142, 176, 0.2);
  background: rgba(255, 240, 247, 0.98);
  color: rgba(149, 48, 92, 0.95);
}

.pill.source.engine-state {
  border-color: rgba(214, 102, 151, 0.22);
  background: rgba(255, 234, 244, 0.98);
  color: rgba(137, 32, 84, 0.94);
}

.pill.source.recovery-state {
  border-color: rgba(222, 124, 164, 0.22);
  background: rgba(255, 238, 246, 0.98);
  color: rgba(143, 39, 89, 0.95);
}

.task-list {
  display: grid;
  gap: 12px;
}

.task-card,
.action-card,
.project-card {
  border: 1px solid rgba(126, 74, 104, 0.09);
  border-radius: 20px;
  padding: 16px;
  background: rgba(255, 250, 252, 0.96);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8);
}

.task-card h3,
.action-card h3,
.project-card h3 {
  font-size: 1rem;
  margin-bottom: 8px;
}

.task-card p,
.action-card p,
.project-card p {
  color: var(--muted);
  line-height: 1.55;
}

.task-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
  font-size: 0.75rem;
  color: var(--muted);
}

.setup-summary {
  border-color: rgba(223, 111, 150, 0.18);
  background:
    linear-gradient(165deg, rgba(223, 111, 150, 0.12), rgba(255, 249, 252, 0.98)),
    rgba(255, 250, 252, 0.98);
}

.setup-summary.is-failed,
.setup-step.needs-attention {
  border-color: rgba(173, 75, 115, 0.24);
  background:
    linear-gradient(165deg, rgba(173, 75, 115, 0.12), rgba(255, 248, 251, 0.98)),
    rgba(255, 249, 252, 0.98);
}

.setup-summary.is-paused {
  border-color: rgba(201, 85, 134, 0.2);
  background:
    linear-gradient(165deg, rgba(223, 111, 150, 0.08), rgba(255, 250, 252, 0.98)),
    rgba(255, 250, 252, 0.98);
}

.setup-step.is-actionable {
  border-color: rgba(223, 111, 150, 0.26);
  background:
    linear-gradient(165deg, rgba(223, 111, 150, 0.12), rgba(255, 251, 253, 0.98)),
    rgba(255, 250, 252, 0.98);
}

.setup-step.is-retrying {
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.84),
    0 10px 24px rgba(223, 111, 150, 0.09);
}

.setup-step.is-complete {
  border-color: rgba(223, 111, 150, 0.12);
  background: rgba(255, 251, 253, 0.94);
}

.setup-note {
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 14px;
  background: rgba(255, 246, 250, 0.92);
  border: 1px solid rgba(126, 74, 104, 0.08);
}

.setup-note strong {
  color: var(--text);
}

.setup-note--retry {
  background: rgba(255, 243, 248, 0.96);
  border-color: rgba(223, 111, 150, 0.14);
}

.setup-note--attention {
  background: rgba(255, 242, 247, 0.98);
  border-color: rgba(173, 75, 115, 0.16);
}

.setup-note--task {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.setup-artifact-list {
  display: grid;
  gap: 8px;
  margin-top: 10px;
}

.setup-artifact-item {
  padding: 10px 12px;
  border-radius: 14px;
  border: 1px solid rgba(126, 74, 104, 0.08);
  background: rgba(255, 250, 252, 0.92);
}

.setup-artifact-item strong {
  color: var(--text);
}

.empty-state {
  padding: 16px;
  border-radius: 18px;
  border: 1px dashed rgba(126, 74, 104, 0.18);
  color: var(--muted);
  background: rgba(255, 248, 252, 0.72);
}

@media (max-width: 1040px) {
  .hero,
  .workspace-grid {
    grid-template-columns: 1fr;
  }

  .connection-form {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  body {
    padding: 18px 12px 28px;
  }

  .hero-copy,
  .hero-card,
  .card,
  .connection {
    border-radius: 22px;
    padding: 18px;
  }

  h1 {
    max-width: none;
  }
}`;
}

export function renderWebAppScript(): string {
  const script = `
const STORAGE_KEYS = {
  companyId: 'chipos.companyId',
  workspaceId: 'chipos.workspaceId',
  ownerEmail: 'chipos.ownerEmail',
  backgroundActivityDismissedPrefix: 'chipos.backgroundActivityDismissed'
};

const BOOTSTRAP_MESSAGE_LIMIT = 4;
const BOOTSTRAP_TASK_LIMIT = 4;
const BOOTSTRAP_DISCOVERY_LIMIT = 3;
const CHANNEL_MESSAGE_PAGE_SIZE = 6;
const WORKER_SESSION_PAGE_SIZE = 4;
const STARTER_SKILL_INSTALL_REFRESH_MS = 3500;
const SETUP_PROGRESS_REFRESH_MS = 4500;
const ENGINE_STATE_REFRESH_MS = 5500;
const FRONTIER_PROGRESS_REFRESH_MS = 5200;
const BACKGROUND_ACTIVITY_DISMISS_TTL_MS = 45 * 60 * 1000;
const WORKFLOW_MEMORY_PAGE_LIMIT = 12;

const state = {
  companyId: '',
  workspaceId: '',
  ownerEmail: '',
  apiKey: '',
  sessionMode: 'none',
  handoffPrefill: null,
  whoami: null,
  bootstrap: null,
  companyPolicy: null,
  guidance: null,
  setupProgress: null,
  skillInstallations: [],
  discoveredProjects: [],
  channels: [],
  channelsLoading: false,
  channelIdOverride: '',
  discoveryPaging: {
    hasMore: false,
    loading: false,
    limit: BOOTSTRAP_DISCOVERY_LIMIT
  },
  frontiers: [],
  frontierCoverage: [],
  selectedFrontierId: '',
  selectedFrontierShardId: '',
  frontierSnapshot: null,
  frontierMemory: [],
  workflowMemory: [],
  frontiersLoading: false,
  frontierSnapshotLoading: false,
  frontierMemoryLoading: false,
  frontierMemoryError: '',
  workflowMemoryLoading: false,
  workflowMemoryError: '',
  workflowMemoryScope: 'workspace',
  workflowMemoryCategory: 'all',
  workflowMemoryFilter: 'all',
  workflowMemoryStatus: 'all',
  workflowMemoryRange: 'all',
  workflowMemoryTaskId: '',
  workflowMemoryRelationshipId: '',
  workflowMemoryFocusLabel: '',
  workflowMemoryQuery: '',
  workflowMemoryExpandedNodeId: '',
  workflowMemoryPaging: {
    hasMore: false,
    loading: false,
    nextCursor: ''
  },
  workflowMemoryTotalMatching: 0,
  frontierActionLoading: false,
  channelMessages: [],
  messagePaging: {
    hasMore: false,
    loading: false
  },
  recentTasks: [],
  taskPaging: {
    hasMore: false,
    loading: false
  },
  workerSessions: [],
  workerSessionsLoaded: false,
  workerSessionPaging: {
    hasMore: false,
    loading: false
  },
  selectedWorkerSessionId: '',
  workerSessionDetail: null,
  workerSessionDetailLoading: false,
  selectedTaskId: '',
  taskDetail: null,
  taskDetailLoading: false,
  setupDispatching: false,
  taskStatusAction: null,
  backgroundActivity: [],
  dismissedBackgroundActivitySignatures: [],
  setupProgressRefreshTimer: 0,
  setupProgressRefreshLoading: false,
  skillInstallRefreshTimer: 0,
  skillInstallRefreshLoading: false,
  engineStateRefreshTimer: 0,
  engineStateRefreshLoading: false,
  frontierProgressRefreshTimer: 0,
  frontierProgressRefreshLoading: false,
  loading: false
};

function $(id) {
  return document.getElementById(id);
}

function escapeHtml(value) {
  return String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function setStatus(message, tone) {
  const el = $('connection-status');
  el.textContent = message;
  el.className = 'status-line ' + (tone === 'error' ? '' : 'muted');
  if (tone === 'error') {
    el.style.color = 'var(--warn)';
  } else {
    el.style.color = '';
  }
}

function setTaskStatus(message, tone, options) {
  const el = $('task-status');
  el.textContent = message;
  el.className = 'status-line ' + (tone === 'error' ? '' : 'muted');
  if (tone === 'error') {
    el.style.color = 'var(--warn)';
  } else {
    el.style.color = '';
  }
  if (!options || options.preserveAction !== true) {
    state.taskStatusAction = null;
  }
  renderTaskStatusAction();
}

function setEngineStatus(message, tone) {
  const el = $('engine-status');
  el.textContent = message;
  el.className = 'status-line ' + (tone === 'error' ? '' : 'muted');
  if (tone === 'error') {
    el.style.color = 'var(--warn)';
  } else {
    el.style.color = '';
  }
}

function setPolicyStatus(message, tone) {
  const el = $('policy-status');
  el.textContent = message;
  el.className = 'status-line ' + (tone === 'error' ? '' : 'muted');
  if (tone === 'error') {
    el.style.color = 'var(--warn)';
  } else {
    el.style.color = '';
  }
}

function engineStatusPriority(status) {
  if (status === 'connected') return 4;
  if (status === 'degraded') return 3;
  if (status === 'installing') return 2;
  if (status === 'disconnected') return 1;
  return 0;
}

function localEngineLabel(kind) {
  return kind === 'local_strong' ? 'Local strong' : 'Local fast';
}

function healthCheckLocalModelStatus(snapshot, kind) {
  const healthChecks = latestSetupHealthChecks(snapshot);
  if (!healthChecks) return 'missing';
  return kind === 'local_strong'
    ? (healthChecks.localStrongModelStatus || 'missing')
    : (healthChecks.localSmallModelStatus || 'missing');
}

function setupLocalStatusLabel(status) {
  if (status === 'connected') return 'connected';
  if (status === 'configured') return 'configured';
  if (status === 'installing') return 'installing';
  if (status === 'degraded') return 'degraded';
  if (status === 'disconnected') return 'disconnected';
  return 'missing';
}

function representativeLocalEngine(bootstrap, kind) {
  const engines = bootstrap && bootstrap.engines ? bootstrap.engines : [];
  const matches = engines.filter(function (engine) {
    return engine && engine.kind === kind;
  });
  if (!matches.length) return null;
  return matches.slice().sort(function (left, right) {
    const rankDelta = engineStatusPriority(right && right.status) - engineStatusPriority(left && left.status);
    if (rankDelta) return rankDelta;
    return String(right && right.updatedAt || '').localeCompare(String(left && left.updatedAt || ''));
  })[0] || null;
}

function localEngineInventory(bootstrap, snapshot) {
  return ['local_small', 'local_strong'].map(function (kind) {
    const engine = representativeLocalEngine(bootstrap, kind);
    const status =
      engine && engine.status
        ? engine.status
        : healthCheckLocalModelStatus(snapshot, kind);
    const actionable = status === 'connected';
    let description = '';
    if (status === 'connected') {
      description = 'Connected and eligible for local-first execution.';
    } else if (status === 'installing') {
      description = 'Setup is still running for this local model.';
    } else if (status === 'configured') {
      description = 'Configured, but still waiting for the first successful local connection.';
    } else if (status === 'degraded') {
      description = 'Installed but degraded. ChipOS will not treat it as ready.';
    } else if (status === 'disconnected') {
      description = 'Detected before, but currently disconnected. ChipOS will stay off this model.';
    } else if (!engine) {
      description = 'No engine record exists for this model yet.';
    } else {
      description = 'Detected but not connected. ChipOS will stay off this model.';
    }
    return {
      kind: kind,
      label: localEngineLabel(kind),
      engine: engine,
      status: status,
      statusLabel: status === 'missing' ? 'not installed' : status,
      actionable: actionable,
      description: description
    };
  });
}

function localEngineInventoryEntry(bootstrap, snapshot, kind) {
  return localEngineInventory(bootstrap, snapshot).find(function (entry) {
    return entry && entry.kind === kind;
  }) || null;
}

function latestSetupHealthChecks(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.steps)) return null;
  const candidates = snapshot.steps.filter(function (step) {
    return step &&
      step.kind === 'run_environment_health_checks' &&
      step.status === 'completed' &&
      step.artifacts &&
      step.artifacts.healthChecks;
  });
  if (!candidates.length) return null;
  candidates.sort(function (left, right) {
    return String(right.updatedAt || '').localeCompare(String(left.updatedAt || ''));
  });
  return candidates[0] && candidates[0].artifacts ? candidates[0].artifacts.healthChecks || null : null;
}

function localEngineReadinessState(inventory) {
  if (inventory.some(function (entry) { return entry && entry.status === 'connected'; })) {
    return 'ready';
  }
  if (inventory.some(function (entry) { return entry && (entry.status === 'degraded' || entry.status === 'disconnected'); })) {
    return 'recovering';
  }
  if (inventory.some(function (entry) { return entry && entry.status === 'installing'; })) {
    return 'installing';
  }
  if (inventory.some(function (entry) { return entry && entry.status === 'configured'; })) {
    return 'configured';
  }
  return 'missing';
}

function localEngineReadinessSummary(bootstrap, policy, snapshot) {
  if (!bootstrap) {
    return {
      inventory: [],
      actionable: false,
      message: 'Connect first to inspect local model readiness.'
    };
  }
  const inventory = localEngineInventory(bootstrap, snapshot);
  const actionable = inventory.some(function (entry) {
    return entry.actionable;
  });
  const readinessState = localEngineReadinessState(inventory);
  const bias = policy && policy.executionBias ? policy.executionBias : 'prefer_local';
  let message = '';
  if (bias === 'prefer_cloud') {
    if (actionable) {
      message = 'Local models are connected, but execution bias currently prefers the primary engine.';
    } else if (readinessState === 'recovering') {
      message = 'Local models exist, but they are degraded or disconnected, and execution bias currently prefers the primary engine.';
    } else if (readinessState === 'installing') {
      message = 'Local models are still being prepared, and execution bias currently prefers the primary engine.';
    } else if (readinessState === 'configured') {
      message = 'Local models are configured but not connected yet, and execution bias currently prefers the primary engine.';
    } else {
      message = 'No local model is installed yet, and execution bias currently prefers the primary engine.';
    }
  } else if (actionable) {
    message = 'Prefer local is actionable right now. At least one local model is connected.';
  } else if (readinessState === 'recovering') {
    message = 'Prefer local is configured, but the local path is degraded or disconnected right now.';
  } else if (readinessState === 'installing') {
    message = 'Prefer local is configured, but local model setup is still running.';
  } else if (readinessState === 'configured') {
    message = 'Prefer local is configured, but the local path is only configured so far and not connected yet.';
  } else {
    message = 'Prefer local is configured, but local runtime and models are not installed yet.';
  }
  return {
    inventory: inventory,
    actionable: actionable,
    message: message
  };
}

function localSetupFocusTarget(snapshot, bootstrap, mode) {
  const inventory = localEngineInventory(bootstrap, snapshot);
  const byKind = function (kind) {
    return inventory.find(function (entry) {
      return entry && entry.kind === kind;
    }) || null;
  };
  const runtimeStatus = latestSetupHealthChecks(snapshot) && latestSetupHealthChecks(snapshot).localRuntimeStatus
    ? latestSetupHealthChecks(snapshot).localRuntimeStatus
    : 'missing';
  const fastStatus = byKind('local_small') ? byKind('local_small').status : 'missing';
  const strongStatus = byKind('local_strong') ? byKind('local_strong').status : 'missing';

  if (mode === 'repair') {
    if (runtimeStatus === 'degraded' || runtimeStatus === 'disconnected') return 'install_local_runtime';
    if (fastStatus === 'degraded' || fastStatus === 'disconnected') return 'install_local_small_model';
    if (strongStatus === 'degraded' || strongStatus === 'disconnected') return 'install_local_strong_model';
  } else {
    if (runtimeStatus === 'missing' || runtimeStatus === 'configured' || runtimeStatus === 'installing') return 'install_local_runtime';
    if (fastStatus === 'missing' || fastStatus === 'configured' || fastStatus === 'installing') return 'install_local_small_model';
    if (strongStatus === 'missing' || strongStatus === 'configured' || strongStatus === 'installing') return 'install_local_strong_model';
  }

  if (snapshot && snapshot.currentStep) {
    const kind = snapshot.currentStep.kind;
    if (kind === 'install_local_runtime' || kind === 'install_local_small_model' || kind === 'install_local_strong_model') {
      return kind;
    }
  }
  return 'install_local_runtime';
}

async function focusLocalSetupFlow(mode) {
  await refreshSetup(true);
  const targetKind = localSetupFocusTarget(state.setupProgress || null, state.bootstrap || null, mode);
  const target = document.querySelector('[data-setup-kind="' + targetKind + '"]');
  if (target && target.scrollIntoView) {
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return targetKind;
  }
  const readinessHost = $('policy-engine-readiness');
  if (readinessHost && readinessHost.scrollIntoView) {
    readinessHost.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } else {
    document.getElementById('setup-progress').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  return targetKind;
}

function setupLocalReadinessNote(step, bootstrap, snapshot) {
  if (!step) return '';
  const healthChecks = latestSetupHealthChecks(snapshot);
  if (step.kind === 'install_local_runtime') {
    const fastEntry = localEngineInventoryEntry(bootstrap, snapshot, 'local_small');
    const strongEntry = localEngineInventoryEntry(bootstrap, snapshot, 'local_strong');
    const fastStatus =
      fastEntry ? fastEntry.statusLabel : healthChecks ? setupLocalStatusLabel(healthChecks.localSmallModelStatus) : 'not installed';
    const strongStatus =
      strongEntry ? strongEntry.statusLabel : healthChecks ? setupLocalStatusLabel(healthChecks.localStrongModelStatus) : 'not installed';
    return 'Current runtime state: ' +
      [
        (fastEntry ? fastEntry.label : 'Local fast') + ' ' + fastStatus,
        (strongEntry ? strongEntry.label : 'Local strong') + ' ' + strongStatus
      ].join('; ') +
      '.';
  }
  if (step.kind === 'install_local_small_model') {
    const entry = localEngineInventoryEntry(bootstrap, snapshot, 'local_small');
    if (entry) return 'Current model state: ' + entry.description;
    if (healthChecks) return 'Current model state: local fast is ' + setupLocalStatusLabel(healthChecks.localSmallModelStatus) + '.';
    return 'Current model state: No engine record exists for this model yet.';
  }
  if (step.kind === 'install_local_strong_model') {
    const entry = localEngineInventoryEntry(bootstrap, snapshot, 'local_strong');
    if (entry) return 'Current model state: ' + entry.description;
    if (healthChecks) return 'Current model state: local strong is ' + setupLocalStatusLabel(healthChecks.localStrongModelStatus) + '.';
    return 'Current model state: No engine record exists for this model yet.';
  }
  return '';
}

function renderPolicyEngineReadiness() {
  const host = $('policy-engine-readiness');
  if (!host) return;
  if (!state.companyId || !state.workspaceId) {
    host.innerHTML = '';
    return;
  }
  const readiness = localEngineReadinessSummary(state.bootstrap || null, state.companyPolicy || null, state.setupProgress || null);
  if (!state.bootstrap) {
    host.innerHTML = '<div class="empty-state">' + escapeHtml(readiness.message) + '</div>';
    return;
  }
  host.innerHTML = readiness.inventory
    .map(function (entry) {
      const statusClass = entry.actionable ? 'pill' : entry.status === 'installing' ? 'pill warn' : 'pill';
      const accountLabel =
        entry.engine && entry.engine.accountLabel
          ? '<span>' + escapeHtml(entry.engine.accountLabel) + '</span>'
          : '';
      const lastChecked =
        entry.engine && entry.engine.lastCheckedAt
          ? '<span>Checked ' + escapeHtml(entry.engine.lastCheckedAt) + '</span>'
          : '';
      return '' +
        '<div class="task-card">' +
          '<div class="pill-row">' +
            '<span class="pill">' + escapeHtml(entry.label) + '</span>' +
            '<span class="' + statusClass + '">' + escapeHtml(entry.statusLabel) + '</span>' +
            (entry.actionable ? '<span class="pill">ready</span>' : '') +
          '</div>' +
          '<p>' + escapeHtml(entry.description) + '</p>' +
          ((accountLabel || lastChecked) ? '<div class="task-meta">' + accountLabel + lastChecked + '</div>' : '') +
        '</div>';
    })
    .join('');
}

function setTaskStatusAction(action) {
  state.taskStatusAction = action || null;
  renderTaskStatusAction();
}

function backgroundActivitySignature(entry) {
  if (!entry || !entry.message) return '';
  const action = entry.action || null;
  return [
    entry.message || '',
    entry.tone || '',
    entry.source || '',
    action && action.label ? action.label : '',
    action && action.setupStepId ? action.setupStepId : '',
    action && action.starterSkillPackageId ? action.starterSkillPackageId : '',
    action && action.frontierId ? action.frontierId : '',
    action && action.frontierShardId ? action.frontierShardId : '',
    action && action.frontierTaskId ? action.frontierTaskId : '',
    action && action.nextAction && action.nextAction.kind ? action.nextAction.kind : ''
  ].join('|');
}

function backgroundActivityDismissalsKey() {
  if (!state.companyId || !state.workspaceId) return '';
  return (
    STORAGE_KEYS.backgroundActivityDismissedPrefix +
    ':' +
    state.companyId +
    ':' +
    state.workspaceId
  );
}

function loadDismissedBackgroundActivitySignatures() {
  state.dismissedBackgroundActivitySignatures = [];
  const key = backgroundActivityDismissalsKey();
  if (!key) return;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    state.dismissedBackgroundActivitySignatures = normalizeDismissedBackgroundActivityEntries(parsed);
    pruneDismissedBackgroundActivityEntries();
    saveDismissedBackgroundActivitySignatures();
  } catch {
    state.dismissedBackgroundActivitySignatures = [];
  }
}

function saveDismissedBackgroundActivitySignatures() {
  const key = backgroundActivityDismissalsKey();
  if (!key) return;
  pruneDismissedBackgroundActivityEntries();
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify((state.dismissedBackgroundActivitySignatures || []).slice(0, 50))
    );
  } catch {
    // Session storage is a best-effort browser convenience only.
  }
}

function markBackgroundActivityDismissed(signature) {
  if (!signature) return;
  state.dismissedBackgroundActivitySignatures = [{
      signature: signature,
      dismissedAt: Date.now()
    }]
    .concat(
      (state.dismissedBackgroundActivitySignatures || []).filter(function (entry) {
        return entry && entry.signature !== signature;
      })
    )
    .slice(0, 50);
  saveDismissedBackgroundActivitySignatures();
}

function backgroundActivityAgeLabel(entry) {
  const seenAt = entry && Number(entry.seenAt || 0);
  if (!seenAt) return '';
  const ageMs = Math.max(0, Date.now() - seenAt);
  const ageMinutes = Math.floor(ageMs / 60000);
  if (ageMinutes <= 0) return 'just now';
  if (ageMinutes < 60) return ageMinutes + 'm ago';
  const ageHours = Math.floor(ageMinutes / 60);
  if (ageHours < 24) return ageHours + 'h ago';
  const ageDays = Math.floor(ageHours / 24);
  return ageDays + 'd ago';
}

function backgroundActivitySourceKey(entry) {
  const source = entry && entry.source ? String(entry.source).toLowerCase() : '';
  if (!source) return '';
  return source
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
}

function backgroundActivitySourceLabel(entry) {
  const source = backgroundActivitySourceKey(entry);
  if (!source) return '';
  if (source === 'setup-progress') return 'setup';
  if (source === 'starter-skill-install') return 'starter skill';
  if (source === 'engine-state') return 'engine';
  if (source === 'recovery-state') return 'recovery';
  if (source === 'frontier-progress') return 'frontier';
  return source.replaceAll('-', ' ');
}

function backgroundActivityAbsoluteLabel(entry) {
  const seenAt = entry && Number(entry.seenAt || 0);
  if (!seenAt) return '';
  const seenDate = new Date(seenAt);
  if (Number.isNaN(seenDate.getTime())) return '';
  return seenDate.toLocaleString();
}

function absoluteDateTimeLabel(value) {
  const date = new Date(String(value || ''));
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString();
}

function normalizeDismissedBackgroundActivityEntries(entries) {
  return (entries || [])
    .map(function (entry) {
      if (typeof entry === 'string' && entry) {
        return {
          signature: entry,
          dismissedAt: Date.now()
        };
      }
      if (
        entry &&
        typeof entry.signature === 'string' &&
        entry.signature &&
        Number.isFinite(Number(entry.dismissedAt || 0))
      ) {
        return {
          signature: entry.signature,
          dismissedAt: Number(entry.dismissedAt || 0)
        };
      }
      return null;
    })
    .filter(Boolean)
    .slice(0, 50);
}

function pruneDismissedBackgroundActivityEntries() {
  const now = Date.now();
  state.dismissedBackgroundActivitySignatures = normalizeDismissedBackgroundActivityEntries(
    state.dismissedBackgroundActivitySignatures
  ).filter(function (entry) {
    return now - Number(entry.dismissedAt || 0) <= BACKGROUND_ACTIVITY_DISMISS_TTL_MS;
  });
}

function findDismissedBackgroundActivityEntry(signature) {
  if (!signature) return null;
  pruneDismissedBackgroundActivityEntries();
  return (state.dismissedBackgroundActivitySignatures || []).find(function (entry) {
    return entry && entry.signature === signature;
  }) || null;
}

function clearDismissedBackgroundActivityEntry(signature) {
  if (!signature) return false;
  const previousLength = (state.dismissedBackgroundActivitySignatures || []).length;
  state.dismissedBackgroundActivitySignatures = (state.dismissedBackgroundActivitySignatures || []).filter(function (entry) {
    return !entry || entry.signature !== signature;
  });
  if ((state.dismissedBackgroundActivitySignatures || []).length !== previousLength) {
    saveDismissedBackgroundActivitySignatures();
    return true;
  }
  return false;
}

function consumeExpiredDismissedBackgroundActivityEntry(signature) {
  if (!signature) return false;
  const now = Date.now();
  let revived = false;
  state.dismissedBackgroundActivitySignatures = normalizeDismissedBackgroundActivityEntries(
    state.dismissedBackgroundActivitySignatures
  ).filter(function (entry) {
    const expired = now - Number(entry.dismissedAt || 0) > BACKGROUND_ACTIVITY_DISMISS_TTL_MS;
    if (entry.signature === signature && expired) {
      revived = true;
    }
    return !expired;
  });
  if (revived) {
    saveDismissedBackgroundActivitySignatures();
  }
  return revived;
}

function backgroundActivityRecencyScore(entry) {
  const seenAt = entry && Number(entry.seenAt || 0);
  if (!seenAt) return 0;
  const ageMs = Math.max(0, Date.now() - seenAt);
  if (ageMs <= 5 * 60 * 1000) return 3;
  if (ageMs <= 30 * 60 * 1000) return 2;
  if (ageMs <= 2 * 60 * 60 * 1000) return 1;
  return 0;
}

function compareBackgroundActivityEntries(left, right) {
  const leftActionable = Boolean(left && left.action && left.action.label);
  const rightActionable = Boolean(right && right.action && right.action.label);
  if (leftActionable !== rightActionable) {
    return leftActionable ? -1 : 1;
  }
  const leftRecency = backgroundActivityRecencyScore(left);
  const rightRecency = backgroundActivityRecencyScore(right);
  if (leftRecency !== rightRecency) {
    return rightRecency - leftRecency;
  }
  const leftSeenAt = Number((left && left.seenAt) || 0);
  const rightSeenAt = Number((right && right.seenAt) || 0);
  return rightSeenAt - leftSeenAt;
}

function backgroundActivityIsStale(entry) {
  return (
    backgroundActivityRecencyScore(entry) === 0 &&
    !(entry && entry.action && entry.action.label)
  );
}

function backgroundActivityRevivedLabel(entry) {
  const revivedAt = entry && Number(entry.revivedAt || 0);
  if (!revivedAt) return '';
  if (Date.now() - revivedAt > 15 * 60 * 1000) return '';
  return 'active again';
}

function backgroundActivityRevivedReason(entry) {
  const revivedAt = entry && Number(entry.revivedAt || 0);
  if (!revivedAt) return '';
  if (Date.now() - revivedAt > 15 * 60 * 1000) return '';
  if (entry && entry.revivedReason === 'dismissal_expired') {
    return 'Returned after the earlier quiet dismissal expired.';
  }
  if (entry && entry.revivedReason === 'stale_repeat') {
    return 'Repeated after the earlier quiet activity went stale.';
  }
  return '';
}

function pushBackgroundActivity(entry) {
  if (!entry || !entry.message) return;
  const signature = backgroundActivitySignature(entry);
  const dismissedEntry = signature ? findDismissedBackgroundActivityEntry(signature) : null;
  if (dismissedEntry) {
    return;
  }
  const existingEntry = (state.backgroundActivity || []).find(function (activity) {
    return activity && activity.signature === signature;
  });
  const revivedFromStale = Boolean(existingEntry && backgroundActivityIsStale(existingEntry));
  const revivedFromDismissed = Boolean(signature && consumeExpiredDismissedBackgroundActivityEntry(signature));
  const revivedAt = revivedFromStale || revivedFromDismissed ? Date.now() : 0;
  const revivedReason = revivedFromDismissed
    ? 'dismissal_expired'
    : revivedFromStale
      ? 'stale_repeat'
      : '';
  const nextActivityId = makeClientOpaqueId();
  const nextEntry = existingEntry
    ? {
        ...existingEntry,
        id: nextActivityId,
        message: entry.message,
        tone: entry.tone || 'info',
        source: entry.source || existingEntry.source || '',
        action: entry.action || null,
        signature: signature,
        seenAt: Date.now(),
        revivedAt: revivedAt || Number(existingEntry.revivedAt || 0),
        revivedReason: revivedReason || existingEntry.revivedReason || '',
        repeatCount: Number(existingEntry.repeatCount || 1) + 1
      }
    : {
        id: nextActivityId,
        message: entry.message,
        tone: entry.tone || 'info',
        source: entry.source || '',
        action: entry.action || null,
        signature: signature,
        seenAt: Date.now(),
        revivedAt: revivedAt,
        revivedReason: revivedReason,
        repeatCount: 1
      };
  state.backgroundActivity = [nextEntry]
    .concat(
      (state.backgroundActivity || []).filter(function (activity) {
        return !activity || activity.signature !== signature;
      })
    )
    .sort(compareBackgroundActivityEntries)
    .slice(0, 5);
  renderBackgroundActivity();
}

function makeClientOpaqueId() {
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(12);
    globalThis.crypto.getRandomValues(bytes);
    return String(Date.now()) + ':' + Array.from(bytes, function (value) {
      return value.toString(16).padStart(2, '0');
    }).join('');
  }
  return String(Date.now()) + ':fallback';
}

function dismissBackgroundActivity(id) {
  if (!id) return;
  const dismissedEntry = (state.backgroundActivity || []).find(function (entry) {
    return entry && entry.id === id;
  });
  if (dismissedEntry && dismissedEntry.signature) {
    markBackgroundActivityDismissed(dismissedEntry.signature);
  }
  state.backgroundActivity = (state.backgroundActivity || []).filter(function (entry) {
    return entry && entry.id !== id;
  });
  renderBackgroundActivity();
}

function clearBackgroundActivity() {
  (state.backgroundActivity || []).forEach(function (entry) {
    if (entry && entry.signature) {
      markBackgroundActivityDismissed(entry.signature);
    }
  });
  state.backgroundActivity = [];
  renderBackgroundActivity();
}

function renderTaskStatusAction() {
  const button = $('task-status-action');
  if (!button) return;
  if (!state.taskStatusAction || !state.taskStatusAction.label) {
    button.hidden = true;
    button.disabled = true;
    button.textContent = 'Review setup';
    return;
  }
  button.hidden = false;
  button.disabled = false;
  button.textContent = state.taskStatusAction.label;
}

function renderBackgroundActivity() {
  const host = $('background-activity');
  if (!host) return;
  if (!state.backgroundActivity.length) {
    host.innerHTML = '';
    return;
  }
  host.className = 'background-activity';
  let staleStarted = false;
  host.innerHTML =
    '<div class="connection-actions"><button type="button" class="ghost" id="clear-background-activity">Clear quiet activity</button></div>' +
    state.backgroundActivity
    .map(function (entry, index) {
      const ageLabel = backgroundActivityAgeLabel(entry);
      const sourceKey = backgroundActivitySourceKey(entry);
      const sourceLabel = backgroundActivitySourceLabel(entry);
      const absoluteLabel = backgroundActivityAbsoluteLabel(entry);
      const revivedLabel = backgroundActivityRevivedLabel(entry);
      const revivedReason = backgroundActivityRevivedReason(entry);
      const isStale = backgroundActivityIsStale(entry);
      const staleDivider = isStale && !staleStarted
        ? '<div class="background-activity-separator">Earlier quiet activity</div>'
        : '';
      if (isStale) {
        staleStarted = true;
      }
      return '' +
        staleDivider +
        '<div class="background-activity-card ' +
          [
            entry.tone === 'error' ? 'is-error' : '',
            isStale ? 'is-stale' : ''
          ].filter(Boolean).join(' ') +
        '">' +
          '<div class="pill-row">' +
            '<span class="pill">' + escapeHtml(entry.tone === 'error' ? 'attention' : 'background') + '</span>' +
            (sourceLabel
              ? '<span class="pill source ' + escapeHtml(sourceKey) + '">' + escapeHtml(sourceLabel) + '</span>'
              : '') +
            (entry.repeatCount && entry.repeatCount > 1
              ? '<span class="pill">x' + escapeHtml(String(entry.repeatCount)) + '</span>'
              : '') +
            (revivedLabel
              ? '<span class="pill">' + escapeHtml(revivedLabel) + '</span>'
              : '') +
            (ageLabel
              ? '<span class="pill"' +
                  (absoluteLabel ? ' title="' + escapeHtml(absoluteLabel) + '"' : '') +
                '>' + escapeHtml(ageLabel) + '</span>'
              : '') +
          '</div>' +
          '<p>' + escapeHtml(entry.message) + '</p>' +
          (revivedReason
            ? '<p class="background-activity-note">' + escapeHtml(revivedReason) + '</p>'
            : '') +
          '<div class="connection-actions">' +
            (
              entry.action && entry.action.label
                ? '<button type="button" class="ghost" data-activity-index="' + index + '">' +
                    escapeHtml(entry.action.label) +
                  '</button>'
                : ''
            ) +
            '<button type="button" class="ghost" data-activity-dismiss-id="' + escapeHtml(entry.id) + '">Dismiss</button>' +
          '</div>' +
        '</div>';
    })
    .join('');
  const clearButton = $('clear-background-activity');
  if (clearButton) {
    clearButton.addEventListener('click', function () {
      clearBackgroundActivity();
    });
  }
  host.querySelectorAll('[data-activity-index]').forEach(function (button) {
    button.addEventListener('click', function () {
      const index = Number(button.getAttribute('data-activity-index'));
      const entry = state.backgroundActivity[index];
      if (!entry || !entry.action) return;
      runTaskStatusAction(entry.action).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not open this background activity.', 'error');
      });
    });
  });
  host.querySelectorAll('[data-activity-dismiss-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      dismissBackgroundActivity(button.getAttribute('data-activity-dismiss-id'));
    });
  });
}

function saveConnection() {
  localStorage.setItem(STORAGE_KEYS.companyId, state.companyId);
  localStorage.setItem(STORAGE_KEYS.workspaceId, state.workspaceId);
  localStorage.setItem(STORAGE_KEYS.ownerEmail, state.ownerEmail);
}

function sanitizeInstallerOrigin(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') return '';
  const trimmed = rawValue.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    const host = String(url.hostname || '').toLowerCase();
    const isLoopbackHost =
      host === '127.0.0.1' ||
      host === 'localhost' ||
      host === '::1' ||
      host === '[::1]';
    if (!isLoopbackHost) return '';
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    return url.origin;
  } catch {
    return '';
  }
}

function readInstallerHandoffPrefill() {
  try {
    const params = readInstallerHandoffParams();
    const companyId = String(params.get('companyId') || '').trim();
    const workspaceId = String(params.get('workspaceId') || '').trim();
    const ownerEmail = String(params.get('ownerEmail') || '').trim();
    const handoffToken = String(params.get('handoffToken') || '').trim();
    const installerOrigin = sanitizeInstallerOrigin(String(params.get('installerOrigin') || ''));
    const installerConfirmationToken = String(params.get('installerConfirmationToken') || '').trim();
    const installerHandoff = params.get('installerHandoff') === '1';
    if (!companyId && !workspaceId && !ownerEmail && !handoffToken && !installerOrigin && !installerConfirmationToken && !installerHandoff) {
      return null;
    }
    return {
      companyId: companyId,
      workspaceId: workspaceId,
      ownerEmail: ownerEmail,
      handoffToken: handoffToken,
      installerOrigin: installerOrigin,
      installerConfirmationToken: installerConfirmationToken,
      installerHandoff: installerHandoff
    };
  } catch {
    return null;
  }
}

function readInstallerHandoffParams() {
  const params = new URLSearchParams(window.location.search || '');
  const hashParams = new URLSearchParams(String(window.location.hash || '').replace(/^#/, ''));
  hashParams.forEach(function (value, key) {
    params.set(key, value);
  });
  return params;
}

function clearInstallerHandoffUrlParams(keys) {
  try {
    const url = new URL(window.location.href);
    keys.forEach(function (key) {
      url.searchParams.delete(key);
    });
    const hashParams = new URLSearchParams(String(url.hash || '').replace(/^#/, ''));
    keys.forEach(function (key) {
      hashParams.delete(key);
    });
    const nextHash = hashParams.toString();
    url.hash = nextHash ? '#' + nextHash : '';
    if (window.history && window.history.replaceState) {
      window.history.replaceState({}, document.title, url.toString());
    }
  } catch {
    // Best-effort cleanup.
  }
}

function clearInstallerHandoffPrefillToken() {
  if (state.handoffPrefill) {
    state.handoffPrefill.handoffToken = '';
  }
  clearInstallerHandoffUrlParams(['handoffToken']);
}

function clearInstallerHandoffPrefill() {
  clearInstallerHandoffPrefillToken();
  state.handoffPrefill = null;
  clearInstallerHandoffUrlParams([
    'companyId',
    'workspaceId',
    'ownerEmail',
    'handoffToken',
    'installerOrigin',
    'installerConfirmationToken',
    'installerHandoff'
  ]);
}

function resetLoadedWorkspaceState() {
  clearSetupProgressRefresh();
  clearStarterSkillInstallOutcomeRefresh();
  clearEngineStateRefresh();
  clearFrontierProgressRefresh();
  state.setupDispatching = false;
  state.taskStatusAction = null;
  state.backgroundActivity = [];
  state.dismissedBackgroundActivitySignatures = [];
  state.setupProgressRefreshLoading = false;
  state.skillInstallRefreshLoading = false;
  state.engineStateRefreshLoading = false;
  state.frontierProgressRefreshLoading = false;
  state.whoami = null;
  state.bootstrap = null;
  state.companyPolicy = null;
  state.guidance = null;
  state.setupProgress = null;
  state.skillInstallations = [];
  state.discoveredProjects = [];
  state.channels = [];
  state.channelsLoading = false;
  state.channelIdOverride = '';
  state.discoveryPaging = { hasMore: false, loading: false, limit: BOOTSTRAP_DISCOVERY_LIMIT };
  state.frontiers = [];
  state.frontierCoverage = [];
  state.selectedFrontierId = '';
  state.selectedFrontierShardId = '';
  state.frontierSnapshot = null;
  state.frontierMemory = [];
  state.workflowMemory = [];
  state.frontiersLoading = false;
  state.frontierSnapshotLoading = false;
  state.frontierMemoryLoading = false;
  state.frontierMemoryError = '';
  state.workflowMemoryLoading = false;
  state.workflowMemoryError = '';
  state.workflowMemoryScope = 'workspace';
  state.workflowMemoryCategory = 'all';
  state.workflowMemoryFilter = 'all';
  state.workflowMemoryStatus = 'all';
  state.workflowMemoryRange = 'all';
  state.workflowMemoryTaskId = '';
  state.workflowMemoryRelationshipId = '';
  state.workflowMemoryFocusLabel = '';
  state.workflowMemoryQuery = '';
  state.workflowMemoryExpandedNodeId = '';
  state.workflowMemoryPaging = { hasMore: false, loading: false, nextCursor: '' };
  state.workflowMemoryTotalMatching = 0;
  state.frontierActionLoading = false;
  state.channelMessages = [];
  state.messagePaging = { hasMore: false, loading: false };
  state.recentTasks = [];
  state.taskPaging = { hasMore: false, loading: false };
  resetChannelScopedState();
}

async function clearConnectionState() {
  resetLoadedWorkspaceState();
  if (state.sessionMode === 'cookie' && state.companyId && state.workspaceId) {
    try {
      await fetch('/auth/logout', {
        method: 'POST',
        credentials: 'same-origin'
      });
    } catch {
      // Best-effort logout.
    }
  }
  state.companyId = '';
  state.workspaceId = '';
  state.ownerEmail = '';
  state.apiKey = '';
  state.sessionMode = 'none';
  state.handoffPrefill = null;
  state.dismissedBackgroundActivitySignatures = [];
  localStorage.removeItem(STORAGE_KEYS.companyId);
  localStorage.removeItem(STORAGE_KEYS.workspaceId);
  localStorage.removeItem(STORAGE_KEYS.ownerEmail);
  $('company-id').value = '';
  $('workspace-id').value = '';
  $('owner-email').value = '';
  $('owner-password').value = '';
  $('api-key').value = '';
  clearInstallerHandoffPrefill();
  render();
  setStatus('Connection cleared.', 'info');
}

function loadConnectionFromStorage() {
  state.companyId = localStorage.getItem(STORAGE_KEYS.companyId) || '';
  state.workspaceId = localStorage.getItem(STORAGE_KEYS.workspaceId) || '';
  state.ownerEmail = localStorage.getItem(STORAGE_KEYS.ownerEmail) || '';
  state.apiKey = '';
  state.handoffPrefill = readInstallerHandoffPrefill();
  if (state.handoffPrefill && state.handoffPrefill.companyId) {
    state.companyId = state.handoffPrefill.companyId;
  }
  if (state.handoffPrefill && state.handoffPrefill.workspaceId) {
    state.workspaceId = state.handoffPrefill.workspaceId;
  }
  if (state.handoffPrefill && state.handoffPrefill.ownerEmail) {
    state.ownerEmail = state.handoffPrefill.ownerEmail;
  }
  loadDismissedBackgroundActivitySignatures();
  $('company-id').value = state.companyId;
  $('workspace-id').value = state.workspaceId;
  $('owner-email').value = state.ownerEmail;
  $('owner-password').value = '';
  $('api-key').value = '';
}

function hasActiveAuth() {
  return Boolean(state.apiKey || state.sessionMode === 'cookie');
}

function activeChannelId() {
  return state.bootstrap && state.bootstrap.channel ? state.bootstrap.channel.channelId : '';
}

function activeProjectId() {
  return state.bootstrap && state.bootstrap.project ? state.bootstrap.project.projectId : '';
}

function activeRootChannelId() {
  const channel = state.bootstrap && state.bootstrap.channel ? state.bootstrap.channel : null;
  if (!channel) return '';
  return channel.parentChannelId || channel.channelId;
}

function currentChannelName() {
  return state.bootstrap && state.bootstrap.channel && state.bootstrap.channel.name
    ? state.bootstrap.channel.name
    : 'General';
}

function currentChannelStatusLabel() {
  return state.bootstrap && state.bootstrap.channel && state.bootstrap.channel.name
    ? 'the ' + state.bootstrap.channel.name + ' workstream'
    : 'General';
}

function currentChannelConnectionLabel() {
  return state.bootstrap && state.bootstrap.channel && state.bootstrap.channel.name
    ? 'in the ' + state.bootstrap.channel.name + ' workstream'
    : 'in General';
}

function activeChannelIsRoot() {
  return Boolean(state.bootstrap && state.bootstrap.channel && !state.bootstrap.channel.parentChannelId);
}

function bootstrapPath(options) {
  const params = [
    'workspaceId=' + encodeURIComponent(state.workspaceId),
    'limit=' + encodeURIComponent(String(BOOTSTRAP_MESSAGE_LIMIT)),
    'discoveryLimit=' + encodeURIComponent(String(BOOTSTRAP_DISCOVERY_LIMIT)),
    'taskLimit=' + encodeURIComponent(String(BOOTSTRAP_TASK_LIMIT))
  ];
  if (state.channelIdOverride) {
    params.push('channelId=' + encodeURIComponent(state.channelIdOverride));
  }
  if (options && options.includeHistory === false) {
    params.push('includeHistory=0');
  }
  return (
    '/companies/' +
    encodeURIComponent(state.companyId) +
    '/chat/bootstrap?' +
    params.join('&')
  );
}

function guidancePath() {
  const params = [
    'workspaceId=' + encodeURIComponent(state.workspaceId),
    'discoveryLimit=' + encodeURIComponent(String(state.discoveryPaging.limit || BOOTSTRAP_DISCOVERY_LIMIT))
  ];
  if (state.channelIdOverride) {
    params.push('channelId=' + encodeURIComponent(state.channelIdOverride));
  }
  return (
    '/companies/' +
    encodeURIComponent(state.companyId) +
    '/chat/guidance?' +
    params.join('&')
  );
}

function setupPath() {
  return (
    '/companies/' +
    encodeURIComponent(state.companyId) +
    '/setup?workspaceId=' +
    encodeURIComponent(state.workspaceId)
  );
}

function policyPath() {
  return (
    '/companies/' +
    encodeURIComponent(state.companyId) +
    '/policy'
  );
}

function frontiersPath() {
  return (
    '/companies/' +
    encodeURIComponent(state.companyId) +
    '/frontiers?workspaceId=' +
    encodeURIComponent(state.workspaceId)
  );
}

function frontierDetailPath(frontierId) {
  return (
    '/companies/' +
    encodeURIComponent(state.companyId) +
    '/frontiers/' +
    encodeURIComponent(frontierId)
  );
}

function installerFlavorToKind(installerFlavor) {
  return installerFlavor === 'claude' ? 'claude_code' : 'codex';
}

function operatingModeForEngine(engine) {
  return engine && engine.status === 'connected'
    ? 'primary_engine'
    : 'local_fallback';
}

function inferWorkerBackend(task) {
  if (task && task.result && task.result.operatingMode === 'local_fallback') {
    return 'local_model';
  }
  const bootstrap = state.bootstrap || {};
  const primaryEngine = bootstrap.primaryEngine || null;
  if (primaryEngine && primaryEngine.kind === 'claude_code') return 'claude_code';
  if (primaryEngine && primaryEngine.kind === 'codex') return 'codex';
  if (task && task.plan && task.plan.lane === 'local_model') return 'local_model';
  return bootstrap.workerSession && bootstrap.workerSession.backend ? bootstrap.workerSession.backend : 'local_model';
}

function taskSummary(task) {
  if (task && task.result && task.result.summary) return task.result.summary;
  if (task && task.request && task.request.input && task.request.input.text) return task.request.input.text;
  return 'Task update recorded.';
}

function setupTaskRelationClass(relation) {
  if (relation === 'blocking') return 'pill warn';
  if (relation === 'active') return 'pill success';
  return 'pill';
}

function setupTaskRelationLabel(relation) {
  if (relation === 'blocking') return 'blocking';
  if (relation === 'active') return 'active';
  return 'history';
}

function setupSummaryCardClass(status) {
  const classes = ['task-card', 'setup-summary'];
  if (status === 'failed') {
    classes.push('is-failed');
  } else if (status === 'paused') {
    classes.push('is-paused');
  }
  return classes.join(' ');
}

function setupStepCardClass(step) {
  const classes = ['task-card', 'setup-step'];
  if (!step) {
    return classes.join(' ');
  }
  if (step.actionable) {
    classes.push('is-actionable');
  }
  if (step.needsFounderAttention) {
    classes.push('needs-attention');
  }
  if (step.autoRetryEligible && step.retryCount) {
    classes.push('is-retrying');
  }
  if (step.status === 'completed') {
    classes.push('is-complete');
  }
  return classes.join(' ');
}

function setupAutoRetryLabel(step) {
  const remaining = Number(step && step.autoRetryRemaining) || 0;
  if (remaining <= 0) {
    return 'ChipOS will not auto-retry this step again.';
  }
  return 'ChipOS will retry this automatically. ' + remaining + ' retry ' + (remaining === 1 ? 'attempt remains.' : 'attempts remain.');
}

function setupRetryHistoryLabel(step) {
  const retryCount = Number(step && step.retryCount) || 0;
  if (retryCount <= 0) return '';
  if (step && step.status === 'completed') {
    return 'Recovered after ' + retryCount + ' retry ' + (retryCount === 1 ? 'attempt.' : 'attempts.');
  }
  return 'Retry attempts used: ' + retryCount + '.';
}

function setupLocalLifecycleLabel(step) {
  const kind = String(step && step.kind ? step.kind : '');
  if (!['install_local_runtime', 'install_local_small_model', 'install_local_strong_model'].includes(kind)) {
    return '';
  }
  return Number(step && step.retryCount) > 0 ? 'local path recovery' : 'first local bring-up';
}

function setupLocalStepLabel(stepOrKind) {
  const kind = typeof stepOrKind === 'string'
    ? String(stepOrKind || '')
    : String(stepOrKind && stepOrKind.kind ? stepOrKind.kind : '');
  if (kind === 'install_local_runtime') return 'Local runtime';
  if (kind === 'install_local_small_model') return 'Local fast';
  if (kind === 'install_local_strong_model') return 'Local strong';
  return '';
}

function setupLocalFocusMessage(kind, mode) {
  const label = setupLocalStepLabel(kind);
  if (!label) {
    return mode === 'repair'
      ? 'Local recovery details are ready below.'
      : 'Local setup details are ready below.';
  }
  if (mode === 'repair') {
    return label + ' recovery details are ready below.';
  }
  if (kind === 'install_local_runtime') {
    return label + ' details are ready below so ChipOS can finish the first local bring-up.';
  }
  if (kind === 'install_local_small_model') {
    return label + ' bring-up details are ready below so prefer-local execution can come online.';
  }
  return label + ' bring-up details are ready below so the stronger private lane can come online.';
}

function setupLocalCompletionMessage(step) {
  const label = setupLocalStepLabel(step);
  const lifecycle = setupLocalLifecycleLabel(step);
  if (!label || !lifecycle) return '';
  return lifecycle === 'local path recovery'
    ? 'ChipOS completed local path recovery for ' + label + '.'
    : 'ChipOS completed the first local bring-up for ' + label + '.';
}

function setupLocalAttentionMessage(step) {
  const label = setupLocalStepLabel(step);
  const lifecycle = setupLocalLifecycleLabel(step);
  if (!label || !lifecycle) return '';
  return lifecycle === 'local path recovery'
    ? 'ChipOS needs your attention before ' + label + ' can continue local path recovery.'
    : 'ChipOS needs your attention before ' + label + ' can finish its first local bring-up.';
}

function setupStageLabel(stage) {
  if (stage === 'bootstrap_core') return 'bootstrap core';
  if (stage === 'self_expansion') return 'self expansion';
  return 'setup';
}

function setupStagePillClass(stage) {
  if (stage === 'self_expansion') return 'pill source starter-skill-install';
  return 'pill source setup-progress';
}

function setupBoundaryLabel(snapshot) {
  const stageSummary = snapshot && snapshot.stageSummary ? snapshot.stageSummary : null;
  const currentStage = stageSummary && stageSummary.currentStage ? stageSummary.currentStage : '';
  if (snapshot && snapshot.plan && snapshot.plan.status === 'completed') {
    return 'Deterministic bootstrap and governed self-expansion are complete for this workspace.';
  }
  if (currentStage === 'bootstrap_core') {
    return 'The installer delivered the deterministic base. ChipOS is finishing bootstrap-core checks and hardening inside the app.';
  }
  if (currentStage === 'self_expansion') {
    return 'ChipOS is now extending itself inside the governed app instead of relying on hidden installer work.';
  }
  return 'ChipOS keeps bootstrap and self-expansion visible here instead of hiding product work inside the installer.';
}

function renderStarterSkillInstallAction(skill) {
  const installation = findOfficialSkillInstallation(skill.packageId);
  if (!installation) {
    return '<button type="button" class="ghost" data-starter-skill-package="' + escapeHtml(skill.packageId) + '" data-starter-skill-title="' + escapeHtml(skill.title) + '">Install skill</button>';
  }
  if (installation.status === 'installed') {
    return '<span class="pill success">installed</span>';
  }
  if (installation.status === 'installing') {
    return '<span class="pill">installing</span>';
  }
  if (installation.status === 'pending_approval') {
    return '<span class="pill">approved</span>';
  }
  return '<button type="button" class="ghost" data-starter-skill-package="' + escapeHtml(skill.packageId) + '" data-starter-skill-title="' + escapeHtml(skill.title) + '">Retry safely</button>';
}

function renderStarterSkillInstallStatus(skill) {
  const installation = findOfficialSkillInstallation(skill.packageId);
  if (!installation) return '';
  if (installation.status === 'installed') {
    return '<div class="setup-note"><strong>Install status:</strong> ChipOS installed this starter skill successfully.</div>';
  }
  if (installation.status === 'installing') {
    return '<div class="setup-note setup-note--retry"><strong>Install status:</strong> ChipOS is installing this starter skill in the background now.</div>';
  }
  if (installation.status === 'pending_approval') {
    return '<div class="setup-note"><strong>Install status:</strong> This starter skill is approved and waiting for the install runner.</div>';
  }
  if (installation.status === 'failed') {
    return '<div class="setup-note setup-note--attention"><strong>Install failed:</strong> ' +
      escapeHtml(installation.failureReason || 'ChipOS could not install this starter skill yet.') +
    '</div>';
  }
  if (installation.status === 'disabled') {
    return '<div class="setup-note"><strong>Install status:</strong> This starter skill is currently disabled.</div>';
  }
  return '';
}

function renderStarterSkillHistoryAction(skill) {
  const installation = findOfficialSkillInstallation(skill.packageId);
  if (!installation) return '';
  return '<button type="button" class="ghost" data-starter-skill-history-installation-id="' + escapeHtml(installation.installationId) + '"' +
    ' data-starter-skill-history-package-id="' + escapeHtml(skill.packageId) + '"' +
    ' data-starter-skill-history-title="' + escapeHtml(skill.title) + '"' +
  '>Related history</button>';
}

function renderSetupArtifacts(step) {
  if (!step || !step.artifacts) return '';
  const parts = [];
  const artifacts = step.artifacts;
  const copy = readinessUiCopy((state.bootstrap && state.bootstrap.preferredLanguage) || 'en');

  if (Array.isArray(artifacts.discoveredProjects) && artifacts.discoveredProjects.length) {
    const items = artifacts.discoveredProjects.slice(0, 3).map(function (project) {
      return '<div class="setup-artifact-item"><strong>' +
        escapeHtml(project.label || project.rootPath) +
        '</strong><br>' +
        escapeHtml(project.rootPath) +
      '</div>';
    });
    parts.push(
      '<div class="setup-note"><strong>Discovered projects:</strong></div>' +
      '<div class="setup-artifact-list">' + items.join('') + '</div>'
    );
  }

  if (Array.isArray(artifacts.starterSkills) && artifacts.starterSkills.length) {
    const items = artifacts.starterSkills.slice(0, 3).map(function (skill) {
      return '<div class="setup-artifact-item" data-starter-skill-card-id="' + escapeHtml(skill.packageId) + '"><strong>' +
        escapeHtml(skill.title) +
        '</strong><br>' +
        escapeHtml(skill.summary) +
        '<div class="connection-actions">' +
          renderStarterSkillInstallAction(skill) +
          renderStarterSkillHistoryAction(skill) +
        '</div>' +
        renderStarterSkillInstallStatus(skill) +
      '</div>';
    });
    parts.push(
      '<div class="setup-note"><strong>Starter skills:</strong></div>' +
      '<div class="setup-artifact-list">' + items.join('') + '</div>'
    );
  }

  if (artifacts.healthChecks) {
    const checks = artifacts.healthChecks;
    parts.push(
      '<div class="setup-note"><strong>Environment checks:</strong> ' +
        escapeHtml(
          [
            checks.gitAvailable ? 'Git ready' : 'Git missing',
            'local runtime ' + setupLocalStatusLabel(checks.localRuntimeStatus),
            'local fast ' + setupLocalStatusLabel(checks.localSmallModelStatus),
            'local strong ' + setupLocalStatusLabel(checks.localStrongModelStatus),
            'Node ' + (checks.nodeVersion || 'unknown') + ' on ' + (checks.platform || 'unknown') + '/' + (checks.arch || 'unknown')
          ].join(', ')
        ) +
      '</div>'
    );
  }

  if (artifacts.localRuntimeProbe) {
    const probe = artifacts.localRuntimeProbe;
    parts.push(
      '<div class="setup-note"><strong>Local runtime probe:</strong> ' +
        escapeHtml(
          [
            probe.vendor,
            probe.commandAvailable ? 'command available' : 'command missing',
            probe.runtimeReachable ? 'runtime reachable' : 'runtime not reachable',
            probe.providerPathReady ? 'provider path active' : 'provider path inactive',
            probe.installedModels.length
              ? 'installed models: ' + probe.installedModels.slice(0, 3).join(', ')
              : 'installed models: none',
            probe.autoInstallAttempted ? 'auto-install attempted' : 'no auto-install',
          ].join(', ')
        ) +
      '</div>' +
      '<div class="setup-note">' + escapeHtml(probe.detail) + '</div>'
    );
  }

  if (artifacts.localModelProbe) {
    const probe = artifacts.localModelProbe;
    parts.push(
      '<div class="setup-note"><strong>Local model probe:</strong> ' +
        escapeHtml(
          [
            probe.kind === 'local_strong' ? 'local strong' : 'local fast',
            probe.configuredModel ? 'configured: ' + probe.configuredModel : 'configured: none',
            probe.runtimeReachable ? 'runtime reachable' : 'runtime not reachable',
            probe.providerPathReady ? 'provider path active' : 'provider path inactive',
            probe.installed ? 'installed locally' : 'not installed locally',
            probe.autoInstallAttempted ? 'auto-download attempted' : 'no auto-download',
          ].join(', ')
        ) +
      '</div>' +
      '<div class="setup-note">' + escapeHtml(probe.detail) + '</div>'
    );
  }

  if (artifacts.primaryEngineProbe) {
    const probe = artifacts.primaryEngineProbe;
    parts.push(
      '<div class="setup-note"><strong>' + escapeHtml(copy.primaryEngineLabel) + ' probe:</strong> ' +
        escapeHtml(
          [
            probe.installerFlavor,
            probe.kind,
            probe.connectionStatus,
            probe.authMode === 'api_key' ? 'API key' : 'account login',
            probe.accountLabel ? 'account: ' + probe.accountLabel : 'account: none saved',
            probe.lastCheckedAt ? 'last checked: ' + probe.lastCheckedAt : 'last checked: never',
          ].join(', ')
        ) +
      '</div>' +
      '<div class="' + escapeHtml(probe.verificationStatus === 'connected' ? 'setup-note' : 'setup-note setup-note--attention') + '">' +
        escapeHtml(probe.summary) +
      '</div>' +
      '<div class="setup-note">' + escapeHtml(probe.detail) + '</div>' +
      '<div class="setup-note"><strong>' + escapeHtml(copy.ownerActionLabel) + ':</strong> ' + escapeHtml(probe.ownerAction) + '</div>'
    );
  }

  return parts.join('');
}

function frontierValidationClass(validationStatus) {
  if (validationStatus === 'validated') return 'pill success';
  if (validationStatus === 'validated_with_issues' || validationStatus === 'heuristic_fallback') return 'pill warn';
  return 'pill';
}

function frontierValidationLabel(validationStatus) {
  if (validationStatus === 'validated') return 'validated';
  if (validationStatus === 'validated_with_issues') return 'review issues';
  if (validationStatus === 'heuristic_fallback') return 'heuristic';
  return 'unvalidated';
}

function compareFrontiers(left, right) {
  return String(right && right.updatedAt ? right.updatedAt : '').localeCompare(String(left && left.updatedAt ? left.updatedAt : ''));
}

function upsertKnownFrontier(frontier) {
  if (!frontier || !frontier.frontierId) return;
  state.frontiers = state.frontiers
    .filter(function (entry) {
      return entry.frontierId !== frontier.frontierId;
    })
    .concat([frontier])
    .sort(compareFrontiers);
}

function upsertKnownFrontierCoverage(coverage) {
  if (!coverage || !coverage.frontierId) return;
  state.frontierCoverage = state.frontierCoverage
    .filter(function (entry) {
      return entry.frontierId !== coverage.frontierId;
    })
    .concat([coverage])
    .sort(function (left, right) {
      return String(right && right.updatedAt ? right.updatedAt : '').localeCompare(String(left && left.updatedAt ? left.updatedAt : ''));
    });
}

function frontierCoverageEntry(frontierId) {
  return (state.frontierCoverage || []).find(function (entry) {
    return entry && entry.frontierId === frontierId;
  }) || null;
}

function frontierReviewableShard(shard) {
  return Boolean(shard && (shard.status === 'failed' || (shard.status === 'merged' && shard.validationStatus && shard.validationStatus !== 'validated')));
}

function frontierNeedsFounderReview(shard) {
  return frontierReviewableShard(shard) && shard.reviewDecision !== 'safe_to_continue';
}

function frontierReviewGateShard(snapshot) {
  return (snapshot && Array.isArray(snapshot.shards) ? snapshot.shards : []).find(function (shard) {
    return frontierNeedsFounderReview(shard);
  }) || null;
}

function frontierReviewDecisionClass(reviewDecision) {
  if (reviewDecision === 'safe_to_continue') return 'pill success';
  if (reviewDecision === 'manual_follow_up') return 'pill warn';
  return 'pill';
}

function frontierReviewDecisionLabel(reviewDecision) {
  if (reviewDecision === 'safe_to_continue') return 'safe to continue';
  if (reviewDecision === 'manual_follow_up') return 'needs follow-up';
  return 'untriaged';
}

function frontierReviewPrompt(reviewDecision, shard) {
  const current = shard && shard.reviewNote ? String(shard.reviewNote) : '';
  const message =
    reviewDecision === 'safe_to_continue'
      ? 'Why is this shard safe to continue past?'
      : 'What follow-up does this shard still need?';
  const value = window.prompt(message, current);
  if (value === null) return null;
  return String(value || '').trim();
}

function frontierAttentionRank(shard) {
  if (!shard) return 10;
  if (shard.status === 'completed') return 0;
  if (frontierNeedsFounderReview(shard) && shard.status === 'failed') return 1;
  if (frontierNeedsFounderReview(shard)) return 2;
  if (shard.status === 'failed') return 3;
  if (shard.status === 'dispatched') return 3;
  if (shard.status === 'pending') return 4;
  return 5;
}

function compareFrontierShards(left, right) {
  const rankDiff = frontierAttentionRank(left) - frontierAttentionRank(right);
  if (rankDiff) return rankDiff;
  const updatedDiff = String(right && right.updatedAt ? right.updatedAt : '').localeCompare(String(left && left.updatedAt ? left.updatedAt : ''));
  if (updatedDiff) return updatedDiff;
  return Number(left && left.order ? left.order : 0) - Number(right && right.order ? right.order : 0);
}

function frontierDisplayShards(snapshot) {
  return (snapshot && Array.isArray(snapshot.shards) ? snapshot.shards.slice() : [])
    .sort(compareFrontierShards)
    .slice(0, 5);
}

function frontierPendingMergeShard(snapshot) {
  return (snapshot && Array.isArray(snapshot.shards) ? snapshot.shards : []).find(function (shard) {
    return shard && shard.status === 'completed';
  }) || null;
}

function frontierSummaryAction(snapshot) {
  if (!snapshot || !snapshot.frontier) return null;
  const failedShard = (snapshot.shards || []).find(function (shard) {
    return shard && shard.status === 'failed';
  }) || null;
  if (failedShard) {
    return {
      kind: 'retry',
      label: 'Retry shard',
      shardId: failedShard.shardId
    };
  }
  const pendingMerge = frontierPendingMergeShard(snapshot);
  if (pendingMerge) {
    if (!pendingMerge.validationStatus) {
      return {
        kind: 'validate',
        label: 'Validate shard',
        shardId: pendingMerge.shardId
      };
    }
    return {
      kind: 'merge',
      label: pendingMerge.validationStatus === 'validated' ? 'Merge shard' : 'Merge with caution',
      shardId: pendingMerge.shardId
    };
  }
  const reviewGateShard = frontierReviewGateShard(snapshot);
  if (reviewGateShard) {
    return {
      kind: 'review',
      label: reviewGateShard.reviewDecision === 'manual_follow_up' ? 'Follow up shard' : 'Review shard',
      shardId: reviewGateShard.shardId
    };
  }
  if (
    snapshot.frontier.status !== 'paused' &&
    snapshot.nextShard &&
    snapshot.analytics &&
    !snapshot.analytics.activeShards &&
    !snapshot.analytics.readyToMergeShards
  ) {
    return {
      kind: 'dispatch',
      label: 'Run next shard'
    };
  }
  return null;
}

function frontierShardPrimaryAction(shard) {
  if (!shard) return null;
  if (shard.status === 'failed') {
    return {
      kind: 'retry',
      label: 'Retry shard'
    };
  }
  if (shard.status === 'completed') {
    if (!shard.validationStatus) {
      return {
        kind: 'validate',
        label: 'Validate shard'
      };
    }
    return {
      kind: 'merge',
      label: shard.validationStatus === 'validated' ? 'Merge shard' : 'Merge with caution'
    };
  }
  if (shard.lastTaskId) {
    return {
      kind: 'inspect_task',
      label: 'Inspect task'
    };
  }
  return null;
}

function frontierRecordClass(status) {
  if (status === 'accepted') return 'pill success';
  if (status === 'duplicate') return 'pill';
  if (status === 'rejected') return 'pill warn';
  return 'pill';
}

function frontierPreferredReviewShardId(snapshot, preferredShardId) {
  const shards = snapshot && Array.isArray(snapshot.shards) ? snapshot.shards : [];
  if (!shards.length) return '';
  if (
    preferredShardId &&
    shards.some(function (shard) {
      return shard && shard.shardId === preferredShardId;
    })
  ) {
    return preferredShardId;
  }
  const gatedShard = frontierReviewGateShard(snapshot);
  if (gatedShard) return gatedShard.shardId;
  const structuredShard = shards.find(function (shard) {
    return shard && shard.structuredResult && Array.isArray(shard.structuredResult.records) && shard.structuredResult.records.length;
  });
  if (structuredShard) return structuredShard.shardId;
  const reviewedShard = shards.find(function (shard) {
    return shard && (shard.validationStatus || (shard.mergeIssues && shard.mergeIssues.length));
  });
  if (reviewedShard) return reviewedShard.shardId;
  const completedShard = shards.find(function (shard) {
    return shard && shard.status === 'completed';
  });
  if (completedShard) return completedShard.shardId;
  return shards[0] && shards[0].shardId ? shards[0].shardId : '';
}

function frontierMemoryDecision(node) {
  const tags = node && Array.isArray(node.tags) ? node.tags : [];
  if (tags.includes('manual_follow_up')) return 'manual_follow_up';
  if (tags.includes('safe_to_continue')) return 'safe_to_continue';
  return '';
}

function frontierMemoryDecisionClass(node) {
  const decision = frontierMemoryDecision(node);
  if (decision === 'manual_follow_up') return 'pill warn';
  if (decision === 'safe_to_continue') return 'pill success';
  return 'pill';
}

function frontierMemoryDecisionLabel(node) {
  const decision = frontierMemoryDecision(node);
  if (decision === 'manual_follow_up') return 'needs follow-up';
  if (decision === 'safe_to_continue') return 'safe to continue';
  return workflowMemoryCategoryLabel(node) + ' note';
}

function engineMemoryStatus(node) {
  const tags = Array.isArray(node && node.tags) ? node.tags : [];
  if (tags.includes('disconnected')) return 'disconnected';
  if (tags.includes('degraded')) return 'degraded';
  if (tags.includes('installing')) return 'installing';
  if (tags.includes('connected')) return 'connected';
  return '';
}

function engineMemoryKind(node) {
  const tags = Array.isArray(node && node.tags) ? node.tags : [];
  if (tags.includes('local_small')) return 'local_small';
  if (tags.includes('local_strong')) return 'local_strong';
  if (tags.includes('primary_engine')) return 'primary_engine';
  if (tags.includes('codex') || tags.includes('claude')) return 'primary_engine';
  return '';
}

function engineMemoryLifecycle(node) {
  const tags = Array.isArray(node && node.tags) ? node.tags : [];
  if (tags.includes('recovery')) return 'recovery';
  if (tags.includes('bringup')) return 'bringup';
  return '';
}

function engineMemoryStatusClass(node) {
  const status = engineMemoryStatus(node);
  if (status === 'connected') return 'pill success';
  if (status === 'disconnected' || status === 'degraded') return 'pill warn';
  if (status === 'installing') return 'pill';
  return 'pill';
}

function engineMemoryStatusLabel(node) {
  const status = engineMemoryStatus(node);
  if (!status) return 'engine note';
  return status;
}

function engineMemoryInstallerFlavor(node) {
  const tags = Array.isArray(node && node.tags) ? node.tags : [];
  if (tags.includes('codex')) return 'codex';
  if (tags.includes('claude')) return 'claude';
  return '';
}

function engineMemoryAuthMode(node) {
  const tags = Array.isArray(node && node.tags) ? node.tags : [];
  if (tags.includes('api_key')) return 'api_key';
  if (tags.includes('account_login')) return 'account_login';
  return '';
}

function engineMemoryContextLabel(node) {
  const engineKind = engineMemoryKind(node);
  if (engineKind === 'local_small') return 'Local fast model path';
  if (engineKind === 'local_strong') return 'Local strong model path';
  const flavor = engineMemoryInstallerFlavor(node);
  const authMode = engineMemoryAuthMode(node);
  const flavorLabel = flavor ? flavor.charAt(0).toUpperCase() + flavor.slice(1) : 'Unknown engine';
  const authLabel =
    authMode === 'api_key'
      ? 'API-key access'
      : authMode === 'account_login'
        ? 'subscription gateway'
        : 'unknown access path';
  return flavorLabel + ' via ' + authLabel;
}

function engineMemoryLifecycleLabel(node) {
  const lifecycle = engineMemoryLifecycle(node);
  if (lifecycle === 'bringup') return 'first local bring-up';
  if (lifecycle === 'recovery') return 'local path recovery';
  return '';
}

function engineMemoryDetail(node) {
  if (!node || !node.body) return '';
  const body = String(node.body || '').trim();
  const separatorIndex = body.indexOf(': ');
  if (separatorIndex < 0) return body;
  return body.slice(separatorIndex + 2).trim();
}

function setupMemoryStatus(node) {
  const tags = Array.isArray(node && node.tags) ? node.tags : [];
  if (tags.includes('failed')) return 'failed';
  if (tags.includes('awaiting_approval')) return 'awaiting_approval';
  if (tags.includes('paused')) return 'paused';
  if (tags.includes('resumed')) return 'resumed';
  if (tags.includes('completed')) return 'completed';
  return '';
}

function setupMemoryStatusClass(node) {
  const status = setupMemoryStatus(node);
  if (status === 'completed' || status === 'resumed') return 'pill success';
  if (status === 'failed' || status === 'awaiting_approval' || status === 'paused') return 'pill warn';
  return 'pill';
}

function setupMemoryStatusLabel(node) {
  const status = setupMemoryStatus(node);
  if (!status) return 'setup note';
  return status.replaceAll('_', ' ');
}

function setupMemoryLifecycle(node) {
  const tags = Array.isArray(node && node.tags) ? node.tags : [];
  if (tags.includes('recovery')) return 'recovery';
  if (tags.includes('bringup')) return 'bringup';
  return '';
}

function setupMemoryLifecycleLabel(node) {
  const lifecycle = setupMemoryLifecycle(node);
  if (lifecycle === 'recovery') return 'local path recovery';
  if (lifecycle === 'bringup') return 'first local bring-up';
  return '';
}

function setupMemoryStepKind(node) {
  const tags = Array.isArray(node && node.tags) ? node.tags : [];
  return tags.find(function (tag) {
    return !['setup', 'failed', 'awaiting_approval', 'paused', 'resumed', 'completed', 'bringup', 'recovery'].includes(String(tag || ''));
  }) || '';
}

function setupMemoryStepKindLabel(node) {
  const kind = setupMemoryStepKind(node);
  return kind ? kind.replaceAll('_', ' ') : 'workspace setup';
}

function workflowMemoryHasGlyph(node, glyphId) {
  return Array.isArray(node && node.glyphs)
    ? node.glyphs.some(function (entry) {
        return entry && entry.glyphId === glyphId;
      })
    : false;
}

function workflowMemoryGlyphLabel(signal) {
  const glyphId = String(signal && signal.glyphId ? signal.glyphId : '').trim();
  if (!glyphId) return '';
  if (glyphId === 'residue') return '🜃 residue';
  if (glyphId === 'return' || glyphId === 'recursive_return') return '♾️ return';
  if (glyphId === 'movement') return '🜂 movement';
  if (glyphId === 'consent') return 'consent';
  if (glyphId === 'wisdom' || glyphId === 'lawful_choice') return '∴ wisdom';
  if (glyphId === 'breath') return '🫁 breath';
  if (glyphId === 'approximation') return '≈ approximation';
  if (glyphId === 'bringup') return 'bring-up';
  if (glyphId === 'recovery') return 'recovery';
  return glyphId.replaceAll('_', ' ');
}

function workflowMemoryGlyphTrail(node) {
  const glyphs = Array.isArray(node && node.glyphs) ? node.glyphs : [];
  if (!glyphs.length) return '';
  return glyphs
    .slice(0, 5)
    .map(function (entry) {
      return workflowMemoryGlyphLabel(entry);
    })
    .filter(Boolean)
    .join(' · ');
}

function workflowMemoryResidueLabel(node) {
  const category = workflowMemoryCategory(node);
  if (category === 'setup') {
    return 'Setup residue from ' + setupMemoryStepKindLabel(node) + ' was captured in this note.';
  }
  if (category === 'engine') {
    return 'Engine-state residue for ' + engineMemoryContextLabel(node) + ' was captured in this note.';
  }
  if (category === 'recovery') {
    return 'Recovery residue for this workspace was captured in this note.';
  }
  if (category === 'frontier') {
    return 'Founder review residue for this bounded frontier result was captured in this note.';
  }
  return 'Operational residue was captured in this note.';
}

function workflowMemoryReturnStateLabel(node) {
  if (
    workflowMemoryHasGlyph(node, 'return') ||
    workflowMemoryHasGlyph(node, 'recursive_return') ||
    ['setup', 'engine', 'recovery', 'frontier', 'skill'].includes(workflowMemoryCategory(node))
  ) {
    return 'Returned into ChipOS memory and visible workflow history.';
  }
  return '';
}

function workflowMemoryConsentBoundaryLabel(node) {
  if (setupMemoryStatus(node) === 'awaiting_approval' || workflowMemoryHasGlyph(node, 'consent')) {
    return 'Founder consent was still required before movement could continue.';
  }
  if (workflowMemoryCategory(node) === 'recovery' && recoveryMemoryStatus(node) === 'recovery_required') {
    return 'Further live movement is gated until recovery review is complete.';
  }
  if (workflowMemoryCategory(node) === 'frontier' && frontierMemoryDecision(node) === 'manual_follow_up') {
    return 'Founder follow-up kept this result from being treated as safe to continue.';
  }
  return '';
}

function workflowMemoryMovementStateLabel(node) {
  const category = workflowMemoryCategory(node);
  if (category === 'setup') {
    const status = setupMemoryStatus(node);
    if (status === 'awaiting_approval') return 'Movement stopped at a founder approval checkpoint.';
    if (status === 'paused') return 'Movement paused after ChipOS shaped the next setup move.';
    if (status === 'resumed') return 'Movement reopened and ChipOS can continue this setup path.';
    if (status === 'completed') return 'Movement completed and handed its result back into history.';
    if (status === 'failed') return 'Movement stopped at a failure boundary and needs review.';
  }
  if (category === 'engine') {
    const status = engineMemoryStatus(node);
    if (status === 'installing') return 'ChipOS is still moving through this engine path.';
    if (status === 'connected') return 'ChipOS completed this engine movement and made the path available.';
    if (status === 'degraded') return 'ChipOS recorded that this engine path degraded after movement.';
    if (status === 'disconnected') return 'ChipOS recorded that this engine path lost continuity.';
  }
  if (category === 'recovery') {
    const status = recoveryMemoryStatus(node);
    if (status === 'recovery_required') return 'Live movement is blocked until recovery is reviewed.';
    if (status === 'rollback_available') return 'Movement can continue, but ChipOS kept a rollback path visible.';
    if (status === 'healthy') return 'Recovery movement returned to a stable state.';
  }
  return '';
}

function localSetupMemoryAction(node) {
  const kind = setupMemoryStepKind(node);
  if (!['install_local_runtime', 'install_local_small_model', 'install_local_strong_model'].includes(kind)) return '';
  return setupMemoryLifecycle(node) === 'recovery' ? 'repair' : 'finish';
}

function localSetupMemoryActionLabel(node) {
  const action = localSetupMemoryAction(node);
  if (action === 'repair') return 'Repair local path';
  if (action === 'finish') return 'Finish local setup';
  return '';
}

function localWorkflowMemoryAction(node) {
  const kind = engineMemoryKind(node);
  if (kind !== 'local_small' && kind !== 'local_strong') return '';
  const status = engineMemoryStatus(node);
  const lifecycle = engineMemoryLifecycle(node);
  if (status === 'degraded' || status === 'disconnected') return 'repair';
  if (status === 'installing') return lifecycle === 'recovery' ? 'repair' : 'finish';
  if (status === 'connected' && lifecycle === 'bringup') return 'finish';
  if (status === 'connected' && lifecycle === 'recovery') return 'repair';
  return '';
}

function localWorkflowMemoryActionLabel(node) {
  const action = localWorkflowMemoryAction(node);
  if (action === 'repair') return 'Repair local path';
  if (action === 'finish') return 'Finish local setup';
  return '';
}

function skillMemoryStatus(node) {
  const tags = Array.isArray(node && node.tags) ? node.tags : [];
  if (tags.includes('failed')) return 'failed';
  if (tags.includes('pending_approval')) return 'pending_approval';
  if (tags.includes('installing')) return 'installing';
  if (tags.includes('installed')) return 'installed';
  if (tags.includes('disabled')) return 'disabled';
  return '';
}

function skillMemoryStatusClass(node) {
  const status = skillMemoryStatus(node);
  if (status === 'installed') return 'pill success';
  if (status === 'failed' || status === 'pending_approval' || status === 'disabled') return 'pill warn';
  return 'pill';
}

function skillMemoryStatusLabel(node) {
  const status = skillMemoryStatus(node);
  if (!status) return 'skill note';
  return status.replaceAll('_', ' ');
}

function skillMemorySource(node) {
  const tags = Array.isArray(node && node.tags) ? node.tags : [];
  if (tags.includes('official')) return 'official';
  if (tags.includes('custom')) return 'custom';
  return '';
}

function skillMemorySourceLabel(node) {
  const source = skillMemorySource(node);
  if (source === 'official') return 'Official skill';
  if (source === 'custom') return 'Custom skill';
  return 'Skill package';
}

function recoveryMemoryStatus(node) {
  const tags = Array.isArray(node && node.tags) ? node.tags : [];
  if (tags.includes('recovery_required')) return 'recovery_required';
  if (tags.includes('rollback_available')) return 'rollback_available';
  if (tags.includes('healthy')) return 'healthy';
  return '';
}

function recoveryMemoryStatusClass(node) {
  const status = recoveryMemoryStatus(node);
  if (status === 'healthy' || status === 'rollback_available') return 'pill success';
  if (status === 'recovery_required') return 'pill warn';
  return 'pill';
}

function recoveryMemoryStatusLabel(node) {
  const status = recoveryMemoryStatus(node);
  if (!status) return 'recovery note';
  return status.replaceAll('_', ' ');
}

function recoveryMemoryReferenceLabel(node) {
  const relationshipId = String(node && node.relationshipId ? node.relationshipId : '').trim();
  return relationshipId ? relationshipId : 'workspace recovery path';
}

function workflowMemoryCategory(node) {
  const tags = Array.isArray(node && node.tags) ? node.tags : [];
  if (tags.includes('frontier') || node.workflowId) return 'frontier';
  if (tags.includes('setup')) return 'setup';
  if (tags.includes('engine')) return 'engine';
  if (tags.includes('recovery')) return 'recovery';
  if (node && node.domain === 'skill') return 'skill';
  return 'workflow';
}

function workflowMemoryCategoryLabel(node) {
  const category = workflowMemoryCategory(node);
  if (category === 'frontier') return 'frontier';
  if (category === 'setup') return 'setup';
  if (category === 'skill') return 'skill';
  if (category === 'engine') return 'engine';
  if (category === 'recovery') return 'recovery';
  return 'workflow';
}

function workflowMemoryNodesForFrontier(frontierId) {
  if (!frontierId) return [];
  return (state.workflowMemory || [])
    .filter(function (node) {
      return node && node.workflowId === frontierId;
    });
}

function applyWorkflowMemoryNodes(nodes) {
  const deduped = new Map();
  (nodes || []).forEach(function (node) {
    if (node && node.nodeId) {
      deduped.set(node.nodeId, node);
    }
  });
  state.workflowMemory = Array.from(deduped.values())
    .filter(function (node) {
      return (
        node &&
        (node.domain === 'workflow' || node.domain === 'skill') &&
        (!node.workspaceId || node.workspaceId === state.workspaceId)
      );
    })
    .sort(function (left, right) {
      return String(right && right.updatedAt ? right.updatedAt : '').localeCompare(
        String(left && left.updatedAt ? left.updatedAt : '')
      );
    });
}

function workflowMemoryPath(options) {
  const params = [
    'workspaceId=' + encodeURIComponent(state.workspaceId),
    'limit=' + encodeURIComponent(String(WORKFLOW_MEMORY_PAGE_LIMIT))
  ];
  if (options && options.beforeNodeId) {
    params.push('beforeNodeId=' + encodeURIComponent(options.beforeNodeId));
  }
  if (state.workflowMemoryScope === 'frontier' && state.selectedFrontierId) {
    params.push('workflowId=' + encodeURIComponent(state.selectedFrontierId));
  }
  if (state.workflowMemoryCategory === 'frontier') {
    params.push('domain=workflow');
    params.push('tag=frontier');
  } else if (state.workflowMemoryCategory === 'setup') {
    params.push('domain=workflow');
    params.push('tag=setup');
  } else if (state.workflowMemoryCategory === 'skill') {
    params.push('domain=skill');
  } else if (state.workflowMemoryCategory === 'engine') {
    params.push('domain=workflow');
    params.push('tag=engine');
  } else if (state.workflowMemoryCategory === 'recovery') {
    params.push('domain=workflow');
    params.push('tag=recovery');
  }
  if (state.workflowMemoryFilter === 'follow_up') {
    params.push('tag=manual_follow_up');
  } else if (state.workflowMemoryFilter === 'cleared') {
    params.push('tag=safe_to_continue');
  }
  const query = String(state.workflowMemoryQuery || '').trim();
  if (query) {
    params.push('query=' + encodeURIComponent(query));
  }
  if (state.workflowMemoryStatus === 'attention' || state.workflowMemoryStatus === 'stable') {
    params.push('statusFacet=' + encodeURIComponent(state.workflowMemoryStatus));
  }
  if (state.workflowMemoryTaskId) {
    params.push('taskId=' + encodeURIComponent(state.workflowMemoryTaskId));
  }
  if (state.workflowMemoryRelationshipId) {
    params.push('relationshipId=' + encodeURIComponent(state.workflowMemoryRelationshipId));
  }
  const rangeDays = state.workflowMemoryRange === '24h' ? 1 : state.workflowMemoryRange === '7d' ? 7 : 0;
  if (rangeDays > 0) {
    params.push('days=' + encodeURIComponent(String(rangeDays)));
  }
  return '/memory/' + encodeURIComponent(state.companyId) + '?' + params.join('&');
}

function frontierMemoryPath(frontierId) {
  return (
    '/memory/' +
    encodeURIComponent(state.companyId) +
    '?' +
    [
      'workspaceId=' + encodeURIComponent(state.workspaceId),
      'workflowId=' + encodeURIComponent(frontierId),
      'domain=workflow',
      'tag=frontier',
      'limit=8'
    ].join('&')
  );
}

function filteredWorkflowMemoryEntries(entries) {
  const category = state.workflowMemoryCategory || 'all';
  const categoryFiltered =
    category === 'all'
      ? (entries || [])
      : (entries || []).filter(function (node) {
          return workflowMemoryCategory(node) === category;
        });
  const filter = state.workflowMemoryFilter || 'all';
  if (filter === 'follow_up') {
    return categoryFiltered.filter(function (node) {
      return frontierMemoryDecision(node) === 'manual_follow_up';
    });
  }
  if (filter === 'cleared') {
    return categoryFiltered.filter(function (node) {
      return frontierMemoryDecision(node) === 'safe_to_continue';
    });
  }
  return categoryFiltered;
}

function workflowMemoryRangeLabel() {
  if (state.workflowMemoryRange === '24h') return 'Recent 7d';
  if (state.workflowMemoryRange === '7d') return 'Show all time';
  return 'Recent 24h';
}

function workflowMemoryStatusLabel() {
  if (state.workflowMemoryStatus === 'attention') return 'Stable only';
  if (state.workflowMemoryStatus === 'stable') return 'Show all states';
  return 'Needs attention';
}

function clearWorkflowMemoryFocus() {
  state.workflowMemoryTaskId = '';
  state.workflowMemoryRelationshipId = '';
  state.workflowMemoryFocusLabel = '';
}

async function focusWorkflowMemoryContext(options) {
  if (!state.companyId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return false;
  }
  if (options && options.frontierId) {
    state.selectedFrontierId = options.frontierId;
    state.workflowMemoryScope = 'frontier';
  } else if (!state.selectedFrontierId) {
    state.workflowMemoryScope = 'workspace';
  }
  if (options && options.category) {
    state.workflowMemoryCategory = options.category;
  }
  state.workflowMemoryTaskId = options && options.taskId ? String(options.taskId) : '';
  state.workflowMemoryRelationshipId = options && options.relationshipId ? String(options.relationshipId) : '';
  state.workflowMemoryFocusLabel = options && options.label ? String(options.label) : '';
  await loadWorkflowMemory(false, { reset: true });
  if (state.workflowMemoryFocusLabel && state.workflowMemory.length) {
    state.workflowMemoryExpandedNodeId = state.workflowMemory[0].nodeId || '';
    renderWorkflowMemory();
  }
  if ($('workflow-memory') && $('workflow-memory').scrollIntoView) {
    $('workflow-memory').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  setTaskStatus('Related operational history is ready below.', 'info');
  return true;
}

function workflowMemoryTimelineDayKey(value) {
  const date = new Date(String(value || ''));
  if (Number.isNaN(date.getTime())) return 'unknown';
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-');
}

function workflowMemoryTimelineDayLabel(value) {
  const date = new Date(String(value || ''));
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfNodeDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayDelta = Math.round((startOfToday.getTime() - startOfNodeDay.getTime()) / (24 * 60 * 60 * 1000));
  if (dayDelta === 0) return 'Today';
  if (dayDelta === 1) return 'Yesterday';
  return date.toLocaleDateString();
}

function workflowMemoryPreview(node) {
  const body = String(node && node.body ? node.body : '').trim();
  if (!body) return 'No additional detail was stored for this note yet.';
  if (body.length <= 180) return body;
  return body.slice(0, 177).trimEnd() + '...';
}

function toggleWorkflowMemoryNode(nodeId) {
  state.workflowMemoryExpandedNodeId = state.workflowMemoryExpandedNodeId === nodeId ? '' : nodeId;
  renderWorkflowMemory();
}

function parseFrontierSeedText(value) {
  const text = String(value || '').trim();
  if (!text) return [];
  const lines = text
    .split('\n')
    .map(function (line) { return line.trim(); })
    .filter(function (line) { return line && !line.startsWith('#'); });
  if (lines.length > 100) {
    throw new Error('Manual frontier shards must stay at 100 lines or fewer.');
  }
  return lines.map(function (line, index) {
    const parts = line.split('|').map(function (part) {
      return part.trim();
    });
    if (!parts[0] || !parts[1]) {
      throw new Error('Each manual shard line must include at least "label | objective". Problem on line ' + (index + 1) + '.');
    }
    return {
      label: parts[0],
      objective: parts[1],
      coverageKey: parts[2] || undefined,
      cursor: parts[3] || undefined,
      inputHints: [parts[0]].filter(Boolean)
    };
  });
}

function buildFrontierContinuationSeed(snapshot, shard) {
  const frontier = snapshot && snapshot.frontier ? snapshot.frontier : null;
  const structuredResult = shard && shard.structuredResult ? shard.structuredResult : null;
  const nextCursor = structuredResult && structuredResult.nextCursor ? String(structuredResult.nextCursor) : '';
  if (!frontier || !shard || !nextCursor) return '';
  const coverageKey = structuredResult && structuredResult.coverageHint
    ? String(structuredResult.coverageHint)
    : shard.coverageKey || shard.label;
  return [
    String(shard.label || frontier.title) + ' continuation',
    'Continue ' + frontier.title + ' from cursor ' + nextCursor + ' and return the same structured merge format.',
    coverageKey,
    nextCursor
  ].join(' | ');
}

function applyTaskToVisibleState(task) {
  if (!task) return;

  const channelId = activeChannelId();
  if (channelId && task.request && task.request.channelId === channelId) {
    state.channelMessages = state.channelMessages.concat([
      {
        messageId: 'local-user-' + task.taskId,
        companyId: state.companyId,
        workspaceId: state.workspaceId,
        channelId: channelId,
        projectId: task.request.projectId,
        workerSessionId: task.workerSessionId,
        taskId: task.taskId,
        role: 'user',
        authorLabel: task.request.actor && task.request.actor.name ? task.request.actor.name : 'Founder',
        body: task.request && task.request.input ? task.request.input.text : '',
        createdAt: task.createdAt
      },
      {
        messageId: 'local-assistant-' + task.taskId,
        companyId: state.companyId,
        workspaceId: state.workspaceId,
        channelId: channelId,
        projectId: task.request.projectId,
        workerSessionId: task.workerSessionId,
        taskId: task.taskId,
        role: 'assistant',
        authorLabel: 'ChipOS',
        body: taskSummary(task),
        createdAt: task.updatedAt || task.createdAt
      }
    ]);
  }

  state.recentTasks = [task].concat(
    state.recentTasks.filter(function (entry) {
      return entry.taskId !== task.taskId;
    })
  );

  if (state.bootstrap) {
    const previousMode = state.bootstrap.operatingMode;
    state.bootstrap.operatingMode =
      (task.result && task.result.operatingMode) ||
      (task.plan && task.plan.operatingMode) ||
      state.bootstrap.operatingMode;
    state.bootstrap.workerSession = {
      ...(state.bootstrap.workerSession || {}),
      workerSessionId: task.workerSessionId || (state.bootstrap.workerSession && state.bootstrap.workerSession.workerSessionId) || '',
      backend: inferWorkerBackend(task),
      backendSessionId:
        (task.result && task.result.backendSessionId) ||
        (state.bootstrap.workerSession && state.bootstrap.workerSession.backendSessionId) ||
        '',
      engineId:
        (state.bootstrap.primaryEngine && state.bootstrap.primaryEngine.engineId) ||
        (state.bootstrap.workerSession && state.bootstrap.workerSession.engineId)
    };
    if (state.guidance && previousMode !== state.bootstrap.operatingMode) {
      return refreshGuidance();
    }
  }
  return Promise.resolve();
}

async function requestJson(path, options) {
  const headers = {};
  if (!(options && options.skipAuth) && state.apiKey) {
    headers.Authorization = 'Bearer ' + state.apiKey;
  }
  if (options && options.body) {
    headers['content-type'] = 'application/json';
  }
  const response = await fetch(path, {
    method: options && options.method ? options.method : 'GET',
    credentials: 'same-origin',
    headers: headers,
    body: options && options.body ? JSON.stringify(options.body) : undefined
  });
  const text = await response.text();
  const body = text ? JSON.parse(text) : {};
  if (!response.ok) {
    const error = new Error(body && body.error ? body.error : 'Request failed');
    error.status = response.status;
    error.body = body;
    throw error;
  }
  return body;
}

async function connectAndLoad() {
  state.companyId = $('company-id').value.trim();
  state.workspaceId = $('workspace-id').value.trim();
  state.ownerEmail = $('owner-email').value.trim();
  state.apiKey = $('api-key').value.trim();
  const ownerPassword = $('owner-password').value;
  if (!state.companyId || !state.workspaceId) {
    setStatus('Company ID and workspace ID are required.', 'error');
    return;
  }
  saveConnection();
  resetLoadedWorkspaceState();
  loadDismissedBackgroundActivitySignatures();
  state.loading = true;
  render();
  try {
    if (state.apiKey) {
      state.sessionMode = 'apiKey';
      state.whoami = await requestJson('/auth/whoami');
      if (state.whoami && state.whoami.companyId && state.whoami.companyId !== state.companyId) {
        throw new Error('This API key belongs to a different company.');
      }
      $('api-key').value = '';
    } else {
      state.sessionMode = 'cookie';
      let existingSession = null;
      try {
        existingSession = await requestJson('/auth/whoami', { skipAuth: true });
      } catch {
        existingSession = null;
      }
      if (existingSession && existingSession.companyId === state.companyId) {
        state.whoami = existingSession;
      } else {
        if (!state.ownerEmail || !ownerPassword) {
          throw new Error(
            existingSession
              ? 'Owner email and password are required to switch companies.'
              : 'Owner email and password are required when no active browser session exists.'
          );
        }
        const loginResponse = await fetch('/companies/' + encodeURIComponent(state.companyId) + '/owner/login', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'content-type': 'application/json'
          },
          body: JSON.stringify({
            email: state.ownerEmail,
            password: ownerPassword
          })
        });
        const loginText = await loginResponse.text();
        const loginBody = loginText ? JSON.parse(loginText) : {};
        if (!loginResponse.ok) {
          throw new Error(loginBody && loginBody.error ? loginBody.error : 'Owner login failed');
        }
        state.whoami = await requestJson('/auth/whoami', { skipAuth: true });
      }
      state.apiKey = '';
      $('api-key').value = '';
    }
    saveConnection();
    await Promise.all([
      refreshBootstrap({
        refreshWorkerSessions: false,
        refreshTaskDetail: false,
        renderAfter: false
      }),
      refreshChannels(),
      refreshFrontiers({ renderAfter: false }),
      refreshSetup(false),
      loadWorkflowMemory(true)
    ]);
    if (state.handoffPrefill && state.handoffPrefill.installerOrigin && state.handoffPrefill.installerConfirmationToken) {
      void confirmInstallerHandoffSuccess();
    }
    if (state.handoffPrefill && state.handoffPrefill.installerHandoff) {
      clearInstallerHandoffPrefill();
    }
    $('owner-password').value = '';
    const channelConnectionLabel = currentChannelConnectionLabel();
    setStatus(
      state.sessionMode === 'apiKey'
        ? 'Connected to ChipOS ' + channelConnectionLabel + '. Advanced API-key access will stay only in this browser session.'
        : 'Connected to ChipOS ' + channelConnectionLabel + '.',
      'info'
    );
  } catch (error) {
    resetLoadedWorkspaceState();
    state.sessionMode = 'none';
    setStatus(error && error.message ? error.message : 'Could not connect to ChipOS.', 'error');
  } finally {
    state.loading = false;
    render();
  }
}

async function exchangeInstallerHandoffSession() {
  if (!(state.handoffPrefill && state.handoffPrefill.handoffToken)) return false;
  try {
    await requestJson('/auth/handoff/exchange', {
      method: 'POST',
      skipAuth: true,
      body: {
        handoffToken: state.handoffPrefill.handoffToken
      }
    });
    clearInstallerHandoffPrefillToken();
    return true;
  } catch (error) {
    clearInstallerHandoffPrefillToken();
    setStatus(
      'Installer handoff expired before the live session could finish. Enter the owner password to complete sign-in.',
      'error'
    );
    return false;
  }
}

async function confirmInstallerHandoffSuccess() {
  if (!(state.handoffPrefill && state.handoffPrefill.installerOrigin && state.handoffPrefill.installerConfirmationToken)) {
    return false;
  }
  const setupProgressSummary = state.setupProgress
    ? {
        status: state.setupProgress.plan && state.setupProgress.plan.status ? state.setupProgress.plan.status : 'running',
        percentComplete: Number(state.setupProgress.plan && state.setupProgress.plan.percentComplete || 0),
        completedStepCount: Array.isArray(state.setupProgress.steps)
          ? state.setupProgress.steps.filter(function (step) {
              return step && step.status === 'completed';
            }).length
          : 0,
        totalStepCount: Array.isArray(state.setupProgress.steps) ? state.setupProgress.steps.length : 0,
        estimatedMinutesRemaining: Number(state.setupProgress.plan && state.setupProgress.plan.estimatedMinutesRemaining || 0),
        currentStepTitle: state.setupProgress.currentStep && state.setupProgress.currentStep.title
          ? state.setupProgress.currentStep.title
          : (state.setupProgress.plan && state.setupProgress.plan.currentStepTitle ? state.setupProgress.plan.currentStepTitle : ''),
        founderCanChat: Boolean(state.setupProgress.founderCanChat)
      }
    : null;
  try {
    const response = await fetch(
      state.handoffPrefill.installerOrigin.replace(/\/$/, '') + '/installer/handoff/confirm',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          confirmationToken: state.handoffPrefill.installerConfirmationToken,
          companyId: state.companyId,
          workspaceId: state.workspaceId,
          setupProgress: setupProgressSummary
        })
      }
    );
    return Boolean(response && response.ok);
  } catch {
    return false;
  }
}

async function tryInitialAutoConnect() {
  if (!(state.companyId && state.workspaceId)) return;
  if (state.apiKey) {
    connectAndLoad();
    return;
  }
  if (state.handoffPrefill && state.handoffPrefill.handoffToken) {
    const exchanged = await exchangeInstallerHandoffSession();
    if (exchanged) {
      connectAndLoad();
      return;
    }
  }
  if (!state.ownerEmail) return;
  let existingSession = null;
  try {
    existingSession = await requestJson('/auth/whoami', { skipAuth: true });
  } catch {
    existingSession = null;
  }
  if (existingSession && existingSession.companyId === state.companyId) {
    connectAndLoad();
    return;
  }
  if (state.handoffPrefill && state.handoffPrefill.installerHandoff) {
    setStatus(
      existingSession
        ? 'Installer handoff filled the founder connection. Enter the owner password to switch into this company.'
        : 'Installer handoff filled the founder connection. Enter the owner password to finish first sign-in.',
      'info'
    );
  }
}

async function loadWorkflowMemory(silent, options) {
  if (!state.companyId || !hasActiveAuth()) {
    state.workflowMemory = [];
    state.frontierMemory = [];
    state.workflowMemoryLoading = false;
    state.workflowMemoryError = '';
    state.workflowMemoryPaging = { hasMore: false, loading: false, nextCursor: '' };
    state.workflowMemoryTotalMatching = 0;
    if (!silent) render();
    return;
  }
  const reset = !options || options.reset !== false;
  const beforeNodeId = reset ? '' : state.workflowMemoryPaging.nextCursor;
  if (!reset && (!state.workflowMemoryPaging.hasMore || !beforeNodeId)) {
    return;
  }
  if (reset) {
    state.workflowMemoryLoading = true;
  } else {
    state.workflowMemoryPaging.loading = true;
  }
  state.workflowMemoryError = '';
  if (!silent) render();
  try {
    const response = await requestJson(workflowMemoryPath({
      beforeNodeId: reset ? undefined : beforeNodeId
    }));
    const nodes = Array.isArray(response && response.nodes) ? response.nodes : [];
    const mergedNodes = reset ? nodes : state.workflowMemory.concat(nodes);
    applyWorkflowMemoryNodes(mergedNodes);
    if (
      state.workflowMemoryExpandedNodeId &&
      !state.workflowMemory.some(function (node) {
        return node && node.nodeId === state.workflowMemoryExpandedNodeId;
      })
    ) {
      state.workflowMemoryExpandedNodeId = '';
    }
    if (!state.workflowMemoryExpandedNodeId && reset && state.workflowMemoryFocusLabel && state.workflowMemory.length) {
      state.workflowMemoryExpandedNodeId = state.workflowMemory[0].nodeId || '';
    }
    state.workflowMemoryPaging = {
      hasMore: Boolean(response && response.hasMore),
      loading: false,
      nextCursor: response && response.nextCursor ? String(response.nextCursor) : ''
    };
    state.workflowMemoryTotalMatching = Number(response && response.totalMatching ? response.totalMatching : mergedNodes.length || 0);
  } catch (error) {
    if (reset) {
      state.workflowMemory = [];
      state.frontierMemory = [];
      state.workflowMemoryPaging = { hasMore: false, loading: false, nextCursor: '' };
      state.workflowMemoryTotalMatching = 0;
    } else {
      state.workflowMemoryPaging.loading = false;
    }
    state.workflowMemoryError =
      error && error.message ? error.message : 'Could not load workflow memory.';
  } finally {
    if (reset) {
      state.workflowMemoryLoading = false;
    } else {
      state.workflowMemoryPaging.loading = false;
    }
    if (!silent) render();
  }
}

function ownerActor() {
  const bootstrap = state.bootstrap || {};
  const owner = bootstrap.owner || {};
  return {
    actorId: owner.ownerId || 'owner_web',
    workspaceId: state.workspaceId,
    name: owner.displayName || owner.email || 'Owner',
    role: 'owner',
    isOwner: true
  };
}

async function refreshBootstrap(options) {
  if (!state.companyId || !state.workspaceId || !hasActiveAuth()) return;
  const refreshGuidanceToo = !options || options.refreshGuidance !== false;
  const includeHistory = !options || options.includeHistory !== false;
  const refreshWorkerSessionsToo = !options || options.refreshWorkerSessions !== false;
  const refreshTaskDetailToo = !options || options.refreshTaskDetail !== false;
  const renderAfter = !options || options.renderAfter !== false;
  state.bootstrap = await requestJson(bootstrapPath({ includeHistory: includeHistory }));
  state.channelIdOverride = state.bootstrap && state.bootstrap.channel ? state.bootstrap.channel.channelId : '';
  if (includeHistory) {
    state.channelMessages = state.bootstrap && state.bootstrap.messages ? state.bootstrap.messages.slice() : [];
    state.messagePaging = {
      hasMore: Boolean(state.bootstrap && state.bootstrap.hasOlderMessages),
      loading: false
    };
    state.recentTasks = state.bootstrap && state.bootstrap.recentTasks ? state.bootstrap.recentTasks.slice() : [];
    state.taskPaging = {
      hasMore: Boolean(state.bootstrap && state.bootstrap.hasOlderTasks),
      loading: false
    };
  }
  if (refreshGuidanceToo || !state.guidance) {
    await refreshGuidance();
  }
  if (!state.companyPolicy) {
    await refreshCompanyPolicy({ renderAfter: false });
  }
  if (refreshWorkerSessionsToo && (state.workerSessionsLoaded || state.selectedWorkerSessionId)) {
    await refreshWorkerSessions();
  } else if (includeHistory) {
    state.workerSessions = [];
    state.workerSessionPaging = { hasMore: false, loading: false };
    state.workerSessionDetail = null;
    state.workerSessionDetailLoading = false;
  }
  if (refreshTaskDetailToo && state.selectedTaskId) {
    await loadTaskDetail(state.selectedTaskId, true);
  } else if (includeHistory) {
    state.taskDetail = null;
    state.taskDetailLoading = false;
  }
  if (renderAfter) {
    render();
  }
  scheduleEngineStateRefresh();
}

async function refreshCompanyPolicy(options) {
  if (!state.companyId || !hasActiveAuth()) return;
  const renderAfter = !options || options.renderAfter !== false;
  state.companyPolicy = await requestJson(policyPath());
  if (renderAfter) {
    render();
  }
}

async function refreshFrontiers(options) {
  if (!state.companyId || !state.workspaceId || !hasActiveAuth()) return;
  const renderAfter = !options || options.renderAfter !== false;
  const loadDetail = !options || options.loadDetail !== false;
  state.frontiersLoading = true;
  try {
    const response = await requestJson(frontiersPath());
    state.frontiers = Array.isArray(response && response.frontiers) ? response.frontiers.slice().sort(compareFrontiers) : [];
    state.frontierCoverage = Array.isArray(response && response.coverage) ? response.coverage.slice() : [];
    const preferredFrontierId =
      state.selectedFrontierId &&
      state.frontiers.some(function (entry) { return entry.frontierId === state.selectedFrontierId; })
        ? state.selectedFrontierId
        : state.frontiers[0] && state.frontiers[0].frontierId;
    if (!preferredFrontierId) {
      state.selectedFrontierId = '';
      state.selectedFrontierShardId = '';
      state.frontierSnapshot = null;
      state.frontierMemory = [];
      state.frontierSnapshotLoading = false;
      state.frontierMemoryLoading = false;
      state.frontierMemoryError = '';
    } else if (loadDetail) {
      await loadFrontierSnapshot(preferredFrontierId, true);
    } else {
      state.selectedFrontierId = preferredFrontierId;
    }
  } finally {
    state.frontiersLoading = false;
    scheduleFrontierProgressRefresh();
    if (renderAfter) {
      render();
    }
  }
}

async function refreshGuidance() {
  if (!state.companyId || !state.workspaceId || !hasActiveAuth()) return;
  state.guidance = await requestJson(guidancePath());
  state.discoveredProjects = state.guidance && state.guidance.discoveredProjects ? state.guidance.discoveredProjects.slice() : [];
  state.discoveryPaging = {
    hasMore: Boolean(state.guidance && state.guidance.hasMoreDiscoveredProjects),
    loading: false,
    limit: state.discoveryPaging.limit || BOOTSTRAP_DISCOVERY_LIMIT
  };
}

function setupHasStarterSkills(snapshot) {
  return Boolean(
    snapshot &&
    Array.isArray(snapshot.steps) &&
    snapshot.steps.some(function (step) {
      return (
        step &&
        step.artifacts &&
        Array.isArray(step.artifacts.starterSkills) &&
        step.artifacts.starterSkills.length
      );
    })
  );
}

function setupStarterSkillPackageIds(snapshot) {
  if (!setupHasStarterSkills(snapshot)) return [];
  const packageIds = new Set();
  snapshot.steps.forEach(function (step) {
    if (!step || !step.artifacts || !Array.isArray(step.artifacts.starterSkills)) return;
    step.artifacts.starterSkills.forEach(function (skill) {
      if (skill && skill.packageId) {
        packageIds.add(String(skill.packageId));
      }
    });
  });
  return Array.from(packageIds);
}

function starterSkillTitleMap(snapshot) {
  const titles = new Map();
  if (!setupHasStarterSkills(snapshot)) return titles;
  snapshot.steps.forEach(function (step) {
    if (!step || !step.artifacts || !Array.isArray(step.artifacts.starterSkills)) return;
    step.artifacts.starterSkills.forEach(function (skill) {
      if (skill && skill.packageId && skill.title) {
        titles.set(String(skill.packageId), String(skill.title));
      }
    });
  });
  return titles;
}

function starterSkillStepIdMap(snapshot) {
  const stepIds = new Map();
  if (!setupHasStarterSkills(snapshot)) return stepIds;
  snapshot.steps.forEach(function (step) {
    if (!step || !step.setupStepId || !step.artifacts || !Array.isArray(step.artifacts.starterSkills)) return;
    step.artifacts.starterSkills.forEach(function (skill) {
      if (skill && skill.packageId) {
        stepIds.set(String(skill.packageId), String(step.setupStepId));
      }
    });
  });
  return stepIds;
}

function setupStepLookup(snapshot) {
  const lookup = new Map();
  if (!snapshot || !Array.isArray(snapshot.steps)) return lookup;
  snapshot.steps.forEach(function (step) {
    if (step && step.setupStepId) {
      lookup.set(String(step.setupStepId), step);
    }
  });
  return lookup;
}

function findSetupStepElement(setupStepId) {
  return Array.from(document.querySelectorAll('[data-setup-step-card-id]')).find(function (element) {
    return element.getAttribute('data-setup-step-card-id') === setupStepId;
  }) || null;
}

function findStarterSkillElement(packageId) {
  return Array.from(document.querySelectorAll('[data-starter-skill-card-id]')).find(function (element) {
    return element.getAttribute('data-starter-skill-card-id') === packageId;
  }) || null;
}

function findImportedSkillElement(installationId) {
  return Array.from(document.querySelectorAll('[data-imported-skill-installation-id]')).find(function (element) {
    return element.getAttribute('data-imported-skill-installation-id') === installationId;
  }) || null;
}

async function refreshSkillInstallations() {
  if (!state.companyId || !hasActiveAuth()) {
    state.skillInstallations = [];
    return;
  }
  const result = await requestJson('/companies/' + encodeURIComponent(state.companyId) + '/skills');
  state.skillInstallations = result && Array.isArray(result.skills) ? result.skills.slice() : [];
}

function mergeSkillInstallation(installation) {
  if (!installation || !installation.installationId) return;
  state.skillInstallations = state.skillInstallations
    .filter(function (entry) {
      return entry.installationId !== installation.installationId;
    })
    .concat([installation])
    .sort(function (left, right) {
      return String(right && right.updatedAt ? right.updatedAt : '').localeCompare(String(left && left.updatedAt ? left.updatedAt : ''));
    });
}

function findOfficialSkillInstallation(packageId) {
  return (state.skillInstallations || []).find(function (entry) {
    return entry && entry.source === 'official' && entry.packageId === packageId;
  }) || null;
}

function importedSkillInstallations() {
  return (state.skillInstallations || []).filter(function (entry) {
    return entry && entry.source === 'custom' && entry.externalMetadata;
  });
}

function skillInstallationStatusClass(status) {
  if (status === 'installed') return 'pill success';
  if (status === 'failed' || status === 'disabled') return 'pill warn';
  return 'pill';
}

function skillInstallationStatusLabel(status) {
  return String(status || 'unknown').replaceAll('_', ' ');
}

function importedSkillRuntimeClass(runtimeStatus) {
  if (runtimeStatus === 'compatible_metadata_only') return 'pill success';
  if (runtimeStatus === 'adapter_required') return 'pill warn';
  return 'pill';
}

function importedSkillRuntimeLabel(runtimeStatus) {
  if (runtimeStatus === 'adapter_required') return 'adapter required';
  if (runtimeStatus === 'compatible_metadata_only') return 'metadata compatible';
  return 'runtime unknown';
}

function clearPassiveRefresh(timerKey) {
  if (state[timerKey]) {
    clearTimeout(state[timerKey]);
    state[timerKey] = 0;
  }
}

function clearStarterSkillInstallOutcomeRefresh() {
  clearPassiveRefresh('skillInstallRefreshTimer');
}

function clearEngineStateRefresh() {
  clearPassiveRefresh('engineStateRefreshTimer');
}

function clearFrontierProgressRefresh() {
  clearPassiveRefresh('frontierProgressRefreshTimer');
}

function starterSkillInstallSignature(installations, packageIds) {
  const relevantPackageIds = new Set((packageIds || []).map(function (packageId) {
    return String(packageId);
  }));
  return (installations || [])
    .filter(function (entry) {
      return (
        entry &&
        entry.source === 'official' &&
        entry.packageId &&
        relevantPackageIds.has(String(entry.packageId))
      );
    })
    .sort(function (left, right) {
      return String(left.packageId).localeCompare(String(right.packageId));
    })
    .map(function (entry) {
      return [
        entry.packageId,
        entry.status || '',
        entry.failureReason || '',
        entry.updatedAt || ''
      ].join(':');
    })
    .join('|');
}

function starterSkillInstallLookup(installations, packageIds) {
  const relevantPackageIds = new Set((packageIds || []).map(function (packageId) {
    return String(packageId);
  }));
  const lookup = new Map();
  (installations || []).forEach(function (entry) {
    if (
      entry &&
      entry.source === 'official' &&
      entry.packageId &&
      relevantPackageIds.has(String(entry.packageId))
    ) {
      lookup.set(String(entry.packageId), entry);
    }
  });
  return lookup;
}

function describeStarterSkillInstallOutcomeChange(beforeInstallations, afterInstallations, packageIds, titleMap, stepIdMap) {
  const beforeLookup = starterSkillInstallLookup(beforeInstallations, packageIds);
  const afterLookup = starterSkillInstallLookup(afterInstallations, packageIds);
  for (const packageId of packageIds || []) {
    const key = String(packageId);
    const beforeEntry = beforeLookup.get(key);
    const afterEntry = afterLookup.get(key);
    if (!afterEntry || !beforeEntry) continue;
    if (beforeEntry.status === afterEntry.status) continue;
    const title = titleMap.get(key) || key;
    if (afterEntry.status === 'installed') {
      return {
        message: 'ChipOS finished installing starter skill "' + title + '".',
        tone: 'info',
        source: 'starter_skill_install',
        priority: 'quiet',
        action: {
          label: 'View skill',
          starterSkillPackageId: key,
          setupStepId: stepIdMap ? stepIdMap.get(key) : undefined
        }
      };
    }
    if (afterEntry.status === 'failed') {
      return {
        message: 'ChipOS could not finish starter skill "' + title + '". Review the setup panel for details.',
        tone: 'error',
        action: {
          label: 'Retry safely',
          starterSkillPackageId: key,
          setupStepId: stepIdMap ? stepIdMap.get(key) : undefined,
          nextAction: {
            kind: 'retry_starter_skill',
            title: 'Retry safely',
            detail: 'Ask ChipOS to retry this starter skill safely.',
            packageId: key,
            packageTitle: title
          }
        }
      };
    }
  }
  return null;
}

function hasInstallingStarterSkillInstall(snapshot) {
  const packageIds = new Set(setupStarterSkillPackageIds(snapshot));
  if (!packageIds.size) return false;
  return (state.skillInstallations || []).some(function (entry) {
    return (
      entry &&
      entry.source === 'official' &&
      packageIds.has(String(entry.packageId || '')) &&
      entry.status === 'installing'
    );
  });
}

function clearSetupProgressRefresh() {
  clearPassiveRefresh('setupProgressRefreshTimer');
}

function hasActiveRunningSetup(snapshot) {
  return Boolean(snapshot && snapshot.plan && snapshot.plan.status === 'running');
}

function engineStateSignature(bootstrap) {
  const engine = bootstrap && bootstrap.primaryEngine ? bootstrap.primaryEngine : null;
  const localInventorySignature = localEngineInventory(bootstrap, null)
    .map(function (entry) {
      return [
        entry.kind || '',
        entry.status || '',
        entry.engine && entry.engine.engineId ? entry.engine.engineId : '',
        entry.engine && entry.engine.updatedAt ? entry.engine.updatedAt : ''
      ].join(':');
    })
    .join('|');
  return [
    bootstrap && bootstrap.operatingMode ? bootstrap.operatingMode : '',
    engine && engine.engineId ? engine.engineId : '',
    engine && engine.kind ? engine.kind : '',
    engine && engine.status ? engine.status : '',
    engine && engine.authMode ? engine.authMode : '',
    engine && engine.accountLabel ? engine.accountLabel : '',
    localInventorySignature
  ].join('#');
}

function recoveryStateSignature(bootstrap) {
  const recovery = bootstrap && bootstrap.recovery ? bootstrap.recovery : null;
  return [
    recovery && recovery.status ? recovery.status : 'healthy',
    recovery && recovery.activeRevisionId ? recovery.activeRevisionId : '',
    recovery && recovery.rollbackRevisionId ? recovery.rollbackRevisionId : '',
    recovery && recovery.lastIncidentAt ? recovery.lastIncidentAt : '',
    recovery && recovery.lastRecoveryAt ? recovery.lastRecoveryAt : ''
  ].join('#');
}

function frontierProgressSignature(snapshot) {
  if (!snapshot || !snapshot.frontier) return '';
  return [
    snapshot.frontier.frontierId || '',
    snapshot.frontier.status || '',
    snapshot.frontier.updatedAt || '',
    snapshot.analytics && snapshot.analytics.mergedShards ? snapshot.analytics.mergedShards : 0,
    snapshot.analytics && snapshot.analytics.failedShards ? snapshot.analytics.failedShards : 0,
    snapshot.analytics && snapshot.analytics.readyToMergeShards ? snapshot.analytics.readyToMergeShards : 0,
    (snapshot.shards || []).map(function (shard) {
      return [
        shard.shardId || '',
        shard.status || '',
        shard.validationStatus || '',
        shard.reviewDecision || '',
        shard.lastTaskId || '',
        shard.updatedAt || ''
      ].join(':');
    }).join('|')
  ].join('#');
}

function passiveEngineAction(label) {
  return {
    label: label,
    nextAction: {
      kind: 'connect_engine',
      title: 'Choose compute path',
      detail: 'Choose how ChipOS should think and run, then verify the selected path.'
    }
  };
}

function passiveSetupAction(label) {
  return {
    label: label,
    nextAction: {
      kind: 'review_setup',
      title: 'Review setup',
      detail: 'Inspect the background setup plan and local model readiness.'
    }
  };
}

function passiveLocalPathAction(label, mode) {
  return {
    label: label,
    nextAction: {
      kind: mode === 'repair' ? 'repair_local_path' : 'finish_local_setup',
      title: mode === 'repair' ? 'Repair local path' : 'Finish local setup',
      detail:
        mode === 'repair'
          ? 'Inspect the degraded or disconnected local runtime or model path before local execution takes over again.'
          : 'Review the local runtime and model path so prefer local can actually take over in this workspace.'
    }
  };
}

function passiveRecoveryAction(label) {
  return {
    label: label,
    nextAction: {
      kind: 'review_recovery',
      title: 'Review recovery',
      detail: 'Check rollback or recovery state before making more live changes.'
    }
  };
}

function passiveFrontierAction(label, frontierId, shardId, taskId) {
  return {
    label: label,
    frontierId: frontierId,
    frontierShardId: shardId,
    frontierTaskId: taskId
  };
}

function localPathTransitionMode(beforeStatus, afterStatus) {
  const wasBroken = beforeStatus === 'degraded' || beforeStatus === 'disconnected';
  if (afterStatus === 'installing') {
    return wasBroken ? 'repair_started' : 'bringup_started';
  }
  if (afterStatus === 'connected') {
    return wasBroken ? 'recovered' : 'ready';
  }
  if (afterStatus === 'degraded' || afterStatus === 'disconnected') {
    return 'repair_needed';
  }
  return '';
}

function describeLocalEngineStateChange(beforeBootstrap, afterBootstrap) {
  const kinds = ['local_small', 'local_strong'];
  for (const kind of kinds) {
    const beforeEntry = localEngineInventoryEntry(beforeBootstrap, null, kind);
    const afterEntry = localEngineInventoryEntry(afterBootstrap, null, kind);
    const beforeStatus = beforeEntry ? beforeEntry.status : 'missing';
    const afterStatus = afterEntry ? afterEntry.status : 'missing';
    const label = kind === 'local_strong' ? 'Local strong model' : 'Local fast model';
    if (beforeStatus === afterStatus) continue;
    const transitionMode = localPathTransitionMode(beforeStatus, afterStatus);

    if (transitionMode === 'bringup_started') {
      return {
        message: 'ChipOS started bringing up the ' + label.toLowerCase() + ' path in the background.',
        tone: 'info',
        source: 'engine_state',
        priority: 'quiet',
        action: passiveLocalPathAction('Finish local setup', 'finish')
      };
    }

    if (transitionMode === 'repair_started') {
      return {
        message: 'ChipOS started repairing the ' + label.toLowerCase() + ' path in the background.',
        tone: 'info',
        source: 'engine_state',
        priority: 'quiet',
        action: passiveLocalPathAction('Repair local path', 'repair')
      };
    }

    if (transitionMode === 'ready') {
      return {
        message: label + ' completed its first local bring-up and is ready for local-first execution.',
        tone: 'info',
        source: 'engine_state',
        priority: 'quiet',
        action: passiveLocalPathAction('Finish local setup', 'finish')
      };
    }

    if (transitionMode === 'recovered') {
      return {
        message: label + ' completed local path recovery and is ready for local-first execution again.',
        tone: 'info',
        source: 'engine_state',
        priority: 'quiet',
        action: passiveLocalPathAction('Repair local path', 'repair')
      };
    }

    if (transitionMode === 'repair_needed' && afterStatus === 'degraded') {
      return {
        message: label + ' is degraded. Prefer-local work may stay limited until it recovers.',
        tone: 'error',
        action: passiveLocalPathAction('Repair local path', 'repair')
      };
    }

    if (transitionMode === 'repair_needed' && afterStatus === 'disconnected') {
      return {
        message: label + ' disconnected. Prefer-local work may stay limited until it reconnects.',
        tone: 'error',
        action: passiveLocalPathAction('Repair local path', 'repair')
      };
    }
  }
  return null;
}

function describeEngineStateChange(beforeBootstrap, afterBootstrap) {
  const beforeEngine = beforeBootstrap && beforeBootstrap.primaryEngine ? beforeBootstrap.primaryEngine : null;
  const afterEngine = afterBootstrap && afterBootstrap.primaryEngine ? afterBootstrap.primaryEngine : null;
  const beforeMode = beforeBootstrap && beforeBootstrap.operatingMode ? beforeBootstrap.operatingMode : '';
  const afterMode = afterBootstrap && afterBootstrap.operatingMode ? afterBootstrap.operatingMode : '';

  if (!beforeEngine && afterEngine && afterMode === 'primary_engine') {
    return {
      message: 'Primary engine is now connected for this workspace.',
      tone: 'info',
      source: 'engine_state',
      priority: 'quiet',
      action: passiveEngineAction('View engine')
    };
  }

  if (beforeMode !== 'local_fallback' && afterMode === 'local_fallback') {
    return {
      message: 'Primary engine lost connection. ChipOS is using local fallback until you reconnect it.',
      tone: 'error',
      action: passiveEngineAction('Connect engine')
    };
  }

  if (beforeMode === 'local_fallback' && afterMode === 'primary_engine') {
    return {
      message:
        afterEngine && afterEngine.status === 'degraded'
          ? 'Primary engine is available again in degraded mode. ChipOS is back on the primary path for this workspace.'
          : 'Primary engine is available again. ChipOS is back on the primary path for this workspace.',
      tone: 'info',
      source: 'engine_state',
      priority: 'quiet',
      action: passiveEngineAction('View engine')
    };
  }

  if (
    beforeEngine &&
    afterEngine &&
    beforeEngine.status !== 'degraded' &&
    afterEngine.status === 'degraded'
  ) {
    return {
      message: 'Primary engine is degraded, but ChipOS is still using it for this workspace.',
      tone: 'info',
      source: 'engine_state',
      priority: 'quiet',
      action: passiveEngineAction('View engine')
    };
  }

  if (
    beforeEngine &&
    afterEngine &&
    beforeEngine.status === 'degraded' &&
    afterEngine.status === 'connected'
  ) {
    return {
      message: 'Primary engine is healthy again for this workspace.',
      tone: 'info',
      source: 'engine_state',
      priority: 'quiet',
      action: passiveEngineAction('View engine')
    };
  }

  return null;
}

function describeRecoveryStateChange(beforeBootstrap, afterBootstrap) {
  const beforeRecovery = beforeBootstrap && beforeBootstrap.recovery ? beforeBootstrap.recovery : null;
  const afterRecovery = afterBootstrap && afterBootstrap.recovery ? afterBootstrap.recovery : null;
  const beforeStatus = beforeRecovery && beforeRecovery.status ? beforeRecovery.status : 'healthy';
  const afterStatus = afterRecovery && afterRecovery.status ? afterRecovery.status : 'healthy';

  if (beforeStatus === afterStatus) return null;

  if (afterStatus === 'recovery_required') {
    return {
      message: 'Recovery needs attention before more live changes continue for this workspace.',
      tone: 'error',
      action: passiveRecoveryAction('Review recovery')
    };
  }

  if (afterStatus === 'rollback_available') {
    return {
      message:
        beforeStatus === 'recovery_required'
          ? 'Recovery attention has eased. A rollback target is available if the latest live change must be reverted.'
          : 'A rollback target is now available for this workspace if the latest live change must be reverted.',
      tone: 'info',
      source: 'recovery_state',
      priority: 'quiet',
      action: passiveRecoveryAction('View recovery')
    };
  }

  if (afterStatus === 'healthy') {
    return {
      message:
        beforeStatus === 'recovery_required'
          ? 'Recovery state is healthy again for this workspace.'
          : 'Rollback risk has cleared and recovery state is healthy again for this workspace.',
      tone: 'info',
      source: 'recovery_state',
      priority: 'quiet',
      action: passiveRecoveryAction('View recovery')
    };
  }

  return null;
}

function frontierShardLookup(snapshot) {
  const lookup = new Map();
  if (!snapshot || !Array.isArray(snapshot.shards)) return lookup;
  snapshot.shards.forEach(function (shard) {
    if (shard && shard.shardId) {
      lookup.set(String(shard.shardId), shard);
    }
  });
  return lookup;
}

function describeFrontierProgressChange(beforeSnapshot, afterSnapshot) {
  if (!beforeSnapshot || !afterSnapshot || !beforeSnapshot.frontier || !afterSnapshot.frontier) return null;
  if (String(beforeSnapshot.frontier.frontierId || '') !== String(afterSnapshot.frontier.frontierId || '')) return null;

  const frontierId = afterSnapshot.frontier.frontierId;

  if (beforeSnapshot.frontier.status !== 'completed' && afterSnapshot.frontier.status === 'completed') {
    return {
      message: 'ChipOS finished frontier "' + afterSnapshot.frontier.title + '".',
      tone: 'info',
      source: 'frontier_progress',
      priority: 'quiet',
      action: passiveFrontierAction('View frontier', frontierId)
    };
  }

  if (beforeSnapshot.frontier.status !== 'paused' && afterSnapshot.frontier.status === 'paused') {
    return {
      message: 'ChipOS paused frontier "' + afterSnapshot.frontier.title + '".',
      tone: 'info',
      source: 'frontier_progress',
      priority: 'quiet',
      action: passiveFrontierAction('View frontier', frontierId)
    };
  }

  if (
    beforeSnapshot.frontier.status === 'paused' &&
    afterSnapshot.frontier.status !== 'paused' &&
    afterSnapshot.frontier.status !== 'failed' &&
    afterSnapshot.frontier.status !== 'completed'
  ) {
    return {
      message: 'ChipOS resumed frontier "' + afterSnapshot.frontier.title + '".',
      tone: 'info',
      source: 'frontier_progress',
      priority: 'quiet',
      action: passiveFrontierAction('View frontier', frontierId)
    };
  }

  if (beforeSnapshot.frontier.status !== 'failed' && afterSnapshot.frontier.status === 'failed') {
    return {
      message: 'ChipOS needs attention before frontier "' + afterSnapshot.frontier.title + '" can continue.',
      tone: 'error',
      action: passiveFrontierAction('Review frontier', frontierId)
    };
  }

  const beforeShards = frontierShardLookup(beforeSnapshot);
  for (const shard of afterSnapshot.shards || []) {
    if (!shard || !shard.shardId) continue;
    const previous = beforeShards.get(String(shard.shardId));
    if (!previous) continue;

    if (previous.status !== 'failed' && shard.status === 'failed') {
      return {
        message: 'ChipOS could not finish frontier shard "' + shard.label + '".',
        tone: 'error',
        action: passiveFrontierAction(
          shard.lastTaskId ? 'Inspect task' : 'Review shard',
          frontierId,
          shard.shardId,
          shard.lastTaskId
        )
      };
    }

    if (previous.status !== 'merged' && shard.status === 'merged') {
      if (shard.validationStatus === 'validated') {
        return {
          message: 'ChipOS merged frontier shard "' + shard.label + '" cleanly.',
          tone: 'info',
          source: 'frontier_progress',
          priority: 'quiet',
          action: passiveFrontierAction('Review result', frontierId, shard.shardId, shard.lastTaskId)
        };
      }
      return {
        message:
          shard.validationStatus === 'heuristic_fallback'
            ? 'ChipOS merged frontier shard "' + shard.label + '" through a heuristic fallback. Review the result.'
            : 'ChipOS merged frontier shard "' + shard.label + '" with review issues. Review the result.',
        tone: 'info',
        source: 'frontier_progress',
        priority: 'quiet',
        action: passiveFrontierAction('Review result', frontierId, shard.shardId, shard.lastTaskId)
      };
    }
  }

  return null;
}

function selectPassiveBootstrapNotice(notices) {
  const available = (notices || []).filter(Boolean);
  const urgent = available.find(function (notice) {
    return notice && notice.priority !== 'quiet';
  });
  return urgent || available[0] || null;
}

function setupProgressSignature(snapshot) {
  if (!snapshot || !snapshot.plan) return '';
  return [
    snapshot.plan.status || '',
    snapshot.plan.percentComplete || 0,
    snapshot.plan.currentStepId || '',
    snapshot.plan.updatedAt || '',
    (snapshot.steps || []).map(function (step) {
      return [
        step.setupStepId || '',
        step.status || '',
        step.readiness || '',
        step.actionable ? '1' : '0',
        step.needsFounderAttention ? '1' : '0',
        step.updatedAt || ''
      ].join(':');
    }).join('|')
  ].join('#');
}

function describeSetupProgressChange(beforeSnapshot, afterSnapshot) {
  if (!beforeSnapshot || !afterSnapshot || !beforeSnapshot.plan || !afterSnapshot.plan) return null;
  const beforeHealthChecks = latestSetupHealthChecks(beforeSnapshot);
  const afterHealthChecks = latestSetupHealthChecks(afterSnapshot);

  if (beforeSnapshot.plan.status !== 'completed' && afterSnapshot.plan.status === 'completed') {
    return {
      message: 'ChipOS finished background setup for this workspace.',
      tone: 'info',
      source: 'setup_progress',
      priority: 'quiet',
      action: {
        label: 'Review setup',
        nextAction: {
          kind: 'review_setup',
          title: 'Review setup',
          detail: 'Inspect the completed background setup plan for this workspace.'
        }
      }
    };
  }

  if (beforeSnapshot.plan.status !== 'failed' && afterSnapshot.plan.status === 'failed') {
    return {
      message:
        afterSnapshot.plan.lastErrorSummary ||
        'ChipOS needs your attention before background setup can continue.',
      tone: 'error',
      action: {
        label: 'Review setup',
        nextAction: {
          kind: 'review_setup',
          title: 'Review setup',
          detail: 'Inspect the setup plan and see what ChipOS needs next.'
        }
      }
    };
  }

  if (afterHealthChecks) {
    const beforeRuntimeStatus = beforeHealthChecks ? beforeHealthChecks.localRuntimeStatus : 'missing';
    const afterRuntimeStatus = afterHealthChecks.localRuntimeStatus || 'missing';
    const beforeFastStatus = beforeHealthChecks ? beforeHealthChecks.localSmallModelStatus : 'missing';
    const afterFastStatus = afterHealthChecks.localSmallModelStatus || 'missing';
    const beforeStrongStatus = beforeHealthChecks ? beforeHealthChecks.localStrongModelStatus : 'missing';
    const afterStrongStatus = afterHealthChecks.localStrongModelStatus || 'missing';

    if (beforeRuntimeStatus !== afterRuntimeStatus) {
      const transitionMode = localPathTransitionMode(beforeRuntimeStatus, afterRuntimeStatus);
      return {
        message:
          transitionMode === 'bringup_started'
            ? 'Local runtime first local bring-up is now running.'
            : transitionMode === 'repair_started'
              ? 'Local runtime local path recovery is now running.'
              : transitionMode === 'ready'
                ? 'Local runtime completed its first local bring-up and is ready for local execution.'
                : transitionMode === 'recovered'
                  ? 'Local runtime completed local path recovery and is ready again.'
                  : 'Local runtime health is now ' + setupLocalStatusLabel(afterRuntimeStatus) + '.',
        tone: afterRuntimeStatus === 'degraded' || afterRuntimeStatus === 'disconnected' ? 'error' : 'info',
        source: 'setup_progress',
        priority: 'quiet',
        action:
          transitionMode === 'repair_started' || transitionMode === 'recovered' || transitionMode === 'repair_needed'
            ? passiveLocalPathAction('Repair local path', 'repair')
            : passiveLocalPathAction('Finish local setup', 'finish')
      };
    }
    if (beforeFastStatus !== afterFastStatus) {
      const transitionMode = localPathTransitionMode(beforeFastStatus, afterFastStatus);
      return {
        message:
          transitionMode === 'bringup_started'
            ? 'Local fast first local bring-up is now running.'
            : transitionMode === 'repair_started'
              ? 'Local fast local path recovery is now running.'
              : transitionMode === 'ready'
                ? 'Local fast completed its first local bring-up and is ready for local execution.'
                : transitionMode === 'recovered'
                  ? 'Local fast completed local path recovery and is ready again.'
                  : 'Local fast health is now ' + setupLocalStatusLabel(afterFastStatus) + '.',
        tone: afterFastStatus === 'degraded' || afterFastStatus === 'disconnected' ? 'error' : 'info',
        source: 'setup_progress',
        priority: 'quiet',
        action:
          transitionMode === 'repair_started' || transitionMode === 'recovered' || transitionMode === 'repair_needed'
            ? passiveLocalPathAction('Repair local path', 'repair')
            : passiveLocalPathAction('Finish local setup', 'finish')
      };
    }
    if (beforeStrongStatus !== afterStrongStatus) {
      const transitionMode = localPathTransitionMode(beforeStrongStatus, afterStrongStatus);
      return {
        message:
          transitionMode === 'bringup_started'
            ? 'Local strong first local bring-up is now running.'
            : transitionMode === 'repair_started'
              ? 'Local strong local path recovery is now running.'
              : transitionMode === 'ready'
                ? 'Local strong completed its first local bring-up and is ready for local execution.'
                : transitionMode === 'recovered'
                  ? 'Local strong completed local path recovery and is ready again.'
                  : 'Local strong health is now ' + setupLocalStatusLabel(afterStrongStatus) + '.',
        tone: afterStrongStatus === 'degraded' || afterStrongStatus === 'disconnected' ? 'error' : 'info',
        source: 'setup_progress',
        priority: 'quiet',
        action:
          transitionMode === 'repair_started' || transitionMode === 'recovered' || transitionMode === 'repair_needed'
            ? passiveLocalPathAction('Repair local path', 'repair')
            : passiveLocalPathAction('Finish local setup', 'finish')
      };
    }
  }

  const beforeSteps = setupStepLookup(beforeSnapshot);
  for (const step of afterSnapshot.steps || []) {
    if (!step || !step.setupStepId) continue;
    const previous = beforeSteps.get(String(step.setupStepId));
    if (!previous) continue;
    if (previous.status !== 'completed' && step.status === 'completed') {
      const completionMessage =
        setupLocalCompletionMessage(step) ||
        'ChipOS finished setup step "' + step.title + '".';
      return {
        message: completionMessage,
        tone: 'info',
        source: 'setup_progress',
        priority: 'quiet',
        action: {
          label: 'View step',
          setupStepId: step.setupStepId
        }
      };
    }
    if (!previous.needsFounderAttention && step.needsFounderAttention) {
      const attentionMessage =
        setupLocalAttentionMessage(step) ||
        'ChipOS needs your attention for setup step "' + step.title + '".';
      return {
        message: attentionMessage,
        tone: 'error',
        action: step.recommendedAction
          ? {
              label: step.recommendedAction.title,
              nextAction: step.recommendedAction,
              setupStepId: step.setupStepId
            }
          : {
              label: 'Review step',
              setupStepId: step.setupStepId
            }
      };
    }
  }

  return null;
}

async function refreshStarterSkillInstallOutcomes() {
  if (!state.companyId || !hasActiveAuth() || !setupHasStarterSkills(state.setupProgress)) return;
  const packageIds = setupStarterSkillPackageIds(state.setupProgress);
  const titleMap = starterSkillTitleMap(state.setupProgress);
  const stepIdMap = starterSkillStepIdMap(state.setupProgress);
  const beforeInstallations = (state.skillInstallations || []).slice();
  const beforeSignature = starterSkillInstallSignature(state.skillInstallations, packageIds);
  await refreshSkillInstallations();
  const afterSignature = starterSkillInstallSignature(state.skillInstallations, packageIds);
  if (beforeSignature !== afterSignature) {
    const notice = describeStarterSkillInstallOutcomeChange(
      beforeInstallations,
      state.skillInstallations,
      packageIds,
      titleMap,
      stepIdMap
    );
    render();
    if (notice) {
      if (notice.priority === 'quiet') {
        pushBackgroundActivity(notice);
      } else {
        setTaskStatus(notice.message, notice.tone);
        if (notice.action) {
          setTaskStatusAction(notice.action);
        }
      }
    }
    if (state.guidance) {
      await refreshGuidance();
      render();
    }
  }
}

async function refreshPassiveSetupProgress() {
  if (!state.companyId || !state.workspaceId || !hasActiveAuth() || !state.setupProgress) return;
  const previousSnapshot = state.setupProgress;
  const previousSignature = setupProgressSignature(previousSnapshot);
  const nextSnapshot = await requestJson(setupPath());
  const nextSignature = setupProgressSignature(nextSnapshot);
  if (previousSignature === nextSignature) return;
  await syncSetupProgressSnapshot(nextSnapshot, {
    refreshGuidanceToo: false
  });
  const notice = describeSetupProgressChange(previousSnapshot, nextSnapshot);
  if (notice) {
    render();
    if (notice.priority === 'quiet') {
      pushBackgroundActivity(notice);
    } else {
      setTaskStatus(notice.message, notice.tone);
      if (notice.action) {
        setTaskStatusAction(notice.action);
      }
    }
  }
  if (state.guidance) {
    await refreshGuidance();
    render();
  }
}

async function refreshPassiveEngineState() {
  if (!state.companyId || !state.workspaceId || !hasActiveAuth() || !state.bootstrap) return;
  const previousBootstrap = state.bootstrap;
  const previousSignature = [
    engineStateSignature(previousBootstrap),
    recoveryStateSignature(previousBootstrap)
  ].join('#');
  const nextBootstrap = await requestJson(bootstrapPath({ includeHistory: false }));
  const nextSignature = [
    engineStateSignature(nextBootstrap),
    recoveryStateSignature(nextBootstrap)
  ].join('#');
  if (previousSignature === nextSignature) return;
  state.bootstrap = {
    ...nextBootstrap,
    messages: state.channelMessages.slice(),
    hasOlderMessages: Boolean(state.messagePaging.hasMore),
    recentTasks: state.recentTasks.slice(),
    hasOlderTasks: Boolean(state.taskPaging.hasMore)
  };
  state.channelIdOverride =
    nextBootstrap && nextBootstrap.channel && nextBootstrap.channel.channelId
      ? nextBootstrap.channel.channelId
      : state.channelIdOverride;
  render();
  const notice = selectPassiveBootstrapNotice([
    describeRecoveryStateChange(previousBootstrap, nextBootstrap),
    describeEngineStateChange(previousBootstrap, nextBootstrap),
    describeLocalEngineStateChange(previousBootstrap, nextBootstrap)
  ]);
  if (notice) {
    if (notice.priority === 'quiet') {
      pushBackgroundActivity(notice);
    } else {
      setTaskStatus(notice.message, notice.tone);
      if (notice.action) {
        setTaskStatusAction(notice.action);
      }
    }
  }
  if (state.guidance) {
    await refreshGuidance();
    render();
  }
}

async function refreshPassiveFrontierProgress() {
  if (!state.companyId || !state.workspaceId || !hasActiveAuth() || !state.selectedFrontierId || !state.frontierSnapshot) return;
  const previousSnapshot = state.frontierSnapshot;
  const previousSignature = frontierProgressSignature(previousSnapshot);
  await refreshFrontiers({
    renderAfter: false,
    loadDetail: true
  });
  const nextSnapshot = state.frontierSnapshot;
  const nextSignature = frontierProgressSignature(nextSnapshot);
  if (previousSignature === nextSignature) return;
  render();
  const notice = describeFrontierProgressChange(previousSnapshot, nextSnapshot);
  if (notice) {
    if (notice.priority === 'quiet') {
      pushBackgroundActivity(notice);
    } else {
      setTaskStatus(notice.message, notice.tone);
      if (notice.action) {
        setTaskStatusAction(notice.action);
      }
    }
  }
}

async function runPassiveRefreshCycle(timerKey, loadingKey, shouldSkip, refreshNow, reschedule) {
  state[timerKey] = 0;
  if (state[loadingKey] || (shouldSkip && shouldSkip())) return;
  state[loadingKey] = true;
  try {
    await refreshNow();
  } finally {
    state[loadingKey] = false;
    reschedule();
  }
}

function scheduleStarterSkillInstallOutcomeRefresh() {
  clearStarterSkillInstallOutcomeRefresh();
  if (!hasInstallingStarterSkillInstall(state.setupProgress)) return;
  state.skillInstallRefreshTimer = setTimeout(async function () {
    await runPassiveRefreshCycle(
      'skillInstallRefreshTimer',
      'skillInstallRefreshLoading',
      function () { return false; },
      async function () {
        await refreshStarterSkillInstallOutcomes();
      },
      scheduleStarterSkillInstallOutcomeRefresh
    );
  }, STARTER_SKILL_INSTALL_REFRESH_MS);
}

function scheduleSetupProgressRefresh() {
  clearSetupProgressRefresh();
  if (!hasActiveRunningSetup(state.setupProgress)) return;
  state.setupProgressRefreshTimer = setTimeout(async function () {
    await runPassiveRefreshCycle(
      'setupProgressRefreshTimer',
      'setupProgressRefreshLoading',
      function () { return state.setupDispatching; },
      async function () {
        await refreshPassiveSetupProgress();
      },
      scheduleSetupProgressRefresh
    );
  }, SETUP_PROGRESS_REFRESH_MS);
}

function scheduleEngineStateRefresh() {
  clearEngineStateRefresh();
  if (!state.bootstrap || !hasActiveAuth()) return;
  state.engineStateRefreshTimer = setTimeout(async function () {
    await runPassiveRefreshCycle(
      'engineStateRefreshTimer',
      'engineStateRefreshLoading',
      function () { return state.loading; },
      async function () {
        await refreshPassiveEngineState();
      },
      scheduleEngineStateRefresh
    );
  }, ENGINE_STATE_REFRESH_MS);
}

function scheduleFrontierProgressRefresh() {
  clearFrontierProgressRefresh();
  if (!state.selectedFrontierId || !state.frontierSnapshot || !hasActiveAuth()) return;
  state.frontierProgressRefreshTimer = setTimeout(async function () {
    await runPassiveRefreshCycle(
      'frontierProgressRefreshTimer',
      'frontierProgressRefreshLoading',
      function () { return state.frontierActionLoading || state.frontiersLoading || state.frontierSnapshotLoading; },
      async function () {
        await refreshPassiveFrontierProgress();
      },
      scheduleFrontierProgressRefresh
    );
  }, FRONTIER_PROGRESS_REFRESH_MS);
}

async function syncSetupProgressSnapshot(snapshot, options) {
  state.setupProgress = snapshot;
  if (state.companyId && hasActiveAuth()) {
    await refreshSkillInstallations();
  } else {
    state.skillInstallations = [];
  }
  scheduleStarterSkillInstallOutcomeRefresh();
  scheduleSetupProgressRefresh();
  scheduleEngineStateRefresh();
  scheduleFrontierProgressRefresh();
  if (options && options.refreshGuidanceToo && state.guidance) {
    await refreshGuidance();
  }
}

async function applySetupProgressSnapshot(snapshot, options) {
  if (snapshot) {
    await syncSetupProgressSnapshot(snapshot, options);
  } else {
    if (!state.companyId || !state.workspaceId || !hasActiveAuth()) return;
    await syncSetupProgressSnapshot(await requestJson(setupPath()), options);
  }
}

function applyVerifiedPrimaryEngine(engine) {
  if (!state.bootstrap || !engine) return;
  const currentEngines = state.bootstrap.engines ? state.bootstrap.engines.slice() : [];
  const existingIndex = currentEngines.findIndex(function (entry) {
    if (!entry) return false;
    if (entry.engineId && entry.engineId === engine.engineId) return true;
    return entry.kind === engine.kind && (entry.kind === 'codex' || entry.kind === 'claude_code');
  });
  if (existingIndex >= 0) {
    currentEngines[existingIndex] = engine;
  } else {
    currentEngines.push(engine);
  }
  state.bootstrap = {
    ...state.bootstrap,
    primaryEngine: engine,
    engines: currentEngines,
    operatingMode: operatingModeForEngine(engine)
  };
  scheduleEngineStateRefresh();
}

async function applyKnownSkillInstallation(installation, options) {
  if (!installation) return;
  mergeSkillInstallation(installation);
  render();
  scheduleStarterSkillInstallOutcomeRefresh();

  const refreshGuidanceToo = !options || options.refreshGuidanceToo !== false;
  const ensureSetupProgress = Boolean(options && options.ensureSetupProgress);

  if (ensureSetupProgress && !state.setupProgress) {
    await applySetupProgressSnapshot(null, {
      refreshGuidanceToo: refreshGuidanceToo
    });
    render();
    return;
  }

  if (refreshGuidanceToo && state.guidance) {
    await refreshGuidance();
    render();
  }
}

async function applyKnownTaskUpdate(task, options) {
  if (!task || !task.taskId) return;
  if (options && options.selectTask) {
    state.selectedTaskId = task.taskId;
  }
  await applyTaskToVisibleState(task);
  if (state.workerSessionsLoaded || state.selectedWorkerSessionId) {
    await refreshWorkerSessions();
  }
  const detailTaskId =
    options && options.selectTask
      ? task.taskId
      : options && options.detailTaskId
        ? options.detailTaskId
        : '';
  if (detailTaskId) {
    await loadTaskDetail(detailTaskId, true);
  }
  if (
    state.selectedFrontierId &&
    task.request &&
    task.request.metadata &&
    String(task.request.metadata.frontierId || '') === state.selectedFrontierId
  ) {
    await loadFrontierSnapshot(state.selectedFrontierId, true);
  }
}

async function revealSetupStep(setupStepId, options) {
  if (!setupStepId) return false;
  let element = findSetupStepElement(setupStepId);
  if (!element && options && options.refreshFirst) {
    await refreshSetup(Boolean(options.refreshGuidanceToo));
    render();
    element = findSetupStepElement(setupStepId);
  }
  if (!element || !element.scrollIntoView) return false;
  element.scrollIntoView({ behavior: 'smooth', block: 'center' });
  return true;
}

async function revealStarterSkillArtifact(packageId, options) {
  if (!packageId) return false;
  let element = findStarterSkillElement(packageId);
  if (!element && options && options.refreshFirst) {
    await refreshSetup(Boolean(options.refreshGuidanceToo));
    render();
    element = findStarterSkillElement(packageId);
  }
  if (!element || !element.scrollIntoView) {
    if (options && options.setupStepId) {
      return revealSetupStep(options.setupStepId, options);
    }
    return false;
  }
  element.scrollIntoView({ behavior: 'smooth', block: 'center' });
  return true;
}

async function revealImportedSkillInstallation(installationId, options) {
  if (!installationId) return false;
  let element = findImportedSkillElement(installationId);
  if (!element && options && options.refreshFirst) {
    await refreshSkillInstallations();
    render();
    element = findImportedSkillElement(installationId);
  }
  if (!element || !element.scrollIntoView) {
    const host = $('imported-skills');
    if (!host || !host.scrollIntoView) return false;
    host.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return true;
  }
  element.scrollIntoView({ behavior: 'smooth', block: 'center' });
  return true;
}

function findFrontierShardElement(shardId) {
  return Array.from(document.querySelectorAll('[data-frontier-shard-card-id]')).find(function (element) {
    return element.getAttribute('data-frontier-shard-card-id') === shardId;
  }) || null;
}

async function revealFrontierShard(frontierId, shardId, options) {
  const targetFrontierId = frontierId || state.selectedFrontierId;
  if (!targetFrontierId) return false;
  await loadFrontierSnapshot(targetFrontierId, true);
  if (shardId) {
    state.selectedFrontierShardId = shardId;
  }
  render();
  let element = shardId ? findFrontierShardElement(shardId) : null;
  if (!element && options && options.refreshFirst) {
    await loadFrontierSnapshot(targetFrontierId, true);
    if (shardId) {
      state.selectedFrontierShardId = shardId;
    }
    render();
    element = shardId ? findFrontierShardElement(shardId) : null;
  }
  if (!element) {
    element = $('frontier-detail');
  }
  if (!element || !element.scrollIntoView) return false;
  element.scrollIntoView({ behavior: 'smooth', block: 'center' });
  return true;
}

async function inspectWorkflowMemoryTask(frontierId, shardId, taskId) {
  const targetFrontierId = frontierId || state.selectedFrontierId;
  const targetShardId = shardId || '';
  let resolvedTaskId = taskId || '';

  if (targetFrontierId) {
    await revealFrontierShard(targetFrontierId, targetShardId, {
      refreshFirst: true
    });
    if (!resolvedTaskId && state.frontierSnapshot && Array.isArray(state.frontierSnapshot.shards)) {
      const shard = (state.frontierSnapshot.shards || []).find(function (entry) {
        return entry && entry.shardId === targetShardId;
      }) || null;
      resolvedTaskId = shard && shard.lastTaskId ? String(shard.lastTaskId) : '';
    }
  }

  if (!resolvedTaskId) {
    setTaskStatus('No linked task is stored for this workflow note yet. Frontier review details are ready below.', 'info');
    return false;
  }

  await loadTaskDetail(resolvedTaskId);
  if ($('task-detail') && $('task-detail').scrollIntoView) {
    $('task-detail').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  setTaskStatus('Workflow task details are ready below.', 'info');
  return true;
}

async function runTaskStatusAction(action) {
  if (!action) return;
  if (action.nextAction) {
    await performNextAction(action.nextAction);
    if (action.starterSkillPackageId) {
      const revealedStarterSkill = await revealStarterSkillArtifact(action.starterSkillPackageId, {
        refreshFirst: true,
        refreshGuidanceToo: true,
        setupStepId: action.setupStepId
      });
      if (revealedStarterSkill) {
        setTaskStatus('Prepared starter skill details are ready below.', 'info');
      }
    }
    return;
  }
  if (action.frontierId || action.frontierShardId || action.frontierTaskId) {
    const revealedFrontier = await revealFrontierShard(action.frontierId, action.frontierShardId, {
      refreshFirst: true
    });
    if (action.frontierTaskId) {
      await loadTaskDetail(action.frontierTaskId);
      if ($('task-detail') && $('task-detail').scrollIntoView) {
        $('task-detail').scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setTaskStatus('Frontier task details are ready below.', 'info');
      return;
    }
    if (revealedFrontier) {
      setTaskStatus('Frontier review details are ready below.', 'info');
    }
    return;
  }
  if (action.starterSkillPackageId) {
    const revealedStarterSkill = await revealStarterSkillArtifact(action.starterSkillPackageId, {
      refreshFirst: true,
      refreshGuidanceToo: true,
      setupStepId: action.setupStepId
    });
    if (revealedStarterSkill) {
      setTaskStatus('Prepared starter skill details are ready below.', 'info');
    }
    return;
  }
  if (action.setupStepId) {
    const revealed = await revealSetupStep(action.setupStepId, {
      refreshFirst: true,
      refreshGuidanceToo: true
    });
    if (revealed) {
      setTaskStatus('Background setup details are ready below.', 'info');
    }
  }
}

async function handleTaskStatusAction() {
  const action = state.taskStatusAction;
  if (!action) return;
  setTaskStatusAction(null);
  await runTaskStatusAction(action);
}

function applyActiveProjectContext(project, channel) {
  if (!project || !channel) return;
  state.channelIdOverride = channel.channelId;
  resetChannelScopedState();
  if (state.bootstrap) {
    const installReadiness = state.bootstrap.installReadiness || null;
    const projectBound =
      Boolean(channel.boundProjectId) &&
      Boolean(project.projectId) &&
      channel.boundProjectId === project.projectId;
    state.bootstrap = {
      ...state.bootstrap,
      channel: channel,
      project: project,
      workerSession: null,
      messages: [],
      hasOlderMessages: false,
      recentTasks: [],
      hasOlderTasks: false,
      ready: Boolean(
        installReadiness &&
          installReadiness.canChat &&
          installReadiness.ownerClaimed &&
          projectBound
      )
    };
  }
  state.channelMessages = [];
  state.messagePaging = { hasMore: false, loading: false };
  state.recentTasks = [];
  state.taskPaging = { hasMore: false, loading: false };
}

async function applyActivatedProjectResult(activated) {
  if (!activated || !activated.project || !activated.channel) return;
  upsertKnownChannel(activated.channel);
  applyActiveProjectContext(activated.project, activated.channel);
  await Promise.all([
    refreshChannels(),
    loadVisibleChannelHistory(),
    applySetupProgressSnapshot(null, {
      refreshGuidanceToo: true
    })
  ]);
}

async function applyActivatedChannelResult(activated) {
  if (!activated || !activated.project || !activated.channel) return;
  upsertKnownChannel(activated.channel);
  applyActiveProjectContext(activated.project, activated.channel);
  await Promise.all([
    loadVisibleChannelHistory(),
    refreshGuidance()
  ]);
}

function compareChannels(left, right) {
  const leftDepth = left && left.parentChannelId ? 1 : 0;
  const rightDepth = right && right.parentChannelId ? 1 : 0;
  if (leftDepth !== rightDepth) return leftDepth - rightDepth;
  return String(left && left.createdAt ? left.createdAt : '').localeCompare(String(right && right.createdAt ? right.createdAt : ''));
}

function upsertKnownChannel(channel) {
  if (!channel) return;
  state.channels = state.channels
    .filter(function (entry) {
      return entry.channelId !== channel.channelId;
    })
    .concat([channel])
    .sort(compareChannels);
}

async function loadVisibleChannelHistory() {
  const channelId = activeChannelId();
  const projectId = activeProjectId();
  if (!state.companyId || !state.workspaceId || !channelId || !projectId || !hasActiveAuth()) {
    state.channelMessages = [];
    state.messagePaging = { hasMore: false, loading: false };
    state.recentTasks = [];
    state.taskPaging = { hasMore: false, loading: false };
    return;
  }
  const [messagePage, taskPage] = await Promise.all([
    requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/channels/' +
        encodeURIComponent(channelId) +
        '/messages?limit=' +
        CHANNEL_MESSAGE_PAGE_SIZE
    ),
    requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/tasks?workspaceId=' +
        encodeURIComponent(state.workspaceId) +
        '&channelId=' +
        encodeURIComponent(channelId) +
        '&projectId=' +
        encodeURIComponent(projectId) +
        '&limit=' +
        BOOTSTRAP_TASK_LIMIT
    )
  ]);
  state.channelMessages = messagePage && messagePage.messages ? messagePage.messages.slice() : [];
  state.messagePaging = {
    hasMore: Boolean(messagePage && messagePage.hasMore),
    loading: false
  };
  state.recentTasks = taskPage && taskPage.tasks ? taskPage.tasks.slice() : [];
  state.taskPaging = {
    hasMore: Boolean(taskPage && taskPage.hasMore),
    loading: false
  };
}

async function refreshSetup(refreshGuidanceToo) {
  if (!state.companyId || !state.workspaceId || !hasActiveAuth()) return;
  await applySetupProgressSnapshot(null, {
    refreshGuidanceToo: Boolean(refreshGuidanceToo)
  });
}

async function approveStarterSkillInstall(packageId, title) {
  if (!state.companyId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  const skillTitle = title || packageId;
  setTaskStatus('Queueing starter skill "' + skillTitle + '" for installation...', 'info');
  try {
    const installation = await requestJson(
      '/companies/' + encodeURIComponent(state.companyId) + '/skills/install',
      {
        method: 'POST',
        body: {
          packageId: packageId,
          source: 'official',
          status: 'installing'
        }
      }
    );
    await applyKnownSkillInstallation(installation, {
      ensureSetupProgress: true,
      refreshGuidanceToo: true
    });
    setTaskStatus('Starter skill "' + skillTitle + '" is queued for installation.', 'info');
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not queue this starter skill.', 'error');
  }
}

async function reviewImportedSkillAdapter(installationId, title) {
  if (!state.companyId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  const skillTitle = title || installationId;
  setTaskStatus('Running adapter review for "' + skillTitle + '"...', 'info');
  try {
    const installation = await requestJson(
      '/companies/' + encodeURIComponent(state.companyId) + '/skills/' + encodeURIComponent(installationId) + '/review-adapter',
      {
        method: 'POST',
        body: {
          promoteInstalled: true
        }
      }
    );
    await applyKnownSkillInstallation(installation, {
      ensureSetupProgress: false,
      refreshGuidanceToo: true
    });
    setTaskStatus('Adapter review finished for "' + skillTitle + '".', 'info');
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not review this imported skill.', 'error');
  }
}

async function importOpenClawSkillFromForm() {
  if (!state.companyId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  const referenceInput = $('imported-skill-reference');
  const reference = String(referenceInput && referenceInput.value ? referenceInput.value : '').trim();
  if (!reference) {
    setTaskStatus('Enter a local path or https reference first.', 'error');
    return;
  }
  setTaskStatus('Importing OpenClaw skill metadata...', 'info');
  $('import-openclaw-skill-button').disabled = true;
  try {
    const installation = await requestJson(
      '/companies/' + encodeURIComponent(state.companyId) + '/skills/import/openclaw',
      {
        method: 'POST',
        body: {
          reference: reference
        }
      }
    );
    if (referenceInput) {
      referenceInput.value = '';
    }
    await applyKnownSkillInstallation(installation, {
      ensureSetupProgress: false,
      refreshGuidanceToo: true
    });
    setTaskStatus('Imported OpenClaw skill metadata. Review it in the Imported Skills panel.', 'info');
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not import this OpenClaw skill.', 'error');
  } finally {
    $('import-openclaw-skill-button').disabled = false;
  }
}

async function resumeSetup() {
  if (!state.companyId || !state.workspaceId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  setTaskStatus('Resuming structured background setup...', 'info');
  try {
    const snapshot = await requestJson(
      '/companies/' + encodeURIComponent(state.companyId) + '/setup/resume',
      {
        method: 'POST',
        body: {
          workspaceId: state.workspaceId
        }
      }
    );
    await applySetupProgressSnapshot(snapshot, {
      refreshGuidanceToo: Boolean(state.guidance)
    });
    render();
    setTaskStatus('Background setup is running again.', 'info');
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not resume background setup.', 'error');
  }
}

async function pauseSetup() {
  if (!state.companyId || !state.workspaceId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  setTaskStatus('Pausing background setup...', 'info');
  try {
    const snapshot = await requestJson(
      '/companies/' + encodeURIComponent(state.companyId) + '/setup/pause',
      {
        method: 'POST',
        body: {
          workspaceId: state.workspaceId
        }
      }
    );
    await applySetupProgressSnapshot(snapshot, {
      refreshGuidanceToo: Boolean(state.guidance)
    });
    render();
    setTaskStatus('Background setup is paused.', 'info');
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not pause background setup.', 'error');
  }
}

async function dispatchSetupExecution(options) {
  if (!state.companyId || !state.workspaceId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  const automatic = Boolean(options && options.automatic);
  state.setupDispatching = true;
  if (!automatic) {
    setTaskStatus('Dispatching the next setup task through ChipOS...', 'info');
  }
  try {
    const result = await requestJson(
      '/companies/' + encodeURIComponent(state.companyId) + '/setup/dispatch',
      {
        method: 'POST',
        body: {
          workspaceId: state.workspaceId,
          channelId: state.channelIdOverride || undefined,
          automatic: automatic
        }
      }
    );
    await applySetupProgressSnapshot(result.snapshot || null, {
      refreshGuidanceToo: true
    });
    if (result.task) {
      await applyKnownTaskUpdate(result.task, {
        selectTask: true
      });
    }
    if (!automatic) {
      setTaskStatus(
        result.task && result.task.status === 'completed'
          ? 'ChipOS finished the next setup task.'
          : 'ChipOS dispatched the next setup task.',
        'info'
      );
    }
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not dispatch the next setup task.', 'error');
  } finally {
    state.setupDispatching = false;
    render();
  }
}

async function refreshChannels() {
  if (!state.companyId || !state.workspaceId || !hasActiveAuth()) return;
  state.channelsLoading = true;
  try {
    const response = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/channels?workspaceId=' +
        encodeURIComponent(state.workspaceId)
    );
    state.channels = response.channels || [];
  } finally {
    state.channelsLoading = false;
  }
}

async function loadFrontierSnapshot(frontierId, silent) {
  if (!state.companyId || !frontierId || !hasActiveAuth()) {
    state.selectedFrontierId = '';
    state.selectedFrontierShardId = '';
    state.frontierSnapshot = null;
    state.frontierMemory = [];
    state.workflowMemory = [];
    state.frontierSnapshotLoading = false;
    state.frontierMemoryLoading = false;
    state.frontierMemoryError = '';
    state.workflowMemoryLoading = false;
    state.workflowMemoryError = '';
    state.workflowMemoryPaging = { hasMore: false, loading: false, nextCursor: '' };
    if (!silent) render();
    return;
  }
  state.selectedFrontierId = frontierId;
  state.frontierSnapshotLoading = true;
  if (!silent) render();
  try {
    state.frontierSnapshot = await requestJson(frontierDetailPath(frontierId));
    state.selectedFrontierShardId = frontierPreferredReviewShardId(
      state.frontierSnapshot,
      state.selectedFrontierShardId
    );
    if (state.frontierSnapshot && state.frontierSnapshot.frontier) {
      upsertKnownFrontier(state.frontierSnapshot.frontier);
    }
    if (state.frontierSnapshot && state.frontierSnapshot.coverage) {
      upsertKnownFrontierCoverage(state.frontierSnapshot.coverage);
    }
    await loadFrontierMemory(frontierId, true);
  } catch (error) {
    state.frontierSnapshot = null;
    state.frontierMemory = [];
    state.frontierMemoryError = '';
    setTaskStatus(error && error.message ? error.message : 'Could not inspect this frontier.', 'error');
  } finally {
    state.frontierSnapshotLoading = false;
    scheduleFrontierProgressRefresh();
    if (!silent) render();
  }
}

async function loadFrontierMemory(frontierId, silent) {
  if (!state.companyId || !frontierId || !hasActiveAuth()) {
    state.frontierMemory = [];
    state.frontierMemoryLoading = false;
    state.frontierMemoryError = '';
    if (!silent) render();
    return;
  }
  state.frontierMemoryLoading = true;
  state.frontierMemoryError = '';
  if (!silent) render();
  try {
    const response = await requestJson(frontierMemoryPath(frontierId));
    state.frontierMemory = Array.isArray(response && response.nodes) ? response.nodes : [];
  } catch (error) {
    state.frontierMemory = [];
    state.frontierMemoryError = error && error.message ? error.message : 'Could not load frontier review history.';
  } finally {
    state.frontierMemoryLoading = false;
    if (!silent) render();
  }
}

async function dispatchFrontierExecution(frontierId) {
  if (!state.companyId || !frontierId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  state.frontierActionLoading = true;
  render();
  setTaskStatus('Dispatching the next frontier shard...', 'info');
  try {
    const result = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/frontiers/' +
        encodeURIComponent(frontierId) +
        '/dispatch',
      {
        method: 'POST',
        body: {
          channelId: activeChannelId() || undefined,
          automatic: false
        }
      }
    );
    if (result && result.frontier) {
      upsertKnownFrontier(result.frontier);
    }
    if (result && result.coverage) {
      upsertKnownFrontierCoverage(result.coverage);
    }
    if (result && result.task) {
      await applyKnownTaskUpdate(result.task, {
        selectTask: result.task.status !== 'completed'
      });
    }
    await loadFrontierSnapshot(frontierId, true);
    render();
    setTaskStatus(
      result && result.task && result.task.status === 'completed'
        ? 'ChipOS finished one frontier shard immediately.'
        : 'ChipOS dispatched the next frontier shard.',
      'info'
    );
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not dispatch the next frontier shard.', 'error');
  } finally {
    state.frontierActionLoading = false;
    render();
  }
}

async function validateFrontierShard(frontierId, shardId) {
  if (!state.companyId || !frontierId || !shardId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  state.frontierActionLoading = true;
  render();
  setTaskStatus('Validating the completed frontier shard...', 'info');
  try {
    const result = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/frontiers/' +
        encodeURIComponent(frontierId) +
        '/validate',
      {
        method: 'POST',
        body: {
          shardId: shardId
        }
      }
    );
    if (result && result.frontier) {
      upsertKnownFrontier(result.frontier);
    }
    await loadFrontierSnapshot(frontierId, true);
    render();
    setTaskStatus(
      result && result.validationStatus === 'validated'
        ? 'Frontier shard validated cleanly.'
        : 'Frontier shard validated with review notes.',
      result && result.validationStatus === 'validated' ? 'info' : 'error'
    );
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not validate this frontier shard.', 'error');
  } finally {
    state.frontierActionLoading = false;
    render();
  }
}

async function mergeFrontierShard(frontierId, shardId) {
  if (!state.companyId || !frontierId || !shardId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  state.frontierActionLoading = true;
  render();
  setTaskStatus('Merging this frontier shard into coverage memory...', 'info');
  try {
    const result = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/frontiers/' +
        encodeURIComponent(frontierId) +
        '/merge',
      {
        method: 'POST',
        body: {
          shardId: shardId
        }
      }
    );
    if (result && result.frontier) {
      upsertKnownFrontier(result.frontier);
    }
    if (result && result.coverage) {
      upsertKnownFrontierCoverage(result.coverage);
    }
    await loadFrontierSnapshot(frontierId, true);
    render();
    setTaskStatus('Frontier shard merged into coverage memory.', 'info');
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not merge this frontier shard.', 'error');
  } finally {
    state.frontierActionLoading = false;
    render();
  }
}

async function retryFrontierShard(frontierId, shardId) {
  if (!state.companyId || !frontierId || !shardId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  state.frontierActionLoading = true;
  render();
  setTaskStatus('Queueing this failed frontier shard for a bounded retry...', 'info');
  try {
    const result = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/frontiers/' +
        encodeURIComponent(frontierId) +
        '/retry',
      {
        method: 'POST',
        body: {
          shardId: shardId
        }
      }
    );
    if (result && result.frontier) {
      upsertKnownFrontier(result.frontier);
    }
    if (result && result.coverage) {
      upsertKnownFrontierCoverage(result.coverage);
    }
    await loadFrontierSnapshot(frontierId, true);
    state.selectedFrontierShardId = shardId;
    render();
    setTaskStatus('ChipOS queued this frontier shard for another bounded run.', 'info');
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not retry this frontier shard.', 'error');
  } finally {
    state.frontierActionLoading = false;
    render();
  }
}

async function skipFrontierShard(frontierId, shardId) {
  if (!state.companyId || !frontierId || !shardId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  state.frontierActionLoading = true;
  render();
  setTaskStatus('Skipping this frontier shard so ChipOS can continue with the remaining bounded work...', 'info');
  try {
    const result = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/frontiers/' +
        encodeURIComponent(frontierId) +
        '/skip',
      {
        method: 'POST',
        body: {
          shardId: shardId
        }
      }
    );
    if (result && result.frontier) {
      upsertKnownFrontier(result.frontier);
    }
    if (result && result.coverage) {
      upsertKnownFrontierCoverage(result.coverage);
    }
    await loadFrontierSnapshot(frontierId, true);
    state.selectedFrontierShardId = shardId;
    render();
    setTaskStatus('ChipOS skipped this frontier shard and updated the frontier plan.', 'info');
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not skip this frontier shard.', 'error');
  } finally {
    state.frontierActionLoading = false;
    render();
  }
}

async function pauseFrontier(frontierId) {
  if (!state.companyId || !frontierId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  state.frontierActionLoading = true;
  render();
  setTaskStatus('Pausing bounded frontier work for this workspace...', 'info');
  try {
    const snapshot = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/frontiers/' +
        encodeURIComponent(frontierId) +
        '/pause',
      {
        method: 'POST'
      }
    );
    state.frontierSnapshot = snapshot;
    state.selectedFrontierId = frontierId;
    state.selectedFrontierShardId = frontierPreferredReviewShardId(snapshot, state.selectedFrontierShardId);
    if (snapshot && snapshot.frontier) {
      upsertKnownFrontier(snapshot.frontier);
    }
    if (snapshot && snapshot.coverage) {
      upsertKnownFrontierCoverage(snapshot.coverage);
    }
    scheduleFrontierProgressRefresh();
    render();
    setTaskStatus('ChipOS paused this frontier until you resume it.', 'info');
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not pause this frontier.', 'error');
  } finally {
    state.frontierActionLoading = false;
    render();
  }
}

async function resumeFrontier(frontierId) {
  if (!state.companyId || !frontierId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  state.frontierActionLoading = true;
  render();
  setTaskStatus('Resuming bounded frontier work for this workspace...', 'info');
  try {
    const snapshot = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/frontiers/' +
        encodeURIComponent(frontierId) +
        '/resume',
      {
        method: 'POST'
      }
    );
    state.frontierSnapshot = snapshot;
    state.selectedFrontierId = frontierId;
    state.selectedFrontierShardId = frontierPreferredReviewShardId(snapshot, state.selectedFrontierShardId);
    if (snapshot && snapshot.frontier) {
      upsertKnownFrontier(snapshot.frontier);
    }
    if (snapshot && snapshot.coverage) {
      upsertKnownFrontierCoverage(snapshot.coverage);
    }
    scheduleFrontierProgressRefresh();
    render();
    setTaskStatus('ChipOS resumed this frontier and can continue bounded shard work.', 'info');
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not resume this frontier.', 'error');
  } finally {
    state.frontierActionLoading = false;
    render();
  }
}

async function triageFrontierShard(frontierId, shardId, reviewDecision, reviewNote) {
  if (!state.companyId || !frontierId || !shardId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  state.frontierActionLoading = true;
  render();
  setTaskStatus(
    reviewDecision === 'safe_to_continue'
      ? 'Marking this frontier shard safe to continue past...'
      : 'Marking this frontier shard for manual follow-up...',
    'info'
  );
  try {
    const result = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/frontiers/' +
        encodeURIComponent(frontierId) +
        '/triage',
      {
        method: 'POST',
        body: {
          shardId: shardId,
          reviewDecision: reviewDecision,
          reviewNote: reviewNote || undefined
        }
      }
    );
    if (result && result.frontier) {
      upsertKnownFrontier(result.frontier);
    }
    if (result && result.coverage) {
      upsertKnownFrontierCoverage(result.coverage);
    }
    await loadFrontierSnapshot(frontierId, true);
    state.selectedFrontierShardId = shardId;
    render();
    setTaskStatus(
      reviewDecision === 'safe_to_continue'
        ? 'ChipOS can continue bounded frontier work past this shard.'
        : 'This frontier shard is now marked for manual follow-up.',
      'info'
    );
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not update frontier review state.', 'error');
  } finally {
    state.frontierActionLoading = false;
    render();
  }
}

async function createFrontierFromForm() {
  if (!state.companyId || !state.workspaceId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  const title = $('frontier-title').value.trim();
  const kind = $('frontier-kind').value || 'custom';
  const shardStrategy = $('frontier-strategy').value || 'manual';
  const sourceLabel = $('frontier-source-label').value.trim();
  const objective = $('frontier-objective').value.trim();
  const shardSeedText = $('frontier-shards').value;
  if (!title || !objective) {
    setTaskStatus('Frontier title and objective are required.', 'error');
    return;
  }
  let shards = [];
  try {
    shards = parseFrontierSeedText(shardSeedText);
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not read the manual shard list.', 'error');
    return;
  }
  const button = $('create-frontier-button');
  button.disabled = true;
  setTaskStatus('Creating bounded frontier work for this workspace...', 'info');
  try {
    const frontier = await requestJson(
      '/companies/' + encodeURIComponent(state.companyId) + '/frontiers',
      {
        method: 'POST',
        body: {
          workspaceId: state.workspaceId,
          kind: kind,
          title: title,
          objective: objective,
          shardStrategy: shardStrategy,
          sourceLabel: sourceLabel || undefined
        }
      }
    );
    if (shards.length) {
      await requestJson(
        '/companies/' +
          encodeURIComponent(state.companyId) +
          '/frontiers/' +
          encodeURIComponent(frontier.frontierId) +
          '/shards/plan',
        {
          method: 'POST',
          body: {
            shards: shards
          }
        }
      );
    }
    $('frontier-title').value = '';
    $('frontier-source-label').value = '';
    $('frontier-objective').value = '';
    $('frontier-shards').value = '';
    state.selectedFrontierId = frontier.frontierId;
    await refreshFrontiers();
    setTaskStatus(
      shards.length
        ? 'Frontier created and seeded with ' + shards.length + ' bounded shard' + (shards.length === 1 ? '.' : 's.')
        : 'Frontier created. You can plan shards into it next.',
      'info'
    );
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not create this frontier.', 'error');
  } finally {
    button.disabled = false;
    render();
  }
}

async function planSelectedFrontierShards() {
  const snapshot = state.frontierSnapshot;
  if (!state.companyId || !snapshot || !snapshot.frontier || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  const textarea = $('frontier-append-shards');
  const rawValue = textarea ? textarea.value : '';
  let shards = [];
  try {
    shards = parseFrontierSeedText(rawValue);
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not read these shard lines.', 'error');
    return;
  }
  if (!shards.length) {
    setTaskStatus('Add at least one shard line before planning more frontier work.', 'error');
    return;
  }
  state.frontierActionLoading = true;
  render();
  setTaskStatus('Planning more bounded shards for this frontier...', 'info');
  try {
    const result = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/frontiers/' +
        encodeURIComponent(snapshot.frontier.frontierId) +
        '/shards/plan',
      {
        method: 'POST',
        body: {
          shards: shards
        }
      }
    );
    if (textarea) {
      textarea.value = '';
    }
    if (result && result.frontier) {
      upsertKnownFrontier(result.frontier);
    }
    if (result && result.coverage) {
      upsertKnownFrontierCoverage(result.coverage);
    }
    await loadFrontierSnapshot(snapshot.frontier.frontierId, true);
    render();
    setTaskStatus(
      'Added ' + shards.length + ' bounded shard' + (shards.length === 1 ? '' : 's') + ' to this frontier.',
      'info'
    );
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not plan more frontier shards.', 'error');
  } finally {
    state.frontierActionLoading = false;
    render();
  }
}

function draftFrontierContinuationShard() {
  const snapshot = state.frontierSnapshot;
  const reviewShardId = state.selectedFrontierShardId;
  if (!snapshot || !Array.isArray(snapshot.shards)) return;
  const shard = snapshot.shards.find(function (entry) {
    return entry && entry.shardId === reviewShardId;
  });
  const draft = buildFrontierContinuationSeed(snapshot, shard);
  if (!draft) {
    setTaskStatus('ChipOS does not have a next cursor to draft from yet for this shard.', 'error');
    return;
  }
  const textarea = $('frontier-append-shards');
  if (!textarea) return;
  const prefix = textarea.value.trim() ? textarea.value.trim() + '\n' : '';
  textarea.value = prefix + draft;
  textarea.focus();
  setTaskStatus('ChipOS drafted a continuation shard line from the latest cursor.', 'info');
}

function resetChannelScopedState() {
  state.workerSessions = [];
  state.workerSessionsLoaded = false;
  state.workerSessionPaging = { hasMore: false, loading: false };
  state.selectedWorkerSessionId = '';
  state.workerSessionDetail = null;
  state.workerSessionDetailLoading = false;
  state.selectedTaskId = '';
  state.taskDetail = null;
  state.taskDetailLoading = false;
}

async function refreshWorkerSessions() {
  const channelId = activeChannelId();
  if (!channelId) {
    state.workerSessions = [];
    state.workerSessionsLoaded = false;
    state.workerSessionPaging = { hasMore: false, loading: false };
    state.selectedWorkerSessionId = '';
    state.workerSessionDetail = null;
    state.workerSessionDetailLoading = false;
    return;
  }
  const page = await requestJson(
    '/companies/' +
      encodeURIComponent(state.companyId) +
      '/channels/' +
      encodeURIComponent(channelId) +
      '/worker-sessions?limit=' +
      WORKER_SESSION_PAGE_SIZE
  );
  state.workerSessions = page.workerSessions || [];
  state.workerSessionsLoaded = true;
  state.workerSessionPaging = {
    hasMore: Boolean(page.hasMore),
    loading: false
  };
  const preferredWorkerSessionId =
    state.selectedWorkerSessionId &&
    state.workerSessions.some(function (entry) { return entry.workerSessionId === state.selectedWorkerSessionId; })
      ? state.selectedWorkerSessionId
      : state.workerSessions[0] && state.workerSessions[0].workerSessionId;
  if (preferredWorkerSessionId) {
    await loadWorkerSessionDetail(preferredWorkerSessionId, true);
  } else {
    state.selectedWorkerSessionId = '';
    state.workerSessionDetail = null;
    state.workerSessionDetailLoading = false;
  }
}

async function loadWorkerSessionDetail(workerSessionId, silent) {
  const channelId = activeChannelId();
  if (!channelId || !workerSessionId) {
    state.selectedWorkerSessionId = '';
    state.workerSessionDetail = null;
    state.workerSessionDetailLoading = false;
    if (!silent) render();
    return;
  }
  state.selectedWorkerSessionId = workerSessionId;
  state.workerSessionDetailLoading = true;
  if (!silent) render();
  try {
    state.workerSessionDetail = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/channels/' +
        encodeURIComponent(channelId) +
        '/worker-sessions/' +
        encodeURIComponent(workerSessionId) +
        '?messageLimit=6&taskLimit=6'
    );
  } catch (error) {
    state.workerSessionDetail = null;
    setTaskStatus(error && error.message ? error.message : 'Could not inspect this worker session.', 'error');
  } finally {
    state.workerSessionDetailLoading = false;
    render();
  }
}

async function loadTaskDetail(taskId, silent) {
  if (!state.companyId || !taskId || !hasActiveAuth()) {
    state.selectedTaskId = '';
    state.taskDetail = null;
    state.taskDetailLoading = false;
    if (!silent) render();
    return;
  }
  state.selectedTaskId = taskId;
  state.taskDetailLoading = true;
  if (!silent) render();
  try {
    state.taskDetail = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/tasks/' +
        encodeURIComponent(taskId) +
        '?messageLimit=6&auditLimit=6'
    );
  } catch (error) {
    state.selectedTaskId = '';
    state.taskDetail = null;
    setTaskStatus(error && error.message ? error.message : 'Could not inspect this task.', 'error');
  } finally {
    state.taskDetailLoading = false;
    render();
  }
}

async function loadOlderMessages() {
  const channelId = activeChannelId();
  const projectId = activeProjectId();
  if (!channelId || !projectId || !state.channelMessages.length) {
    state.messagePaging.hasMore = false;
    render();
    return;
  }
  const before = state.channelMessages[0] && state.channelMessages[0].messageId;
  if (!before) {
    state.messagePaging.hasMore = false;
    render();
    return;
  }
  state.messagePaging.loading = true;
  render();
  try {
    const page = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/channels/' +
        encodeURIComponent(channelId) +
        '/messages?limit=' +
        CHANNEL_MESSAGE_PAGE_SIZE +
        '&before=' +
        encodeURIComponent(before)
    );
    state.channelMessages = (page.messages || []).concat(state.channelMessages);
    state.messagePaging.hasMore = Boolean(page.hasMore);
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not load older channel messages.', 'error');
  } finally {
    state.messagePaging.loading = false;
    render();
  }
}

async function loadOlderWorkerSessions() {
  const channelId = activeChannelId();
  if (!channelId || !state.workerSessionsLoaded || !state.workerSessions.length) {
    state.workerSessionPaging.hasMore = false;
    render();
    return;
  }
  const before = state.workerSessions[state.workerSessions.length - 1] && state.workerSessions[state.workerSessions.length - 1].workerSessionId;
  if (!before) {
    state.workerSessionPaging.hasMore = false;
    render();
    return;
  }
  state.workerSessionPaging.loading = true;
  render();
  try {
    const page = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/channels/' +
        encodeURIComponent(channelId) +
        '/worker-sessions?limit=' +
        WORKER_SESSION_PAGE_SIZE +
        '&before=' +
        encodeURIComponent(before)
    );
    state.workerSessions = state.workerSessions.concat(page.workerSessions || []);
    state.workerSessionPaging.hasMore = Boolean(page.hasMore);
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not load older worker sessions.', 'error');
  } finally {
    state.workerSessionPaging.loading = false;
    render();
  }
}

async function handleWorkerSessionsButton() {
  if (!state.workerSessionsLoaded) {
    await refreshWorkerSessions();
    render();
    return;
  }
  if (state.workerSessionPaging.hasMore) {
    await loadOlderWorkerSessions();
    return;
  }
  await refreshWorkerSessions();
  render();
}

async function loadOlderTasks() {
  const channelId = activeChannelId();
  const projectId = activeProjectId();
  if (!channelId || !projectId || !state.recentTasks.length) {
    state.taskPaging.hasMore = false;
    render();
    return;
  }
  const before = state.recentTasks[state.recentTasks.length - 1] && state.recentTasks[state.recentTasks.length - 1].taskId;
  if (!before) {
    state.taskPaging.hasMore = false;
    render();
    return;
  }
  state.taskPaging.loading = true;
  render();
  try {
    const page = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/tasks?workspaceId=' +
        encodeURIComponent(state.workspaceId) +
        '&channelId=' +
        encodeURIComponent(channelId) +
        '&projectId=' +
        encodeURIComponent(projectId) +
        '&limit=' +
        BOOTSTRAP_TASK_LIMIT +
        '&before=' +
        encodeURIComponent(before)
    );
    state.recentTasks = state.recentTasks.concat(page.tasks || []);
    state.taskPaging.hasMore = Boolean(page.hasMore);
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not load older work.', 'error');
  } finally {
    state.taskPaging.loading = false;
    render();
  }
}

async function loadMoreDiscoveredProjects() {
  if (!state.companyId || !state.workspaceId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  const nextLimit = Math.min(Math.max(state.discoveryPaging.limit + 6, 6), 50);
  state.discoveryPaging.loading = true;
  render();
  try {
    const discovery = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/projects/discover?workspaceId=' +
        encodeURIComponent(state.workspaceId) +
        '&limit=' +
        nextLimit
    );
    state.discoveredProjects = discovery.candidates || [];
    if (state.guidance) {
      state.guidance = {
        ...state.guidance,
        discoveredProjects: state.discoveredProjects.slice(),
        hasMoreDiscoveredProjects: Boolean(discovery.hasMore)
      };
    }
    state.discoveryPaging = {
      hasMore: Boolean(discovery.hasMore),
      loading: false,
      limit: nextLimit
    };
  } catch (error) {
    state.discoveryPaging.loading = false;
    setTaskStatus(error && error.message ? error.message : 'Could not refresh discovered projects.', 'error');
  } finally {
    render();
  }
}

async function saveEngineConnection() {
  if (!state.companyId || !state.workspaceId || !hasActiveAuth()) {
    setEngineStatus('Connect to ChipOS first.', 'error');
    return;
  }

  const bootstrap = state.bootstrap || {};
  const currentEngine = bootstrap.primaryEngine || null;
  const executionPath = $('engine-execution-path').value || 'codex_cli';
  const installerFlavor = $('engine-installer-flavor').value || 'codex';
  const authMode = $('engine-auth-mode').value || 'account_login';
  const accountLabel = $('engine-account-label').value.trim();
  const engineApiKey = $('engine-api-key').value.trim();
  const saveButton = $('save-engine-button');

  saveButton.disabled = true;
  if (executionPath === 'local_model_later') {
    setEngineStatus(
      'Local model later selected. ChipOS will stay fallback_usable until a real engine or local runtime/model path is verified.',
      'info'
    );
    saveButton.disabled = false;
    return;
  }
  if (executionPath === 'human_guidance') {
    setEngineStatus(
      'Guidance selected. Keep using fallback_usable and follow the managed setup path instead of forcing an API key.',
      'info'
    );
    saveButton.disabled = false;
    return;
  }
  setEngineStatus(
    authMode === 'api_key'
      ? 'Verifying primary engine connection...'
      : 'Verifying the selected CLI/account gateway path...',
    'info'
  );
  try {
    if (authMode === 'api_key' && !engineApiKey) {
      throw new Error('An API key is required to verify this engine connection.');
    }
    const verified = await requestJson('/companies/' + encodeURIComponent(state.companyId) + '/engines/verify', {
      method: 'POST',
      body: {
        engineId: currentEngine ? currentEngine.engineId : undefined,
        installerFlavor: installerFlavor,
        authMode: authMode,
        accountLabel: accountLabel || undefined,
        apiKey: authMode === 'api_key' ? engineApiKey : undefined
      }
    });
    applyVerifiedPrimaryEngine(verified && verified.engine);
    await Promise.all([
      refreshBootstrap({
        refreshWorkerSessions: false,
        refreshTaskDetail: false,
        renderAfter: false
      }),
      applySetupProgressSnapshot(null, {
        refreshGuidanceToo: true
      })
    ]);
    $('engine-api-key').value = '';
    render();
    setEngineStatus(
      authMode === 'api_key'
        ? 'Primary engine verified and marked connected.'
        : 'Primary engine verified through the selected CLI/account gateway path.',
      'info'
    );
  } catch (error) {
    const failedEngine = error && error.body && error.body.engine ? error.body.engine : null;
    if (failedEngine) {
      applyVerifiedPrimaryEngine(failedEngine);
    }
    try {
      await Promise.all([
        refreshBootstrap({
          refreshWorkerSessions: false,
          refreshTaskDetail: false,
          renderAfter: false
        }),
        applySetupProgressSnapshot(null, {
          refreshGuidanceToo: true
        })
      ]);
    } catch (_refreshError) {
      // Keep the original verification error as the owner-facing status.
    }
    render();
    const refreshedReadiness =
      state.bootstrap && state.bootstrap.installReadiness && state.bootstrap.installReadiness.primaryEngine
        ? state.bootstrap.installReadiness.primaryEngine
        : null;
    setEngineStatus(
      refreshedReadiness
        ? refreshedReadiness.detail + ' ' + refreshedReadiness.ownerAction
        : error && error.message
          ? error.message
          : 'Could not verify the selected execution path.',
      'error'
    );
  } finally {
    saveButton.disabled = false;
  }
}

async function saveCompanyPolicy() {
  if (!state.companyId || !hasActiveAuth()) {
    setPolicyStatus('Connect to ChipOS first.', 'error');
    return;
  }
  const saveButton = $('save-policy-button');
  const executionBias = $('policy-execution-bias').value || 'prefer_local';
  saveButton.disabled = true;
  setPolicyStatus('Saving execution policy...', 'info');
  try {
    state.companyPolicy = await requestJson(policyPath(), {
      method: 'PUT',
      body: {
        executionBias: executionBias
      }
    });
    render();
    setPolicyStatus('Execution policy updated for this company.', 'info');
  } catch (error) {
    setPolicyStatus(error && error.message ? error.message : 'Could not save execution policy.', 'error');
  } finally {
    saveButton.disabled = false;
  }
}

async function switchChannel(channelId) {
  if (!channelId || !state.companyId || !state.workspaceId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }
  setTaskStatus('Opening selected workstream...', 'info');
  render();
  try {
    const activated = await requestJson(
      '/companies/' +
        encodeURIComponent(state.companyId) +
        '/channels/' +
        encodeURIComponent(channelId) +
        '/activate',
      {
        method: 'POST',
        body: {
          workspaceId: state.workspaceId
        }
      }
    );
    await applyActivatedChannelResult(activated);
    render();
    setTaskStatus('Workstream is ready.', 'info');
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not open this workstream.', 'error');
  }
}

async function sendTask() {
  const textarea = $('task-input');
  const text = textarea.value.trim();
  if (!text) {
    setTaskStatus('Write a request first.', 'error');
    return;
  }
  if (!state.companyId || !state.workspaceId || !hasActiveAuth()) {
    setTaskStatus('Connect to ChipOS first.', 'error');
    return;
  }

  const bootstrap = state.bootstrap || {};
  const channelStatusLabel = currentChannelStatusLabel();
  setTaskStatus('Sending request to ChipOS...', 'info');
  $('send-task-button').disabled = true;
  try {
    const task = await requestJson('/tasks', {
      method: 'POST',
      body: {
        company: {
          companyId: state.companyId,
          name: state.companyId
        },
        workspace: {
          workspaceId: state.workspaceId,
          companyId: state.companyId,
          name: state.workspaceId
        },
        actor: ownerActor(),
        channelId: bootstrap.channel ? bootstrap.channel.channelId : undefined,
        projectId: bootstrap.project ? bootstrap.project.projectId : undefined,
        input: {
          text: text,
          dataClassification: 'internal'
        }
      }
    });
    textarea.value = '';
    setTaskStatus('Task recorded. Updating ' + channelStatusLabel + '...', 'info');
    await applyTaskToVisibleState(task);
    if (state.workerSessionsLoaded || state.selectedWorkerSessionId) {
      await refreshWorkerSessions();
    }
    if (state.selectedTaskId === task.taskId) {
      await loadTaskDetail(task.taskId, true);
    }
    render();
    setTaskStatus(channelStatusLabel + ' is up to date.', 'info');
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not send task.', 'error');
  } finally {
    $('send-task-button').disabled = false;
  }
}

async function createWorkstreamChannel() {
  const projectId = activeProjectId();
  if (!projectId) {
    setTaskStatus('Activate a project before creating another workstream.', 'error');
    return;
  }
  const name = window.prompt('Workstream name');
  if (!name) return;
  try {
    setTaskStatus('Creating a new workstream...', 'info');
    const created = await requestJson('/companies/' + encodeURIComponent(state.companyId) + '/channels', {
      method: 'POST',
      body: {
        workspaceId: state.workspaceId,
        kind: 'project',
        name: name,
        boundProjectId: projectId,
        parentChannelId: activeRootChannelId() || undefined
      }
    });
    const activated = await requestJson(
      '/companies/' + encodeURIComponent(state.companyId) + '/channels/' + encodeURIComponent(created.channelId) + '/activate',
      {
        method: 'POST',
        body: {
          workspaceId: state.workspaceId
        }
      }
    );
    await applyActivatedChannelResult(activated);
    render();
    setTaskStatus('New workstream is ready.', 'info');
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not create workstream.', 'error');
  }
}

async function createProjectManually() {
  const label = window.prompt('Project label');
  if (!label) return;
  const rootPath = window.prompt('Server path for the new project');
  if (!rootPath) return;
  const created = await requestJson('/companies/' + encodeURIComponent(state.companyId) + '/projects', {
    method: 'POST',
    body: {
      workspaceId: state.workspaceId,
      label: label,
      rootPath: rootPath,
      source: 'server_created',
      gitInitialized: true
    }
  });
  const activated = await requestJson(
    '/companies/' + encodeURIComponent(state.companyId) + '/projects/' + encodeURIComponent(created.projectId) + '/activate',
    {
      method: 'POST',
      body: {
        workspaceId: state.workspaceId
      }
    }
  );
  await applyActivatedProjectResult(activated);
  render();
}

async function performNextAction(action) {
  if (!action) return;
  try {
    if (action.kind === 'activate_project' && action.projectId) {
      const activated = await requestJson(
        '/companies/' + encodeURIComponent(state.companyId) + '/projects/' + encodeURIComponent(action.projectId) + '/activate',
        {
          method: 'POST',
          body: { workspaceId: state.workspaceId }
        }
      );
      await applyActivatedProjectResult(activated);
      render();
      return;
    }
    if (action.kind === 'create_project') {
      if (action.rootPath) {
        const adopted = await requestJson('/companies/' + encodeURIComponent(state.companyId) + '/projects/adopt-discovered', {
          method: 'POST',
          body: {
            workspaceId: state.workspaceId,
            rootPath: action.rootPath
          }
        });
        await applyActivatedProjectResult(adopted);
        render();
        return;
      }
      await createProjectManually();
      return;
    }
    if (action.kind === 'continue_chat') {
      $('task-input').focus();
      setTaskStatus(currentChannelStatusLabel() + ' is ready for the next request.', 'info');
      return;
    }
    if (action.kind === 'connect_engine') {
      document.getElementById('engine-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
      $('engine-execution-path').focus();
      setEngineStatus('Choose how ChipOS should think and run, then verify Codex CLI, Claude CLI, API key, local later, or guidance.', 'info');
      return;
    }
    if (action.kind === 'finish_local_setup') {
      const targetKind = await focusLocalSetupFlow('finish');
      setTaskStatus(setupLocalFocusMessage(targetKind, 'finish'), 'info');
      return;
    }
    if (action.kind === 'inspect_task' && action.taskId) {
      await loadTaskDetail(action.taskId);
      document.getElementById('task-detail').scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTaskStatus('The linked task is ready to inspect below.', 'info');
      return;
    }
    if (action.kind === 'repair_local_path') {
      const targetKind = await focusLocalSetupFlow('repair');
      setTaskStatus(setupLocalFocusMessage(targetKind, 'repair'), 'info');
      return;
    }
    if (action.kind === 'retry_frontier' && action.frontierId && action.frontierShardId) {
      await retryFrontierShard(action.frontierId, action.frontierShardId);
      document.getElementById('frontier-detail').scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (action.kind === 'resume_frontier' && action.frontierId) {
      await resumeFrontier(action.frontierId);
      document.getElementById('frontier-detail').scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (action.kind === 'review_frontier' && action.frontierId) {
      await revealFrontierShard(action.frontierId, action.frontierShardId, {
        refreshFirst: true
      });
      if (action.taskId) {
        await loadTaskDetail(action.taskId);
      }
      document.getElementById('frontier-detail').scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTaskStatus('Frontier review details are ready below.', 'info');
      return;
    }
    if (action.kind === 'review_imported_skills') {
      if (action.installationId) {
        await revealImportedSkillInstallation(action.installationId, {
          refreshFirst: true
        });
      } else {
        await refreshSkillInstallations();
        render();
        const host = $('imported-skills');
        if (host && host.scrollIntoView) {
          host.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
      setTaskStatus('Imported skill details are ready below.', 'info');
      return;
    }
    if (action.kind === 'review_recovery') {
      const recoveryCard = document.querySelector('[data-session-recovery-card]');
      if (recoveryCard && recoveryCard.scrollIntoView) {
        recoveryCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        document.getElementById('warnings').scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setTaskStatus('Recovery details are ready below.', 'info');
      return;
    }
    if (action.kind === 'review_setup') {
      await refreshSetup(true);
      document.getElementById('setup-progress').scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTaskStatus('Background setup details are ready below.', 'info');
      return;
    }
    if (action.kind === 'review_starter_skills') {
      await refreshSetup(true);
      const starterStep = document.querySelector('[data-setup-kind="prepare_starter_skills"]');
      if (starterStep && starterStep.scrollIntoView) {
        starterStep.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        document.getElementById('setup-progress').scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setTaskStatus('Prepared starter skills are ready to review below.', 'info');
      return;
    }
    if (action.kind === 'retry_starter_skill' && action.packageId) {
      await approveStarterSkillInstall(action.packageId, action.packageTitle || '');
      document.getElementById('setup-progress').scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (action.kind === 'run_frontier' && action.frontierId) {
      await dispatchFrontierExecution(action.frontierId);
      document.getElementById('frontier-detail').scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (action.kind === 'resume_setup') {
      await resumeSetup();
      document.getElementById('setup-progress').scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Action failed.', 'error');
  }
}

async function adoptDiscoveredProject(rootPath) {
  try {
    setTaskStatus('Adopting this discovered project into General...', 'info');
    const adopted = await requestJson('/companies/' + encodeURIComponent(state.companyId) + '/projects/adopt-discovered', {
      method: 'POST',
      body: {
        workspaceId: state.workspaceId,
        rootPath: rootPath
      }
    });
    await applyActivatedProjectResult(adopted);
    render();
    setTaskStatus('Discovered project is now active in General.', 'info');
  } catch (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not adopt project.', 'error');
  }
}

function renderActiveChannelChrome() {
  const title = $('main-channel-title');
  const description = $('main-channel-description');
  const inputLabel = $('task-input-label');
  const channelName = currentChannelName();
  if (state.bootstrap && state.bootstrap.channel) {
    title.textContent = channelName;
    description.textContent = activeChannelIsRoot()
      ? 'The founder root channel for onboarding, planning, and work requests.'
      : 'An active founder workstream beneath General for focused work requests.';
    inputLabel.textContent = 'What should ChipOS do next in ' + channelName + '?';
    return;
  }
  title.textContent = 'Founder Workspace';
  description.textContent = 'The founder-facing channel for onboarding, planning, and work requests.';
  inputLabel.textContent = 'What should ChipOS do next?';
}

function readinessUiCopy(language) {
  if (language === 'de') {
    return {
      readyLabel: 'Bereit',
      yes: 'ja',
      notYet: 'noch nicht',
      installReadinessLabel: 'Installationsstatus',
      installStateLabel: 'Installationszustand',
      founderCanChatLabel: 'Founder kann chatten',
      primaryEngineLabel: 'Primaere Engine',
      enginePathPromptLabel: 'Compute-Pfad',
      enginePathChoicesLabel: 'Optionen',
      installPathLabel: 'Pfad zu voll bereit',
      ownerActionLabel: 'Owner-Aktion',
      blockersLabel: 'Blocker',
      milestonesLabel: 'Installationsmeilensteine'
    };
  }
  if (language === 'vi') {
    return {
      readyLabel: 'San sang',
      yes: 'co',
      notYet: 'chua',
      installReadinessLabel: 'Do san sang cai dat',
      installStateLabel: 'Trang thai cai dat',
      founderCanChatLabel: 'Founder co the chat',
      primaryEngineLabel: 'Primary engine',
      enginePathPromptLabel: 'Duong compute',
      enginePathChoicesLabel: 'Cac lua chon',
      installPathLabel: 'Duong toi fully ready',
      ownerActionLabel: 'Hanh dong cua owner',
      blockersLabel: 'Cac blocker',
      milestonesLabel: 'Cac moc cai dat'
    };
  }
  return {
    readyLabel: 'Ready',
    yes: 'yes',
    notYet: 'not yet',
    installReadinessLabel: 'Install readiness',
    installStateLabel: 'Install state',
    founderCanChatLabel: 'Founder can chat',
    primaryEngineLabel: 'Primary engine',
    enginePathPromptLabel: 'Compute path',
    enginePathChoicesLabel: 'Choices',
    installPathLabel: 'Path to fully ready',
    ownerActionLabel: 'Owner action',
    blockersLabel: 'Blockers',
    milestonesLabel: 'Install milestones'
  };
}

function renderInstallReadinessPrimaryEngine(copy, installReadiness, options) {
  const probe = installReadiness && installReadiness.primaryEngine ? installReadiness.primaryEngine : null;
  if (!probe) return '';
  const choices = (probe.enginePathChoices || []).map(function (choice) {
    return '' +
      '<div class="setup-artifact-item">' +
        '<strong>' + escapeHtml(choice.title || choice.pathId || 'Option') + '</strong> ' +
        '<span class="' + escapeHtml(choice.status === 'verified' || choice.status === 'available' ? 'pill success' : choice.status === 'needs_setup' ? 'pill warn' : 'pill') + '">' +
          escapeHtml(choice.status || 'unknown') +
        '</span>' +
        '<p class="setup-note">' + escapeHtml(choice.detail || '') + '</p>' +
      '</div>';
  }).join('');
  return '' +
    '<div class="' + escapeHtml(probe.verificationStatus === 'connected' ? 'setup-note' : 'setup-note setup-note--attention') + '">' +
      '<strong>' + escapeHtml(copy.primaryEngineLabel) + ':</strong> ' + escapeHtml(probe.summary) +
    '</div>' +
    '<div class="setup-note"><strong>' + escapeHtml(copy.enginePathPromptLabel) + ':</strong> ' + escapeHtml(probe.enginePathPrompt || 'Choose how ChipOS should think and run.') + '</div>' +
    (
      choices
        ? '<div class="setup-artifacts"><strong>' + escapeHtml(copy.enginePathChoicesLabel) + '</strong>' + choices + '</div>'
        : ''
    ) +
    '<div class="setup-note">' + escapeHtml(probe.detail) + '</div>' +
    '<div class="setup-note"><strong>' + escapeHtml(copy.ownerActionLabel) + ':</strong> ' + escapeHtml(probe.ownerAction) + '</div>' +
    (
      options && options.includeAction && probe.nextAction
        ? '<div class="connection-actions"><button type="button" class="ghost" data-install-primary-engine-action="' + escapeHtml(options.actionScope || 'global') + '">' +
            escapeHtml(probe.nextAction.title) +
          '</button></div>'
        : ''
    );
}

function renderInstallReadinessTransition(copy, installReadiness) {
  const transition = installReadiness && installReadiness.transition ? installReadiness.transition : null;
  if (!transition) return '';
  return '' +
    '<div class="setup-note"><strong>' + escapeHtml(copy.installPathLabel) + ':</strong> ' + escapeHtml(transition.summary) + '</div>' +
    '<div class="setup-note">' + escapeHtml(transition.detail) + '</div>' +
    (
      transition.blockers && transition.blockers.length
        ? '<div class="setup-note"><strong>' + escapeHtml(copy.blockersLabel) + ':</strong> ' + escapeHtml(transition.blockers.join(' ')) + '</div>'
        : ''
    );
}

function renderInstallReadinessMilestones(copy, installReadiness, scope) {
  const milestones = installReadiness && installReadiness.milestones ? installReadiness.milestones : null;
  if (!milestones) return '';
  const ordered = [
    milestones.fallbackUsable,
    milestones.engineConnected,
    milestones.localRuntimeComplete,
    milestones.fullyReady
  ].filter(Boolean);
  const items = ordered.map(function (milestone, index) {
    const actionKey = scope + '-' + String(index);
    return '' +
      '<div class="setup-artifact-item">' +
        '<strong>' + escapeHtml(milestone.title || 'Milestone') + '</strong><br>' +
        '<span class="' + escapeHtml(milestone.state === 'completed' ? 'pill success' : milestone.state === 'blocked' ? 'pill warn' : 'pill') + '">' +
          escapeHtml(milestone.state || 'pending') +
        '</span>' +
        '<p class="setup-note">' + escapeHtml(milestone.detail || '') + '</p>' +
        (
          milestone.nextAction
            ? '<div class="connection-actions"><button type="button" class="ghost" data-install-milestone-action="' + escapeHtml(actionKey) + '">' +
                escapeHtml(milestone.nextAction.title) +
              '</button></div>'
            : ''
        ) +
      '</div>';
  }).join('');
  return '<div class="setup-note"><strong>' + escapeHtml(copy.milestonesLabel) + ':</strong></div><div class="setup-artifact-list">' + items + '</div>';
}

function renderSessionSummary() {
  const host = $('session-summary');
  const bootstrap = state.bootstrap;
  if (!bootstrap) {
    host.innerHTML = '<div class="empty-state">Connect a company to load the active founder session.</div>';
    return;
  }

  const engine = bootstrap.primaryEngine;
  const project = bootstrap.project;
  const channel = bootstrap.channel;
  const recovery = bootstrap.recovery || null;
  const installReadiness = bootstrap.installReadiness || null;
  const copy = readinessUiCopy(bootstrap.preferredLanguage || 'en');
  const recoveryRelationshipId = recovery ? String(recovery.rollbackRevisionId || recovery.activeRevisionId || '') : '';
  host.innerHTML =
    '<div class="pill-row">' +
      '<span class="pill">Mode: ' + escapeHtml(bootstrap.operatingMode || 'unknown') + '</span>' +
      '<span class="pill">' + escapeHtml(copy.readyLabel) + ': ' + (bootstrap.ready ? escapeHtml(copy.yes) : escapeHtml(copy.notYet)) + '</span>' +
      (
        installReadiness
          ? '<span class="pill">' + escapeHtml(copy.installReadinessLabel) + ': ' + escapeHtml(installReadiness.title || installReadiness.status || 'unknown') + '</span>'
          : ''
      ) +
      '<span class="pill">Language: ' + escapeHtml(bootstrap.preferredLanguage || 'en') + '</span>' +
    '</div>' +
    '<div class="task-card">' +
      '<h3>' + escapeHtml(channel ? channel.name : 'Founder workspace not bound yet') + '</h3>' +
      '<p>' + escapeHtml(project ? project.label + ' at ' + project.rootPath : 'No active project is bound to this founder workspace yet.') + '</p>' +
      (
        installReadiness
          ? '<p class="setup-note"><strong>' + escapeHtml(copy.installStateLabel) + ':</strong> ' + escapeHtml(installReadiness.summary || installReadiness.title || '') + '</p>'
          : ''
      ) +
      (
        installReadiness
          ? renderInstallReadinessPrimaryEngine(copy, installReadiness, { includeAction: true, actionScope: 'session' })
          : ''
      ) +
      (
        installReadiness
          ? renderInstallReadinessTransition(copy, installReadiness)
          : ''
      ) +
      (
        installReadiness
          ? renderInstallReadinessMilestones(copy, installReadiness, 'session')
          : ''
      ) +
      '<div class="task-meta">' +
        '<span>Engine: ' + escapeHtml(engine ? engine.kind : 'none') + '</span>' +
        '<span>Status: ' + escapeHtml(engine ? engine.status : 'disconnected') + '</span>' +
        '<span>Worker: ' + escapeHtml(bootstrap.workerSession ? bootstrap.workerSession.backend : 'none yet') + '</span>' +
        '<span>Backend session: ' + escapeHtml(bootstrap.workerSession ? bootstrap.workerSession.backendSessionId || 'pending' : 'none') + '</span>' +
        '<span>Recovery: ' + escapeHtml(recovery ? recovery.status : 'healthy') + '</span>' +
      '</div>' +
      (
        recovery
          ? '<div class="' + escapeHtml(recovery.status === 'healthy' ? 'task-card' : 'action-card') + '" data-session-recovery-card="1">' +
              '<h3>Recovery state</h3>' +
              '<p>' + escapeHtml(
                recovery.status === 'recovery_required'
                  ? 'ChipOS needs founder attention before more live changes continue in this workspace.'
                  : recovery.status === 'rollback_available'
                    ? 'ChipOS has a rollback target available for the latest live revision in this workspace.'
                    : 'ChipOS currently sees a healthy recovery path for this workspace.'
              ) + '</p>' +
              '<div class="task-meta">' +
                '<span>Status: ' + escapeHtml(recovery.status) + '</span>' +
                '<span>Active revision: ' + escapeHtml(recovery.activeRevisionId || 'none') + '</span>' +
                '<span>Rollback target: ' + escapeHtml(recovery.rollbackRevisionId || 'none') + '</span>' +
              '</div>' +
              '<div class="connection-actions">' +
                '<button type="button" class="ghost" data-session-recovery-history-id="' + escapeHtml(recoveryRelationshipId) + '">Related history</button>' +
                (
                  recovery.status !== 'healthy'
                    ? '<button type="button" class="ghost" data-session-review-recovery="1">Review recovery</button>'
                    : ''
                ) +
              '</div>' +
            '</div>'
          : ''
      ) +
    '</div>';
  host.querySelectorAll('[data-session-recovery-history-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      const relationshipId = String(button.getAttribute('data-session-recovery-history-id') || '');
      focusWorkflowMemoryContext({
        relationshipId: relationshipId,
        category: 'recovery',
        label: 'History for recovery state'
      }).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not open recovery history.', 'error');
      });
    });
  });
  host.querySelectorAll('[data-session-review-recovery]').forEach(function (button) {
    button.addEventListener('click', function () {
      performNextAction({
        kind: 'review_recovery',
        title: 'Review recovery',
        detail: 'Check rollback or recovery state before making more live changes.'
      }).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not review recovery details.', 'error');
      });
    });
  });
  host.querySelectorAll('[data-install-primary-engine-action="session"]').forEach(function (button) {
    button.addEventListener('click', function () {
      const installReadiness = state.bootstrap && state.bootstrap.installReadiness ? state.bootstrap.installReadiness : null;
      const action = installReadiness && installReadiness.primaryEngine ? installReadiness.primaryEngine.nextAction : null;
      if (!action) return;
      performNextAction(action).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not open the engine reconnect flow.', 'error');
      });
    });
  });
  host.querySelectorAll('[data-install-milestone-action^="session-"]').forEach(function (button) {
    button.addEventListener('click', function () {
      const installReadiness = state.bootstrap && state.bootstrap.installReadiness ? state.bootstrap.installReadiness : null;
      const milestones = installReadiness && installReadiness.milestones ? installReadiness.milestones : null;
      const ordered = milestones ? [
        milestones.fallbackUsable,
        milestones.engineConnected,
        milestones.localRuntimeComplete,
        milestones.fullyReady
      ] : [];
      const raw = String(button.getAttribute('data-install-milestone-action') || '');
      const index = Number(raw.split('-')[1]);
      const action = Number.isFinite(index) && ordered[index] ? ordered[index].nextAction : null;
      if (!action) return;
      performNextAction(action).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not open the next install milestone action.', 'error');
      });
    });
  });
}

function renderSetupProgress() {
  const host = $('setup-progress');
  const snapshot = state.setupProgress;
  if (!state.companyId || !state.workspaceId) {
    host.innerHTML = '<div class="empty-state">Connect first to see post-bootstrap setup progress.</div>';
    return;
  }
  if (!snapshot || !snapshot.plan) {
    host.innerHTML = '<div class="empty-state">ChipOS has not published a background setup plan for this workspace yet.</div>';
    return;
  }

  const nextExecutableStep = (snapshot.steps || []).find(function (step) {
    return step && step.actionable;
  });
  const stageSummary = snapshot.stageSummary || {
    bootstrapCoreTotal: 0,
    bootstrapCoreCompleted: 0,
    selfExpansionTotal: 0,
    selfExpansionCompleted: 0,
    currentStage: ''
  };
  const glyphState = snapshot.glyphState || null;
  const currentLocalReadiness = setupLocalReadinessNote(snapshot.currentStep, state.bootstrap || null, snapshot);
  const currentLocalMode = setupLocalLifecycleLabel(snapshot.currentStep);
  const installReadiness = snapshot.installReadiness || null;
  const copy = readinessUiCopy((state.bootstrap && state.bootstrap.preferredLanguage) || 'en');

  host.innerHTML =
    '<div class="pill-row">' +
      '<span class="pill">Status: ' + escapeHtml(snapshot.plan.status) + '</span>' +
      '<span class="pill">Progress: ' + escapeHtml(String(snapshot.plan.percentComplete)) + '%</span>' +
      '<span class="pill">' + escapeHtml(copy.founderCanChatLabel) + ': ' + (snapshot.founderCanChat ? escapeHtml(copy.yes) : escapeHtml(copy.notYet)) + '</span>' +
      (
        installReadiness
          ? '<span class="pill">' + escapeHtml(copy.installReadinessLabel) + ': ' + escapeHtml(installReadiness.title || installReadiness.status || 'unknown') + '</span>'
          : ''
      ) +
      (
        stageSummary.currentStage
          ? '<span class="' + escapeHtml(setupStagePillClass(stageSummary.currentStage)) + '">Current stage: ' + escapeHtml(setupStageLabel(stageSummary.currentStage)) + '</span>'
          : ''
      ) +
      '<span class="pill source setup-progress">Bootstrap core: ' + escapeHtml(String(stageSummary.bootstrapCoreCompleted)) + '/' + escapeHtml(String(stageSummary.bootstrapCoreTotal)) + '</span>' +
      '<span class="pill source starter-skill-install">Self expansion: ' + escapeHtml(String(stageSummary.selfExpansionCompleted)) + '/' + escapeHtml(String(stageSummary.selfExpansionTotal)) + '</span>' +
    '</div>' +
    '<div class="' + escapeHtml(setupSummaryCardClass(snapshot.plan.status)) + '">' +
      '<h3>' + escapeHtml(snapshot.plan.currentStepTitle || 'Waiting for the next expansion step') + '</h3>' +
      '<p>' +
        escapeHtml(
          snapshot.currentStep
            ? snapshot.currentStep.detail
            : snapshot.plan.status === 'completed'
              ? 'Background setup is complete for this workspace.'
              : 'ChipOS is ready and can keep improving the server environment in the background.'
        ) +
      '</p>' +
      (
        installReadiness
          ? '<p class="setup-note"><strong>' + escapeHtml(copy.installStateLabel) + ':</strong> ' + escapeHtml(installReadiness.summary || installReadiness.title || '') + '</p>'
          : ''
      ) +
      (
        installReadiness
          ? renderInstallReadinessPrimaryEngine(copy, installReadiness, { includeAction: true, actionScope: 'setup-summary' })
          : ''
      ) +
      (
        installReadiness
          ? renderInstallReadinessTransition(copy, installReadiness)
          : ''
      ) +
      (
        installReadiness
          ? renderInstallReadinessMilestones(copy, installReadiness, 'setup')
          : ''
      ) +
      (
        currentLocalReadiness
          ? '<p class="setup-note"><strong>Local readiness:</strong> ' + escapeHtml(currentLocalReadiness) + '</p>'
          : ''
      ) +
      (
        currentLocalMode
          ? '<p class="setup-note"><strong>Local mode:</strong> ' + escapeHtml(currentLocalMode) + '</p>'
          : ''
      ) +
      '<div class="task-meta">' +
        '<span>ETA: ' + escapeHtml(String(snapshot.plan.estimatedMinutesRemaining)) + ' min</span>' +
        '<span>Phase: ' + escapeHtml(snapshot.plan.phase) + '</span>' +
        '<span>Plan: ' + escapeHtml(snapshot.plan.setupPlanId) + '</span>' +
      '</div>' +
      '<p class="setup-note"><strong>Execution boundary:</strong> ' + escapeHtml(setupBoundaryLabel(snapshot)) + '</p>' +
      (
        glyphState
          ? '<p class="setup-note"><strong>Milestone state:</strong> ' + escapeHtml(glyphState.milestone.summary) + '</p>'
          : ''
      ) +
      (
        snapshot.plan.lastErrorSummary
          ? '<p class="setup-note setup-note--attention"><strong>Last error:</strong> ' + escapeHtml(snapshot.plan.lastErrorSummary) + '</p>'
          : nextExecutableStep
            ? '<p class="setup-note"><strong>Next executable step:</strong> ' + escapeHtml(nextExecutableStep.title) + '</p>'
            : '<p class="setup-note">ChipOS is already usable while this plan finishes in the background.</p>'
      ) +
      (
        snapshot.currentStep && snapshot.currentStep.autoRetryEligible
          ? '<p class="setup-note setup-note--retry"><strong>Auto-retry:</strong> ' + escapeHtml(setupAutoRetryLabel(snapshot.currentStep)) + '</p>'
          : snapshot.currentStep && snapshot.currentStep.needsFounderAttention
            ? '<p class="setup-note setup-note--attention"><strong>Founder action:</strong> ChipOS needs your attention before this step can continue.</p>'
            : ''
      ) +
      '<div class="connection-actions">' +
        '<button type="button" class="ghost" data-setup-action="' +
          escapeHtml(snapshot.plan.status === 'failed' ? 'resume' : 'refresh') +
        '">' +
          escapeHtml(snapshot.plan.status === 'failed' ? 'Resume setup' : 'Refresh setup') +
        '</button>' +
      (
        snapshot.plan.status === 'running'
          ? '<button type="button" class="ghost" data-setup-action="pause">Pause setup</button>'
          : snapshot.plan.status === 'paused'
            ? '<button type="button" class="ghost" data-setup-action="resume">Resume setup</button>'
            : ''
      ) +
      (
        snapshot.nextExecution && snapshot.plan.status !== 'paused'
          ? '<button type="button" class="ghost" data-setup-action="dispatch">Run next setup task</button>'
          : ''
      ) +
      '</div>' +
    '</div>' +
    (
      glyphState
        ? '<div class="task-card">' +
            '<h3>Setup glyph state</h3>' +
            '<p><strong>Protected base:</strong> ' + escapeHtml(glyphState.protectedBase.state + ' - ' + glyphState.protectedBase.summary) + '</p>' +
            '<p><strong>Company layer:</strong> ' + escapeHtml(glyphState.companyLayer.state + ' - ' + glyphState.companyLayer.summary) + '</p>' +
            '<p><strong>Consent:</strong> ' + escapeHtml(glyphState.consent.state + ' - ' + glyphState.consent.summary) + '</p>' +
            '<p><strong>Movement:</strong> ' + escapeHtml(glyphState.movement.state + ' - ' + glyphState.movement.summary) + '</p>' +
            '<p><strong>Residue:</strong> ' + escapeHtml(glyphState.residue.state + ' - ' + glyphState.residue.summary) + '</p>' +
            '<p><strong>Return:</strong> ' + escapeHtml(glyphState.return.state + ' - ' + glyphState.return.summary) + '</p>' +
            '<p><strong>Becoming:</strong> ' + escapeHtml(glyphState.becoming.glyph + ' ' + glyphState.becoming.summary) + '</p>' +
            '<p><strong>Core law:</strong> ' +
              escapeHtml(
                'No movement without consent = ' +
                  (glyphState.laws && glyphState.laws.noMovementWithoutConsent ? 'kept' : 'broken') +
                  '; No becoming without return = ' +
                  (glyphState.laws && glyphState.laws.noBecomingWithoutReturn ? 'kept' : 'broken')
              ) +
            '</p>' +
          '</div>'
        : ''
    ) +
    snapshot.steps
      .map(function (step) {
        return '' +
          '<div class="' + escapeHtml(setupStepCardClass(step)) + '" data-setup-kind="' + escapeHtml(step.kind) + '" data-setup-step-card-id="' + escapeHtml(step.setupStepId) + '">' +
            '<div class="pill-row">' +
              '<span class="' + escapeHtml(setupStagePillClass(step.stage)) + '">' + escapeHtml(setupStageLabel(step.stage)) + '</span>' +
              '<span class="pill">' + escapeHtml(step.status) + '</span>' +
              '<span class="pill">' + escapeHtml(step.readiness || 'pending') + '</span>' +
              (step.actionable ? '<span class="pill success">next</span>' : '') +
              '<span class="pill">weight ' + escapeHtml(String(step.weight)) + '</span>' +
              '<span class="pill">eta ' + escapeHtml(String(step.estimatedMinutes)) + 'm</span>' +
            '</div>' +
            '<h3>' + escapeHtml(step.title) + '</h3>' +
            '<p>' + escapeHtml(step.detail) + '</p>' +
            (
              step.readinessReason
                ? '<p class="setup-note"><strong>Status detail:</strong> ' + escapeHtml(step.readinessReason) + '</p>'
                : ''
            ) +
            (
              setupLocalReadinessNote(step, state.bootstrap || null, snapshot)
                ? '<p class="setup-note"><strong>Local readiness:</strong> ' + escapeHtml(setupLocalReadinessNote(step, state.bootstrap || null, snapshot)) + '</p>'
                : ''
            ) +
            (
              setupLocalLifecycleLabel(step)
                ? '<p class="setup-note"><strong>Local mode:</strong> ' + escapeHtml(setupLocalLifecycleLabel(step)) + '</p>'
                : ''
            ) +
            (
              step.autoRetryEligible
                ? '<p class="setup-note setup-note--retry"><strong>Auto-retry:</strong> ' + escapeHtml(setupAutoRetryLabel(step)) + '</p>'
                : step.needsFounderAttention
                  ? '<p class="setup-note setup-note--attention"><strong>Founder action:</strong> ChipOS needs your attention before this step can continue.</p>'
                  : ''
            ) +
            (
              step.retryCount
                ? '<p class="setup-note"><strong>Retry history:</strong> ' + escapeHtml(setupRetryHistoryLabel(step)) + '</p>'
                : ''
            ) +
            (
              step.lastTaskId
                ? '<p class="setup-note setup-note--task"><strong>Last task:</strong> ' +
                    '<span class="' + escapeHtml(setupTaskRelationClass(step.lastTaskRelation)) + '">' +
                      escapeHtml(setupTaskRelationLabel(step.lastTaskRelation)) +
                    '</span> ' +
                    escapeHtml(step.lastTaskStatus || 'unknown') +
                    (
                      step.lastTaskSummary
                        ? ' - ' + escapeHtml(step.lastTaskSummary)
                        : ''
                    ) +
                  '</p>'
                : ''
            ) +
            renderSetupArtifacts(step) +
            (
              step.lastTaskId
              && (!step.recommendedAction || step.recommendedAction.kind !== 'inspect_task')
                ? '<div class="connection-actions">' +
                    '<button type="button" class="ghost" data-setup-task-id="' + escapeHtml(step.lastTaskId) + '">Inspect task</button>' +
                  '</div>'
                : ''
            ) +
            '<div class="connection-actions">' +
              '<button type="button" class="ghost" data-setup-history-step-id="' + escapeHtml(step.setupStepId) + '"' +
                (step.lastTaskId ? ' data-setup-history-task-id="' + escapeHtml(step.lastTaskId) + '"' : '') +
                ' data-setup-history-title="' + escapeHtml(step.title) + '"' +
              '>Related history</button>' +
            '</div>' +
            (
              step.recommendedAction
                ? '<div class="connection-actions">' +
                    '<button type="button" class="ghost" data-setup-step-id="' + escapeHtml(step.setupStepId) + '">' +
                      escapeHtml(step.recommendedAction.title) +
                    '</button>' +
                  '</div>'
                : ''
            ) +
          '</div>';
      })
      .join('');
  host.querySelectorAll('[data-setup-action]').forEach(function (button) {
    button.addEventListener('click', function () {
      const action = button.getAttribute('data-setup-action');
      if (action === 'resume') {
        resumeSetup();
        return;
      }
      if (action === 'pause') {
        pauseSetup();
        return;
      }
      if (action === 'dispatch') {
        dispatchSetupExecution();
        return;
      }
      refreshSetup(true)
        .then(render)
        .catch(function (error) {
          setTaskStatus(error && error.message ? error.message : 'Could not refresh background setup.', 'error');
        });
    });
  });
  host.querySelectorAll('[data-setup-task-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      const taskId = button.getAttribute('data-setup-task-id');
      if (!taskId) return;
      loadTaskDetail(taskId)
        .then(function () {
          document.getElementById('task-detail').scrollIntoView({ behavior: 'smooth', block: 'center' });
        })
        .catch(function (error) {
          setTaskStatus(error && error.message ? error.message : 'Could not inspect the last setup task.', 'error');
        });
    });
  });
  host.querySelectorAll('[data-setup-step-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      const setupStepId = button.getAttribute('data-setup-step-id');
      const step = (snapshot.steps || []).find(function (entry) {
        return entry.setupStepId === setupStepId;
      });
      if (!step || !step.recommendedAction) return;
      performNextAction(step.recommendedAction).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not run this setup action.', 'error');
      });
    });
  });
  host.querySelectorAll('[data-install-primary-engine-action="setup-summary"]').forEach(function (button) {
    button.addEventListener('click', function () {
      const installReadiness = state.setupProgress && state.setupProgress.installReadiness ? state.setupProgress.installReadiness : null;
      const action = installReadiness && installReadiness.primaryEngine ? installReadiness.primaryEngine.nextAction : null;
      if (!action) return;
      performNextAction(action).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not open the engine reconnect flow.', 'error');
      });
    });
  });
  host.querySelectorAll('[data-install-milestone-action^="setup-"]').forEach(function (button) {
    button.addEventListener('click', function () {
      const installReadiness = state.setupProgress && state.setupProgress.installReadiness ? state.setupProgress.installReadiness : null;
      const milestones = installReadiness && installReadiness.milestones ? installReadiness.milestones : null;
      const ordered = milestones ? [
        milestones.fallbackUsable,
        milestones.engineConnected,
        milestones.localRuntimeComplete,
        milestones.fullyReady
      ] : [];
      const raw = String(button.getAttribute('data-install-milestone-action') || '');
      const index = Number(raw.split('-')[1]);
      const action = Number.isFinite(index) && ordered[index] ? ordered[index].nextAction : null;
      if (!action) return;
      performNextAction(action).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not open the next install milestone action.', 'error');
      });
    });
  });
  host.querySelectorAll('[data-starter-skill-package]').forEach(function (button) {
    button.addEventListener('click', function () {
      const packageId = button.getAttribute('data-starter-skill-package');
      const title = button.getAttribute('data-starter-skill-title') || '';
      if (!packageId) return;
      approveStarterSkillInstall(packageId, title);
    });
  });
  host.querySelectorAll('[data-setup-history-step-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      const setupStepId = button.getAttribute('data-setup-history-step-id') || '';
      focusWorkflowMemoryContext({
        relationshipId: setupStepId,
        taskId: button.getAttribute('data-setup-history-task-id') || '',
        category: 'setup',
        label: 'History for setup step "' + (button.getAttribute('data-setup-history-title') || setupStepId) + '"'
      }).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not load setup history.', 'error');
      });
    });
  });
  host.querySelectorAll('[data-starter-skill-history-installation-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      const installationId = button.getAttribute('data-starter-skill-history-installation-id') || '';
      const title = button.getAttribute('data-starter-skill-history-title') || installationId;
      focusWorkflowMemoryContext({
        relationshipId: installationId,
        category: 'skill',
        label: 'History for starter skill "' + title + '"'
      }).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not load starter skill history.', 'error');
      });
    });
  });
}

function renderImportedSkills() {
  const host = $('imported-skills');
  if (!state.companyId || !hasActiveAuth()) {
    host.innerHTML = '<div class="empty-state">Connect first to inspect imported external skills.</div>';
    return;
  }
  const skills = importedSkillInstallations();
  if (!skills.length) {
    host.innerHTML = '<div class="empty-state">No imported external skills are stored for this company yet.</div>';
    return;
  }
  host.innerHTML = skills
    .map(function (installation) {
      const metadata = installation.externalMetadata || {};
      const requiredPermissions = Array.isArray(metadata.requiredPermissions)
        ? metadata.requiredPermissions.filter(Boolean)
        : [];
      const adapterReviewNotes = Array.isArray(metadata.adapterReviewNotes)
        ? metadata.adapterReviewNotes.filter(Boolean)
        : [];
      return '' +
        '<div class="task-card" data-imported-skill-installation-id="' + escapeHtml(installation.installationId) + '">' +
          '<div class="pill-row">' +
            '<span class="' + escapeHtml(skillInstallationStatusClass(installation.status)) + '">' +
              escapeHtml(skillInstallationStatusLabel(installation.status)) +
            '</span>' +
            '<span class="pill source">' + escapeHtml((metadata.ecosystem || 'external') + ' import') + '</span>' +
            '<span class="' + escapeHtml(importedSkillRuntimeClass(metadata.runtimeStatus)) + '">' +
              escapeHtml(importedSkillRuntimeLabel(metadata.runtimeStatus)) +
            '</span>' +
          '</div>' +
          '<h3>' + escapeHtml(installation.title || installation.packageId || 'Imported skill') + '</h3>' +
          '<p>' + escapeHtml(installation.summary || 'Imported external skill metadata is now stored inside ChipOS governance.') + '</p>' +
          '<div class="task-meta">' +
            '<span>Reference: ' + escapeHtml(metadata.sourceReference || 'n/a') + '</span>' +
            '<span>Format: ' + escapeHtml(metadata.manifestFormat || 'n/a') + '</span>' +
            (metadata.mappedAppId ? '<span>Mapped app: ' + escapeHtml(metadata.mappedAppId) + '</span>' : '') +
            (metadata.mappedSkillId ? '<span>Mapped skill: ' + escapeHtml(metadata.mappedSkillId) + '</span>' : '') +
            (metadata.mappedLane ? '<span>Lane: ' + escapeHtml(metadata.mappedLane) + '</span>' : '') +
            (metadata.version ? '<span>Version: ' + escapeHtml(metadata.version) + '</span>' : '') +
            (metadata.entrypoint ? '<span>Entrypoint: ' + escapeHtml(metadata.entrypoint) + '</span>' : '') +
          '</div>' +
          (
            requiredPermissions.length
              ? '<p class="setup-note"><strong>Requested permissions:</strong> ' + escapeHtml(requiredPermissions.join(', ')) + '</p>'
              : ''
          ) +
          (
            metadata.adapterReviewSummary
              ? '<p class="setup-note"><strong>Review summary:</strong> ' + escapeHtml(metadata.adapterReviewSummary) + '</p>'
              : ''
          ) +
          (
            adapterReviewNotes.length
              ? '<p class="setup-note"><strong>Review notes:</strong> ' + escapeHtml(adapterReviewNotes.join(' ')) + '</p>'
              : ''
          ) +
          (
            installation.failureReason
              ? '<p class="setup-note setup-note--attention"><strong>Install state:</strong> ' + escapeHtml(installation.failureReason) + '</p>'
              : metadata.adapterReviewStatus === 'compatible'
                ? '<p class="setup-note"><strong>Adapter review:</strong> ChipOS mapped this import into ' +
                    escapeHtml(metadata.mappedAppId || 'a governed app') +
                    (metadata.mappedLane ? ' on the ' + escapeHtml(metadata.mappedLane) + ' lane.' : '.') +
                  '</p>'
              : metadata.runtimeStatus === 'adapter_required'
                ? '<p class="setup-note setup-note--attention"><strong>Adapter review:</strong> Imported OpenClaw skills stay in a governed holding state until ChipOS has a dedicated adapter.</p>'
                : '<p class="setup-note"><strong>Install state:</strong> ChipOS imported the metadata and kept it inside the governed skill lifecycle.</p>'
          ) +
          '<div class="connection-actions">' +
            (
              metadata.adapterReviewStatus !== 'compatible' || installation.status !== 'installed'
                ? '<button type="button" class="ghost" data-imported-skill-review-installation-id="' + escapeHtml(installation.installationId) + '"' +
                    ' data-imported-skill-review-title="' + escapeHtml(installation.title || installation.packageId || installation.installationId) + '"' +
                  '>' + escapeHtml(metadata.adapterReviewStatus === 'blocked' ? 'Review again' : 'Run adapter review') + '</button>'
                : ''
            ) +
            '<button type="button" class="ghost" data-imported-skill-history-installation-id="' + escapeHtml(installation.installationId) + '"' +
              ' data-imported-skill-history-title="' + escapeHtml(installation.title || installation.packageId || installation.installationId) + '"' +
            '>Related history</button>' +
          '</div>' +
        '</div>';
    })
    .join('');
  host.querySelectorAll('[data-imported-skill-review-installation-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      const installationId = button.getAttribute('data-imported-skill-review-installation-id') || '';
      const title = button.getAttribute('data-imported-skill-review-title') || installationId;
      reviewImportedSkillAdapter(installationId, title);
    });
  });
  host.querySelectorAll('[data-imported-skill-history-installation-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      const installationId = button.getAttribute('data-imported-skill-history-installation-id') || '';
      const title = button.getAttribute('data-imported-skill-history-title') || installationId;
      focusWorkflowMemoryContext({
        relationshipId: installationId,
        category: 'skill',
        label: 'History for imported skill "' + title + '"'
      }).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not load imported skill history.', 'error');
      });
    });
  });
}

function renderChannels() {
  const host = $('channels');
  if (!state.companyId || !state.workspaceId) {
    host.innerHTML = '<div class="empty-state">Connect first to load founder workstreams.</div>';
    $('create-channel-button').disabled = true;
    return;
  }
  if (state.channelsLoading && !state.channels.length) {
    host.innerHTML = '<div class="empty-state">Loading workstreams...</div>';
    $('create-channel-button').disabled = true;
    return;
  }
  if (!state.channels.length) {
    host.innerHTML = '<div class="empty-state">No workstreams are available yet beyond the default General root.</div>';
    $('create-channel-button').disabled = !activeProjectId();
    return;
  }
  const activeId = activeChannelId();
  host.innerHTML = state.channels
    .map(function (channel) {
      const isActive = channel.channelId === activeId;
      const isRoot = !channel.parentChannelId;
      const label = isRoot ? 'root' : 'workstream';
          return '' +
              '<div class="task-card" data-frontier-shard-card-id="' + escapeHtml(shard.shardId) + '">' +
                '<div class="pill-row">' +
            '<span class="pill">' + escapeHtml(label) + '</span>' +
            '<span class="pill">' + escapeHtml(channel.kind) + '</span>' +
            (isActive ? '<span class="pill warn">active</span>' : '') +
          '</div>' +
          '<h3>' + escapeHtml(channel.name) + '</h3>' +
          '<p>' + escapeHtml(channel.boundProjectId) + '</p>' +
          '<div class="connection-actions">' +
            (
              isActive
                ? '<button type="button" class="ghost" disabled>Open</button>'
                : '<button type="button" class="ghost" data-channel-id="' + escapeHtml(channel.channelId) + '">Open</button>'
            ) +
          '</div>' +
        '</div>';
    })
    .join('');
  host.querySelectorAll('[data-channel-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      switchChannel(button.getAttribute('data-channel-id'));
    });
  });
  $('create-channel-button').disabled = !activeProjectId();
}

function renderEnginePanel() {
  const bootstrap = state.bootstrap || {};
  const engine = bootstrap.primaryEngine || null;
  const installReadiness = bootstrap.installReadiness || null;
  const engineReadiness = installReadiness && installReadiness.primaryEngine ? installReadiness.primaryEngine : null;
  const historyButton = $('open-engine-history-button');
  const executionPathField = $('engine-execution-path');
  const connectedPath =
    engine && engine.authMode === 'api_key'
      ? 'api_key'
      : engine && engine.installerFlavor === 'claude'
        ? 'claude_cli'
        : 'codex_cli';
  executionPathField.value = connectedPath;
  $('engine-installer-flavor').value = engine && engine.installerFlavor ? engine.installerFlavor : 'codex';
  $('engine-auth-mode').value = engine && engine.authMode ? engine.authMode : 'account_login';
  $('engine-account-label').value = engine && engine.accountLabel ? engine.accountLabel : '';
  $('engine-api-key').value = '';
  syncEngineExecutionPathFields();
  historyButton.disabled = !engine;
  historyButton.textContent = 'Related history';
  if (!state.companyId || !state.workspaceId) {
    historyButton.disabled = true;
    setEngineStatus('Connect a company first to choose how ChipOS should think and run.', 'info');
    return;
  }
  if (!bootstrap || !bootstrap.primaryEngine) {
    historyButton.disabled = true;
    setEngineStatus('Choose Codex CLI, Claude CLI, API key, local model later, or guidance. ChipOS stays fallback_usable until a real path verifies.', 'info');
    return;
  }
  if (engineReadiness) {
    const message = engineReadiness.summary + '. ' + engineReadiness.detail + ' ' + engineReadiness.ownerAction;
    const level = engineReadiness.verificationStatus === 'connected'
      ? 'info'
      : engineReadiness.verificationStatus === 'installing'
        ? 'info'
        : 'error';
    setEngineStatus(message, level);
    return;
  }
  const engineState = engine.status === 'connected' ? 'connected' : engine.status;
  const accountSummary = engine.accountLabel ? ' (' + engine.accountLabel + ')' : '';
  const authSummary = engine.authMode === 'api_key' ? 'verified with API key' : 'verified through the selected CLI/account gateway path';
  setEngineStatus('Primary engine is ' + engineState + ' as ' + engine.kind + accountSummary + ' and ' + authSummary + '.', 'info');
}

function syncEngineExecutionPathFields() {
  const executionPath = $('engine-execution-path').value || 'codex_cli';
  const flavorField = $('engine-installer-flavor');
  const authField = $('engine-auth-mode');
  const apiKeyField = $('engine-api-key');
  const accountField = $('engine-account-label');
  const saveButton = $('save-engine-button');
  const verifyable = executionPath !== 'local_model_later' && executionPath !== 'human_guidance';
  if (executionPath === 'codex_cli') {
    flavorField.value = 'codex';
    authField.value = 'account_login';
  } else if (executionPath === 'claude_cli') {
    flavorField.value = 'claude';
    authField.value = 'account_login';
  } else if (executionPath === 'api_key') {
    authField.value = 'api_key';
  }
  flavorField.disabled = executionPath === 'codex_cli' || executionPath === 'claude_cli' || !verifyable;
  authField.disabled = executionPath === 'codex_cli' || executionPath === 'claude_cli' || !verifyable;
  apiKeyField.disabled = authField.value !== 'api_key' || !verifyable;
  accountField.disabled = !verifyable;
  saveButton.textContent =
    executionPath === 'local_model_later'
      ? 'Defer engine path'
      : executionPath === 'human_guidance'
        ? 'Show guidance'
        : 'Verify selected path';
}

function renderPolicyPanel() {
  const policy = state.companyPolicy || null;
  const saveButton = $('save-policy-button');
  const biasField = $('policy-execution-bias');
  renderPolicyEngineReadiness();
  if (!state.companyId || !state.workspaceId) {
    biasField.value = 'prefer_local';
    saveButton.disabled = true;
    setPolicyStatus('Connect a company first to control execution bias.', 'info');
    return;
  }
  biasField.value = policy && policy.executionBias ? policy.executionBias : 'prefer_local';
  saveButton.disabled = false;
  if (!policy) {
    setPolicyStatus('Execution policy is loading for this company.', 'info');
    return;
  }
  const readiness = localEngineReadinessSummary(state.bootstrap || null, policy, state.setupProgress || null);
  const biasLabel =
    policy.executionBias === 'prefer_cloud'
      ? 'prefer primary engine'
      : policy.executionBias === 'balanced'
        ? 'balanced'
        : 'prefer local';
  setPolicyStatus(
    'Current execution bias is ' + biasLabel + '. ' + readiness.message,
    'info'
  );
}

function renderWarnings() {
  const host = $('warnings');
  const guidance = state.guidance;
  if (!guidance || !guidance.warnings.length) {
    host.innerHTML = '<div class="empty-state">No active warnings. ChipOS currently sees a stable path.</div>';
    return;
  }
  host.innerHTML = guidance.warnings
    .map(function (warning) {
      return '<div class="action-card"><div class="pill-row"><span class="pill warn">warning</span></div><p>' + escapeHtml(warning) + '</p></div>';
    })
    .join('');
}

function renderFrontiers() {
  const host = $('frontiers');
  const button = $('refresh-frontiers-button');
  if (!state.companyId || !state.workspaceId) {
    host.innerHTML = '<div class="empty-state">Connect first to inspect bounded frontier workloads.</div>';
    button.disabled = true;
    button.textContent = 'Refresh frontiers';
    return;
  }
  if (state.frontiersLoading && !state.frontiers.length) {
    host.innerHTML = '<div class="empty-state">Loading frontier objectives...</div>';
    button.disabled = true;
    button.textContent = 'Refreshing...';
    return;
  }
  if (!state.frontiers.length) {
    host.innerHTML = '<div class="empty-state">No frontier workloads are active in this workspace yet.</div>';
    button.disabled = state.frontiersLoading;
    button.textContent = state.frontiersLoading ? 'Refreshing...' : 'Refresh frontiers';
    return;
  }
  host.innerHTML = state.frontiers
    .map(function (frontier) {
      const isSelected = frontier.frontierId === state.selectedFrontierId;
      const coverage = frontierCoverageEntry(frontier.frontierId);
      return '' +
        '<div class="task-card">' +
          '<div class="pill-row">' +
            '<span class="pill">' + escapeHtml(frontier.status) + '</span>' +
            '<span class="pill">' + escapeHtml(frontier.kind) + '</span>' +
            '<span class="pill">' + escapeHtml(String(frontier.coveragePercent || 0)) + '% coverage</span>' +
            (isSelected ? '<span class="pill warn">selected</span>' : '') +
          '</div>' +
          '<h3>' + escapeHtml(frontier.title) + '</h3>' +
          '<p>' + escapeHtml(frontier.objective) + '</p>' +
          '<div class="task-meta">' +
            '<span>Strategy: ' + escapeHtml(frontier.shardStrategy) + '</span>' +
            '<span>Merged: ' + escapeHtml(String(frontier.mergedShards || 0)) + '/' + escapeHtml(String(frontier.totalShards || 0)) + '</span>' +
            '<span>Discovered: ' + escapeHtml(String(coverage ? coverage.discoveredCount || 0 : 0)) + '</span>' +
          '</div>' +
          '<div class="connection-actions">' +
            (
              isSelected
                ? '<button type="button" class="ghost" disabled>Inspecting</button>'
                : '<button type="button" class="ghost" data-frontier-id="' + escapeHtml(frontier.frontierId) + '">Inspect</button>'
            ) +
          '</div>' +
        '</div>';
    })
    .join('');
  host.querySelectorAll('[data-frontier-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      loadFrontierSnapshot(button.getAttribute('data-frontier-id'));
    });
  });
  button.disabled = state.frontiersLoading;
  button.textContent = state.frontiersLoading ? 'Refreshing...' : 'Refresh frontiers';
}

function renderFrontierDetail() {
  const host = $('frontier-detail');
  if (!state.companyId || !state.workspaceId) {
    host.innerHTML = '<div class="empty-state">Connect first to inspect one frontier at a time.</div>';
    return;
  }
  if (
    state.frontierSnapshotLoading &&
    (
      !state.frontierSnapshot ||
      !state.frontierSnapshot.frontier ||
      state.frontierSnapshot.frontier.frontierId !== state.selectedFrontierId
    )
  ) {
    host.innerHTML = '<div class="empty-state">Loading frontier detail...</div>';
    return;
  }
  const snapshot = state.frontierSnapshot;
  if (!snapshot || !snapshot.frontier) {
    host.innerHTML = '<div class="empty-state">Choose a frontier to inspect its shard quality and merge progress.</div>';
    return;
  }

  const analytics = snapshot.analytics || {};
  const coverage = snapshot.coverage || null;
  const summaryAction = frontierSummaryAction(snapshot);
  const displayShards = frontierDisplayShards(snapshot);
  const reviewShardId = frontierPreferredReviewShardId(snapshot, state.selectedFrontierShardId);
  const reviewShard = (snapshot.shards || []).find(function (entry) {
    return entry && entry.shardId === reviewShardId;
  }) || null;
  const reviewResult = reviewShard && reviewShard.structuredResult ? reviewShard.structuredResult : null;
  const reviewRecords = reviewResult && Array.isArray(reviewResult.records) ? reviewResult.records.slice(0, 8) : [];
  const continuationDraft = buildFrontierContinuationSeed(snapshot, reviewShard);
  const reviewGateShard = frontierReviewGateShard(snapshot);

  host.innerHTML =
    '<div class="task-card">' +
      '<div class="pill-row">' +
        '<span class="pill">' + escapeHtml(snapshot.frontier.status) + '</span>' +
        '<span class="pill">' + escapeHtml(snapshot.frontier.kind) + '</span>' +
        '<span class="pill">' + escapeHtml(snapshot.frontier.shardStrategy) + '</span>' +
        '<span class="pill">' + escapeHtml(String(snapshot.frontier.coveragePercent || 0)) + '% coverage</span>' +
      '</div>' +
      '<h3>' + escapeHtml(snapshot.frontier.title) + '</h3>' +
      '<p>' + escapeHtml(snapshot.frontier.objective) + '</p>' +
      '<div class="task-meta">' +
        '<span>Total shards: ' + escapeHtml(String(snapshot.frontier.totalShards || 0)) + '</span>' +
        '<span>Ready to merge: ' + escapeHtml(String(analytics.readyToMergeShards || 0)) + '</span>' +
        '<span>Structured merges: ' + escapeHtml(String(analytics.structuredMergePercent || 0)) + '%</span>' +
        '<span>Latest coverage: ' + escapeHtml(analytics.latestCoverageHint || 'none yet') + '</span>' +
      '</div>' +
      (
        snapshot.frontier.sourceLabel
          ? '<p class="setup-note"><strong>Source:</strong> ' + escapeHtml(snapshot.frontier.sourceLabel) + '</p>'
          : ''
      ) +
      (
        analytics.heuristicFallbackShards
          ? '<p class="setup-note setup-note--attention"><strong>Merge trust:</strong> ' + escapeHtml(String(analytics.heuristicFallbackShards)) + ' shard' + (analytics.heuristicFallbackShards === 1 ? ' is' : 's are') + ' using heuristic fallback.</p>'
          : analytics.structuredIssueShards
            ? '<p class="setup-note setup-note--attention"><strong>Merge trust:</strong> ' + escapeHtml(String(analytics.structuredIssueShards)) + ' shard' + (analytics.structuredIssueShards === 1 ? ' has' : 's have') + ' structured review issues.</p>'
            : '<p class="setup-note"><strong>Coverage memory:</strong> ' + escapeHtml(String(coverage ? coverage.coverageHints.length : 0)) + ' coverage hints stored so far.</p>'
      ) +
      (
        snapshot.frontier.status === 'paused'
          ? '<p class="setup-note setup-note--attention"><strong>Frontier state:</strong> This bounded workflow is paused. ChipOS will not auto-dispatch more shards until you resume it.</p>'
          : ''
      ) +
      (
        reviewGateShard
          ? '<p class="setup-note setup-note--attention"><strong>Founder review:</strong> "' + escapeHtml(reviewGateShard.label) + '" still needs triage before ChipOS continues with more bounded shard work.</p>'
            + (
                reviewGateShard.reviewNote
                  ? '<p class="setup-note"><strong>Follow-up note:</strong> ' + escapeHtml(reviewGateShard.reviewNote) + '</p>'
                  : ''
              )
          : analytics.safeToContinueShards
            ? '<p class="setup-note"><strong>Founder review:</strong> ' + escapeHtml(String(analytics.safeToContinueShards)) + ' shard' + (analytics.safeToContinueShards === 1 ? ' is' : 's are') + ' marked safe to continue.</p>'
            : ''
      ) +
      '<div class="connection-actions">' +
        (
          summaryAction
            ? '<button type="button" class="ghost" data-frontier-summary-action="' + escapeHtml(summaryAction.kind) + '"' +
                (summaryAction.shardId ? ' data-frontier-summary-shard-id="' + escapeHtml(summaryAction.shardId) + '"' : '') +
              (state.frontierActionLoading ? ' disabled' : '') +
              '>' + escapeHtml(summaryAction.label) + '</button>'
            : ''
        ) +
        (
          snapshot.frontier.status === 'paused'
            ? '<button type="button" class="ghost" data-frontier-summary-action="resume"' + (state.frontierActionLoading ? ' disabled' : '') + '>Resume frontier</button>'
            : snapshot.frontier.status !== 'completed' && snapshot.frontier.status !== 'failed'
              ? '<button type="button" class="ghost" data-frontier-summary-action="pause"' + (state.frontierActionLoading ? ' disabled' : '') + '>Pause frontier</button>'
              : ''
        ) +
      '</div>' +
    '</div>' +
      (
        displayShards.length
          ? displayShards.map(function (shard) {
            const primaryAction = frontierShardPrimaryAction(shard);
            const isReviewing = reviewShard && reviewShard.shardId === shard.shardId;
            return '' +
              '<div class="task-card">' +
                '<div class="pill-row">' +
                  '<span class="pill">' + escapeHtml(shard.status) + '</span>' +
                  '<span class="' + escapeHtml(frontierValidationClass(shard.validationStatus)) + '">' + escapeHtml(frontierValidationLabel(shard.validationStatus)) + '</span>' +
                  (shard.reviewDecision ? '<span class="' + escapeHtml(frontierReviewDecisionClass(shard.reviewDecision)) + '">' + escapeHtml(frontierReviewDecisionLabel(shard.reviewDecision)) + '</span>' : '') +
                  (shard.mergeMode ? '<span class="pill">' + escapeHtml(shard.mergeMode) + '</span>' : '') +
                  '<span class="pill">found ' + escapeHtml(String(shard.discoveredCount || 0)) + '</span>' +
                  (isReviewing ? '<span class="pill warn">reviewing</span>' : '') +
                '</div>' +
                '<h3>' + escapeHtml(shard.label) + '</h3>' +
                '<p>' + escapeHtml(shard.objective) + '</p>' +
                '<div class="task-meta">' +
                  '<span>Coverage: ' + escapeHtml(shard.coverageKey || shard.label) + '</span>' +
                  '<span>Accepted: ' + escapeHtml(String(shard.acceptedCount || 0)) + '</span>' +
                  '<span>Duplicates: ' + escapeHtml(String(shard.duplicateCount || 0)) + '</span>' +
                  '<span>Rejected: ' + escapeHtml(String(shard.rejectedCount || 0)) + '</span>' +
                '</div>' +
                (
                  shard.validationSummary
                    ? '<p class="setup-note"><strong>Validation:</strong> ' + escapeHtml(shard.validationSummary) + '</p>'
                    : shard.resultSummary
                      ? '<p class="setup-note"><strong>Result:</strong> ' + escapeHtml(shard.resultSummary) + '</p>'
                      : ''
                ) +
                (
                  shard.mergeIssues && shard.mergeIssues.length
                    ? '<p class="setup-note setup-note--attention"><strong>Merge issues:</strong> ' + escapeHtml(shard.mergeIssues.join('; ')) + '</p>'
                    : ''
                ) +
                (
                  frontierNeedsFounderReview(shard)
                    ? '<p class="setup-note setup-note--attention"><strong>Founder review:</strong> Mark whether ChipOS can continue past this shard or whether it needs manual follow-up.</p>'
                    : shard.reviewDecision
                      ? '<p class="setup-note"><strong>Founder review:</strong> ' + escapeHtml(frontierReviewDecisionLabel(shard.reviewDecision)) + '.</p>'
                      : ''
                ) +
                (
                  shard.reviewNote
                    ? '<p class="setup-note"><strong>Review note:</strong> ' + escapeHtml(shard.reviewNote) + '</p>'
                    : ''
                ) +
                '<div class="connection-actions">' +
                  (
                    shard.structuredResult || shard.validationStatus || (shard.mergeIssues && shard.mergeIssues.length)
                      ? '<button type="button" class="ghost" data-frontier-review-shard-id="' + escapeHtml(shard.shardId) + '">' + escapeHtml(isReviewing ? 'Reviewing result' : 'Review result') + '</button>'
                      : ''
                  ) +
                  (
                    primaryAction
                      ? '<button type="button" class="ghost" data-frontier-shard-action="' + escapeHtml(primaryAction.kind) + '" data-frontier-shard-id="' + escapeHtml(shard.shardId) + '"' + (state.frontierActionLoading ? ' disabled' : '') + '>' + escapeHtml(primaryAction.label) + '</button>'
                      : ''
                  ) +
                  (
                    shard.status === 'failed'
                      ? '<button type="button" class="ghost" data-frontier-shard-action="skip" data-frontier-shard-id="' + escapeHtml(shard.shardId) + '"' + (state.frontierActionLoading ? ' disabled' : '') + '>Skip shard</button>'
                      : ''
                  ) +
                  (
                    shard.lastTaskId && primaryAction && primaryAction.kind !== 'inspect_task'
                      ? '<button type="button" class="ghost" data-frontier-task-id="' + escapeHtml(shard.lastTaskId) + '">Inspect task</button>'
                      : shard.lastTaskId && !primaryAction
                        ? '<button type="button" class="ghost" data-frontier-task-id="' + escapeHtml(shard.lastTaskId) + '">Inspect task</button>'
                        : ''
                  ) +
                  '<button type="button" class="ghost" data-frontier-history-shard-id="' + escapeHtml(shard.shardId) + '"' +
                    (shard.lastTaskId ? ' data-frontier-history-task-id="' + escapeHtml(shard.lastTaskId) + '"' : '') +
                    ' data-frontier-history-label="' + escapeHtml('History for shard "' + shard.label + '"') + '"' +
                  '>Related history</button>' +
                '</div>' +
              '</div>';
          }).join('')
        : '<div class="empty-state">This frontier has no planned shards yet.</div>'
    ) +
    (
      reviewShard
        ? '<div class="task-card">' +
            '<div class="pill-row">' +
              '<span class="pill">review</span>' +
              '<span class="' + escapeHtml(frontierValidationClass(reviewShard.validationStatus)) + '">' + escapeHtml(frontierValidationLabel(reviewShard.validationStatus)) + '</span>' +
              (reviewShard.reviewDecision ? '<span class="' + escapeHtml(frontierReviewDecisionClass(reviewShard.reviewDecision)) + '">' + escapeHtml(frontierReviewDecisionLabel(reviewShard.reviewDecision)) + '</span>' : '') +
              (reviewShard.mergeMode ? '<span class="pill">' + escapeHtml(reviewShard.mergeMode) + '</span>' : '') +
            '</div>' +
            '<h3>' + escapeHtml(reviewShard.status === 'failed' ? 'Failed shard review: ' : 'Frontier shard review: ') + escapeHtml(reviewShard.label) + '</h3>' +
            '<p>' + escapeHtml(reviewShard.validationSummary || reviewShard.resultSummary || 'ChipOS has not recorded a structured validation summary for this shard yet.') + '</p>' +
            '<div class="task-meta">' +
              '<span>Accepted: ' + escapeHtml(String(reviewShard.acceptedCount || 0)) + '</span>' +
              '<span>Duplicates: ' + escapeHtml(String(reviewShard.duplicateCount || 0)) + '</span>' +
              '<span>Rejected: ' + escapeHtml(String(reviewShard.rejectedCount || 0)) + '</span>' +
              '<span>Discovered: ' + escapeHtml(String(reviewShard.discoveredCount || 0)) + '</span>' +
            '</div>' +
            (
              reviewResult
                ? '<p class="setup-note"><strong>Coverage hint:</strong> ' + escapeHtml(reviewResult.coverageHint || reviewShard.coverageKey || reviewShard.label) + '</p>' +
                  (
                    reviewResult.nextCursor
                      ? '<p class="setup-note"><strong>Next cursor:</strong> ' + escapeHtml(reviewResult.nextCursor) + '</p>'
                      : ''
                  ) +
                  '<p class="setup-note"><strong>Merge summary:</strong> ' + escapeHtml(reviewResult.mergeSummary) + '</p>'
                : reviewShard.status === 'failed'
                  ? '<p class="setup-note setup-note--attention"><strong>Failure:</strong> This shard failed before ChipOS could validate or merge a structured result.</p>'
                  : '<p class="setup-note setup-note--attention"><strong>Structured payload:</strong> ChipOS is currently relying on summary-level validation for this shard.</p>'
            ) +
            (
              reviewResult && reviewResult.validationIssues && reviewResult.validationIssues.length
                ? '<p class="setup-note setup-note--attention"><strong>Validation issues:</strong> ' + escapeHtml(reviewResult.validationIssues.join('; ')) + '</p>'
                : reviewShard.mergeIssues && reviewShard.mergeIssues.length
                  ? '<p class="setup-note setup-note--attention"><strong>Validation issues:</strong> ' + escapeHtml(reviewShard.mergeIssues.join('; ')) + '</p>'
                  : '<p class="setup-note"><strong>Validation issues:</strong> none recorded.</p>'
            ) +
            (
              frontierReviewableShard(reviewShard)
                ? '<p class="setup-note setup-note--attention"><strong>Founder review:</strong> Decide whether ChipOS can continue past this shard or whether it needs manual follow-up.</p>'
                : reviewShard.reviewDecision
                  ? '<p class="setup-note"><strong>Founder review:</strong> ' + escapeHtml(frontierReviewDecisionLabel(reviewShard.reviewDecision)) + '.</p>'
                  : ''
            ) +
            (
              reviewShard.reviewNote
                ? '<p class="setup-note"><strong>Review note:</strong> ' + escapeHtml(reviewShard.reviewNote) + '</p>'
                : ''
            ) +
            (
              frontierReviewableShard(reviewShard)
                ? '<div class="connection-actions">' +
                    '<button type="button" class="ghost" data-frontier-triage="safe_to_continue" data-frontier-triage-shard-id="' + escapeHtml(reviewShard.shardId) + '"' + (state.frontierActionLoading ? ' disabled' : '') + '>Safe to continue</button>' +
                    '<button type="button" class="ghost" data-frontier-triage="manual_follow_up" data-frontier-triage-shard-id="' + escapeHtml(reviewShard.shardId) + '"' + (state.frontierActionLoading ? ' disabled' : '') + '>Needs follow-up</button>' +
                  '</div>'
                : ''
            ) +
            (
              reviewRecords.length
                ? '<div class="setup-note"><strong>Structured records:</strong></div>' +
                  '<div class="setup-artifact-list">' +
                    reviewRecords.map(function (record) {
                      return '<div class="setup-artifact-item">' +
                        '<div class="pill-row">' +
                          '<span class="' + escapeHtml(frontierRecordClass(record.status)) + '">' + escapeHtml(record.status) + '</span>' +
                        '</div>' +
                        '<strong>' + escapeHtml(record.title) + '</strong>' +
                        (
                          record.sourceRef
                            ? '<br>' + escapeHtml(record.sourceRef)
                            : ''
                        ) +
                        (
                          record.reason
                            ? '<p class="muted">' + escapeHtml(record.reason) + '</p>'
                            : ''
                        ) +
                      '</div>';
                    }).join('') +
                  '</div>' +
                  (
                    reviewResult.records.length > reviewRecords.length
                      ? '<p class="setup-note">Showing ' + escapeHtml(String(reviewRecords.length)) + ' of ' + escapeHtml(String(reviewResult.records.length)) + ' structured records.</p>'
                      : ''
                  )
                : '<div class="empty-state">' + escapeHtml(reviewShard.status === 'failed' ? 'No structured records were returned because this shard failed before merge.' : 'No structured records were returned for this shard yet.') + '</div>'
            ) +
          '</div>'
        : ''
    ) +
    '<div class="task-card">' +
      '<div class="pill-row">' +
        '<span class="pill">memory</span>' +
        '<span class="pill">' + escapeHtml(String(state.frontierMemory.length)) + ' notes</span>' +
      '</div>' +
      '<h3>Frontier review history</h3>' +
      '<p>ChipOS keeps founder follow-up decisions for this frontier here so they stay visible beyond the live shard card.</p>' +
      (
        state.frontierMemoryLoading
          ? '<div class="empty-state">Loading frontier review history...</div>'
          : state.frontierMemoryError
            ? '<div class="empty-state">' + escapeHtml(state.frontierMemoryError) + '</div>'
            : state.frontierMemory.length
              ? state.frontierMemory.map(function (node) {
                  return '' +
                    '<div class="setup-artifact-item">' +
                      '<div class="pill-row">' +
                        '<span class="' + escapeHtml(frontierMemoryDecisionClass(node)) + '">' + escapeHtml(frontierMemoryDecisionLabel(node)) + '</span>' +
                        '<span class="pill">' + escapeHtml(absoluteDateTimeLabel(node.updatedAt || node.createdAt) || 'recent') + '</span>' +
                      '</div>' +
                      '<strong>' + escapeHtml(node.title || 'Frontier review note') + '</strong>' +
                      '<p class="muted">' + escapeHtml(node.body || '') + '</p>' +
                      (
                        node.taskId || node.relationshipId
                          ? '<div class="connection-actions">' +
                              '<button type="button" class="ghost" data-frontier-memory-task-id="' + escapeHtml(node.taskId || '') + '"' +
                                (node.workflowId ? ' data-frontier-memory-frontier-id="' + escapeHtml(node.workflowId) + '"' : '') +
                                (node.relationshipId ? ' data-frontier-memory-shard-id="' + escapeHtml(node.relationshipId) + '"' : '') +
                              '>Inspect task</button>' +
                            '</div>'
                          : ''
                      ) +
                    '</div>';
                }).join('')
              : '<div class="empty-state">No founder review notes are stored for this frontier yet.</div>'
      ) +
      '<div class="connection-actions">' +
        '<button type="button" class="ghost" id="refresh-frontier-memory-button"' + (state.frontierMemoryLoading ? ' disabled' : '') + '>Refresh review history</button>' +
      '</div>' +
    '</div>' +
    '<div class="task-card">' +
      '<h3>Plan more shards</h3>' +
      '<p>Add more bounded shard lines to this frontier without leaving the founder workspace.</p>' +
      (
        continuationDraft
          ? '<p class="setup-note"><strong>Continuation draft:</strong> ChipOS can prefill the next shard from the latest cursor on the reviewed shard.</p>'
          : '<p class="setup-note">Add one shard per line using <strong>label | objective | coverage key(optional) | cursor(optional)</strong>.</p>'
      ) +
      '<label class="task-label" for="frontier-append-shards">Manual shard lines</label>' +
      '<textarea id="frontier-append-shards" rows="5" placeholder="A-C | Crawl companies A-C and return structured merge data | chamber:a-c"></textarea>' +
      '<div class="connection-actions">' +
        (
          continuationDraft
            ? '<button type="button" class="ghost" id="frontier-draft-continuation-button"' + (state.frontierActionLoading ? ' disabled' : '') + '>Use next cursor</button>'
            : ''
        ) +
        '<button type="button" class="ghost" id="frontier-plan-shards-button"' + (state.frontierActionLoading ? ' disabled' : '') + '>Plan shards</button>' +
      '</div>' +
    '</div>'
    );

  host.querySelectorAll('[data-frontier-summary-action]').forEach(function (button) {
    button.addEventListener('click', function () {
      const action = button.getAttribute('data-frontier-summary-action');
      const shardId = button.getAttribute('data-frontier-summary-shard-id');
      if (action === 'dispatch') {
        dispatchFrontierExecution(snapshot.frontier.frontierId);
        return;
      }
      if (action === 'review' && shardId) {
        revealFrontierShard(snapshot.frontier.frontierId, shardId, {
          refreshFirst: false
        });
        return;
      }
      if (action === 'pause') {
        pauseFrontier(snapshot.frontier.frontierId);
        return;
      }
      if (action === 'resume') {
        resumeFrontier(snapshot.frontier.frontierId);
        return;
      }
      if (action === 'retry' && shardId) {
        retryFrontierShard(snapshot.frontier.frontierId, shardId);
        return;
      }
      if (action === 'validate' && shardId) {
        validateFrontierShard(snapshot.frontier.frontierId, shardId);
        return;
      }
      if (action === 'merge' && shardId) {
        mergeFrontierShard(snapshot.frontier.frontierId, shardId);
      }
    });
  });
  host.querySelectorAll('[data-frontier-shard-action]').forEach(function (button) {
    button.addEventListener('click', function () {
      const action = button.getAttribute('data-frontier-shard-action');
      const shardId = button.getAttribute('data-frontier-shard-id');
      if (!shardId) return;
      if (action === 'retry') {
        retryFrontierShard(snapshot.frontier.frontierId, shardId);
        return;
      }
      if (action === 'skip') {
        skipFrontierShard(snapshot.frontier.frontierId, shardId);
        return;
      }
      if (action === 'validate') {
        validateFrontierShard(snapshot.frontier.frontierId, shardId);
        return;
      }
      if (action === 'merge') {
        mergeFrontierShard(snapshot.frontier.frontierId, shardId);
        return;
      }
      const shard = (snapshot.shards || []).find(function (entry) {
        return entry.shardId === shardId;
      });
      if (action === 'inspect_task' && shard && shard.lastTaskId) {
        loadTaskDetail(shard.lastTaskId);
      }
    });
  });
  host.querySelectorAll('[data-frontier-review-shard-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      const shardId = button.getAttribute('data-frontier-review-shard-id');
      if (!shardId) return;
      state.selectedFrontierShardId = shardId;
      render();
    });
  });
  const refreshFrontierMemoryButton = $('refresh-frontier-memory-button');
  if (refreshFrontierMemoryButton) {
    refreshFrontierMemoryButton.addEventListener('click', function () {
      loadFrontierMemory(snapshot.frontier.frontierId);
    });
  }
  host.querySelectorAll('[data-frontier-task-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      const taskId = button.getAttribute('data-frontier-task-id');
      if (!taskId) return;
      loadTaskDetail(taskId);
    });
  });
  host.querySelectorAll('[data-frontier-history-shard-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      focusWorkflowMemoryContext({
        frontierId: snapshot.frontier.frontierId,
        relationshipId: button.getAttribute('data-frontier-history-shard-id') || '',
        taskId: button.getAttribute('data-frontier-history-task-id') || '',
        category: 'frontier',
        label: button.getAttribute('data-frontier-history-label') || 'History for this shard'
      }).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not load related frontier history.', 'error');
      });
    });
  });
  host.querySelectorAll('[data-frontier-memory-task-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      inspectWorkflowMemoryTask(
        button.getAttribute('data-frontier-memory-frontier-id'),
        button.getAttribute('data-frontier-memory-shard-id'),
        button.getAttribute('data-frontier-memory-task-id')
      ).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not inspect this workflow task.', 'error');
      });
    });
  });
  host.querySelectorAll('[data-frontier-triage]').forEach(function (button) {
    button.addEventListener('click', function () {
      const reviewDecision = button.getAttribute('data-frontier-triage');
      const shardId = button.getAttribute('data-frontier-triage-shard-id');
      if (!reviewDecision || !shardId) return;
      const shard = (snapshot.shards || []).find(function (entry) {
        return entry && entry.shardId === shardId;
      }) || null;
      const reviewNote = frontierReviewPrompt(reviewDecision, shard);
      if (reviewNote === null) return;
      triageFrontierShard(snapshot.frontier.frontierId, shardId, reviewDecision, reviewNote);
    });
  });
  const planButton = $('frontier-plan-shards-button');
  if (planButton) {
    planButton.addEventListener('click', function () {
      planSelectedFrontierShards();
    });
  }
  const draftButton = $('frontier-draft-continuation-button');
  if (draftButton) {
    draftButton.addEventListener('click', function () {
      draftFrontierContinuationShard();
    });
  }
}

function renderNextActions() {
  const host = $('next-actions');
  const guidance = state.guidance;
  if (!guidance) {
    host.innerHTML = '<div class="empty-state">Connect first to see ChipOS next actions.</div>';
    return;
  }
  if (!guidance.nextActions.length) {
    host.innerHTML = '<div class="empty-state">' + escapeHtml(currentChannelName()) + ' is ready. You can work directly from chat.</div>';
    return;
  }
  host.innerHTML = guidance.nextActions
    .map(function (action, index) {
      return '' +
        '<div class="action-card">' +
          '<h3>' + escapeHtml(action.title) + '</h3>' +
          '<p>' + escapeHtml(action.detail) + '</p>' +
          (
            action.kind === 'review_frontier' && action.frontierShardLabel
              ? '<p class="setup-note"><strong>Shard:</strong> ' + escapeHtml(action.frontierShardLabel) + '</p>'
              : ''
          ) +
          (
            action.kind === 'review_frontier' && action.frontierReviewNote
              ? '<p class="setup-note setup-note--attention"><strong>Follow-up:</strong> ' + escapeHtml(action.frontierReviewNote) + '</p>'
              : ''
          ) +
          '<div class="task-meta"><span>Kind: ' + escapeHtml(action.kind) + '</span></div>' +
          '<div class="connection-actions">' +
            '<button type="button" class="ghost" data-action-index="' + index + '">Run this</button>' +
          '</div>' +
        '</div>';
    })
    .join('');
  host.querySelectorAll('[data-action-index]').forEach(function (button) {
    button.addEventListener('click', function () {
      const index = Number(button.getAttribute('data-action-index'));
      performNextAction(guidance.nextActions[index]);
    });
  });
}

function renderWorkflowMemory() {
  const host = $('workflow-memory');
  const toggleButton = $('toggle-workflow-memory-scope-button');
  const categoryButton = $('toggle-workflow-memory-category-button');
  const filterButton = $('toggle-workflow-memory-filter-button');
  const statusButton = $('toggle-workflow-memory-status-button');
  const rangeButton = $('toggle-workflow-memory-range-button');
  const clearFocusButton = $('clear-workflow-memory-focus-button');
  const refreshButton = $('refresh-workflow-memory-button');
  const loadOlderButton = $('load-older-workflow-memory-button');
  const searchInput = $('workflow-memory-search');
  const searchButton = $('search-workflow-memory-button');
  if (!state.companyId || !hasActiveAuth()) {
    host.innerHTML = '<div class="empty-state">Connect first to inspect workflow memory.</div>';
    if (toggleButton) {
      toggleButton.disabled = true;
      toggleButton.textContent = 'Focus active frontier';
    }
    if (categoryButton) {
      categoryButton.disabled = true;
      categoryButton.textContent = 'Frontier only';
    }
    if (filterButton) {
      filterButton.disabled = true;
      filterButton.textContent = 'Show follow-up only';
    }
    if (statusButton) {
      statusButton.disabled = true;
      statusButton.textContent = workflowMemoryStatusLabel();
    }
    if (rangeButton) {
      rangeButton.disabled = true;
      rangeButton.textContent = workflowMemoryRangeLabel();
    }
    if (clearFocusButton) {
      clearFocusButton.disabled = true;
      clearFocusButton.textContent = 'Clear focus';
    }
    if (refreshButton) refreshButton.disabled = true;
    if (loadOlderButton) {
      loadOlderButton.disabled = true;
      loadOlderButton.textContent = 'Load older history';
    }
    if (searchInput) searchInput.value = state.workflowMemoryQuery || '';
    if (searchButton) searchButton.disabled = true;
    return;
  }

  const canFocusFrontier = Boolean(state.selectedFrontierId);
  if (!canFocusFrontier && state.workflowMemoryScope === 'frontier') {
    state.workflowMemoryScope = 'workspace';
  }
  const scopeIsFrontier = canFocusFrontier && state.workflowMemoryScope === 'frontier';
  const entries = scopeIsFrontier
    ? workflowMemoryNodesForFrontier(state.selectedFrontierId)
    : (state.workflowMemory || []);

  if (toggleButton) {
    toggleButton.disabled = !canFocusFrontier || state.workflowMemoryLoading || state.workflowMemoryPaging.loading;
    toggleButton.textContent = scopeIsFrontier ? 'Show whole workspace' : 'Focus active frontier';
  }
  if (categoryButton) {
    categoryButton.disabled = state.workflowMemoryLoading || state.workflowMemoryPaging.loading;
    categoryButton.textContent =
      state.workflowMemoryCategory === 'all'
        ? 'Frontier only'
        : state.workflowMemoryCategory === 'frontier'
          ? 'Setup only'
          : state.workflowMemoryCategory === 'setup'
            ? 'Skills only'
            : state.workflowMemoryCategory === 'skill'
              ? 'Engine only'
              : state.workflowMemoryCategory === 'engine'
                ? 'Recovery only'
                : 'Show all categories';
  }
  if (filterButton) {
    filterButton.disabled = state.workflowMemoryLoading || state.workflowMemoryPaging.loading;
    filterButton.textContent =
      state.workflowMemoryFilter === 'follow_up'
        ? 'Show cleared only'
        : state.workflowMemoryFilter === 'cleared'
          ? 'Show all notes'
          : 'Show follow-up only';
  }
  if (statusButton) {
    statusButton.disabled = state.workflowMemoryLoading || state.workflowMemoryPaging.loading;
    statusButton.textContent = workflowMemoryStatusLabel();
  }
  if (rangeButton) {
    rangeButton.disabled = state.workflowMemoryLoading || state.workflowMemoryPaging.loading;
    rangeButton.textContent = workflowMemoryRangeLabel();
  }
  if (clearFocusButton) {
    clearFocusButton.disabled =
      state.workflowMemoryLoading ||
      state.workflowMemoryPaging.loading ||
      (!state.workflowMemoryTaskId && !state.workflowMemoryRelationshipId);
    clearFocusButton.textContent = 'Clear focus';
  }
  if (refreshButton) refreshButton.disabled = state.workflowMemoryLoading || state.workflowMemoryPaging.loading;
  if (loadOlderButton) {
    loadOlderButton.disabled = state.workflowMemoryLoading || state.workflowMemoryPaging.loading || !state.workflowMemoryPaging.hasMore;
    loadOlderButton.textContent = state.workflowMemoryPaging.loading ? 'Loading...' : 'Load older history';
  }
  if (searchInput) searchInput.value = state.workflowMemoryQuery || '';
  if (searchButton) searchButton.disabled = state.workflowMemoryLoading || state.workflowMemoryPaging.loading;

  const filteredEntries = filteredWorkflowMemoryEntries(entries);

  if (state.workflowMemoryLoading && !filteredEntries.length) {
    host.innerHTML = '<div class="empty-state">Loading workflow memory...</div>';
    return;
  }
  if (state.workflowMemoryError) {
    host.innerHTML = '<div class="empty-state">' + escapeHtml(state.workflowMemoryError) + '</div>';
    return;
  }
  if (!filteredEntries.length) {
    host.innerHTML =
      '<div class="empty-state">' +
      escapeHtml(
        state.workflowMemoryFilter === 'follow_up'
          ? 'No follow-up workflow notes match the current view.'
          : state.workflowMemoryFilter === 'cleared'
            ? 'No cleared workflow notes match the current view.'
            : state.workflowMemoryStatus === 'attention'
              ? 'No operational notes currently need founder attention in this view.'
            : state.workflowMemoryStatus === 'stable'
              ? 'No stable operational notes match the current view.'
            : state.workflowMemoryRange !== 'all'
              ? 'No operational notes match the current time range.'
            : state.workflowMemoryCategory !== 'all'
              ? 'No operational notes match the current category.'
            : scopeIsFrontier
              ? 'No workflow memory is stored for the active frontier yet.'
              : 'No workflow memory has been recorded for this workspace yet.'
      ) +
      '</div>';
    return;
  }

  let previousTimelineDayKey = '';
  host.innerHTML = filteredEntries
    .map(function (node, index) {
      const focusNote =
        index === 0 && state.workflowMemoryFocusLabel
          ? '<p class="setup-note"><strong>Focused history:</strong> ' + escapeHtml(state.workflowMemoryFocusLabel) + '.</p>' +
            '<p class="setup-note"><strong>Matching notes:</strong> ' + escapeHtml(String(state.workflowMemoryTotalMatching || filteredEntries.length)) + '</p>'
          : '';
      const isFrontierNote = Boolean(node.workflowId);
      const isOpenable =
        isFrontierNote &&
        state.frontiers.some(function (frontier) {
          return frontier && frontier.frontierId === node.workflowId;
        });
      const canInspectTask = Boolean(node.taskId || (node.workflowId && node.relationshipId));
      const isSetupNote = workflowMemoryCategory(node) === 'setup' && Boolean(node.relationshipId);
      const isSkillNote = workflowMemoryCategory(node) === 'skill' && Boolean(node.relationshipId);
      const isEngineNote = workflowMemoryCategory(node) === 'engine';
      const isRecoveryNote = workflowMemoryCategory(node) === 'recovery';
      const decisionLabel = frontierMemoryDecisionLabel(node);
      const decisionClass = frontierMemoryDecisionClass(node);
      const setupStatusLabel = setupMemoryStatusLabel(node);
      const setupStatusClass = setupMemoryStatusClass(node);
      const setupContextLabel = setupMemoryStepKindLabel(node);
      const setupLifecycleLabel = setupMemoryLifecycleLabel(node);
      const skillStatusLabel = skillMemoryStatusLabel(node);
      const skillStatusClass = skillMemoryStatusClass(node);
      const skillSourceLabel = skillMemorySourceLabel(node);
      const glyphTrailLabel = workflowMemoryGlyphTrail(node);
      const residueLabel = workflowMemoryResidueLabel(node);
      const returnStateLabel = workflowMemoryReturnStateLabel(node);
      const consentBoundaryLabel = workflowMemoryConsentBoundaryLabel(node);
      const movementStateLabel = workflowMemoryMovementStateLabel(node);
      const engineStatusLabel = engineMemoryStatusLabel(node);
      const engineStatusClass = engineMemoryStatusClass(node);
      const engineContextLabel = engineMemoryContextLabel(node);
      const engineLifecycleLabel = engineMemoryLifecycleLabel(node);
      const engineDetail = engineMemoryDetail(node);
      const recoveryStatusLabel = recoveryMemoryStatusLabel(node);
      const recoveryStatusClass = recoveryMemoryStatusClass(node);
      const recoveryReferenceLabel = recoveryMemoryReferenceLabel(node);
      const shouldOfferEngineReconnect =
        isEngineNote &&
        engineMemoryKind(node) === 'primary_engine' &&
        ['disconnected', 'degraded', 'installing'].includes(engineMemoryStatus(node));
      const localSetupAction = isSetupNote ? localSetupMemoryAction(node) : '';
      const localSetupActionLabel = isSetupNote ? localSetupMemoryActionLabel(node) : '';
      const localEngineAction = isEngineNote ? localWorkflowMemoryAction(node) : '';
      const localEngineActionLabel = isEngineNote ? localWorkflowMemoryActionLabel(node) : '';
      const noteStatusClass =
        isEngineNote
          ? engineStatusClass
          : isSetupNote
            ? setupStatusClass
            : isSkillNote
              ? skillStatusClass
              : isRecoveryNote
                ? recoveryStatusClass
                : decisionClass;
      const noteStatusLabel =
        isEngineNote
          ? engineStatusLabel
          : isSetupNote
            ? setupStatusLabel
            : isSkillNote
              ? skillStatusLabel
              : isRecoveryNote
                ? recoveryStatusLabel
                : decisionLabel;
      const isExpanded =
        state.workflowMemoryExpandedNodeId === node.nodeId ||
        (index === 0 && state.workflowMemoryFocusLabel && !state.workflowMemoryExpandedNodeId);
      const summaryText = workflowMemoryPreview(node);
      const timelineDayKey = workflowMemoryTimelineDayKey(node.updatedAt || node.createdAt);
      const timelineHeading =
        timelineDayKey !== previousTimelineDayKey
          ? '<div class="task-meta"><span>' + escapeHtml(workflowMemoryTimelineDayLabel(node.updatedAt || node.createdAt)) + '</span></div>'
          : '';
      previousTimelineDayKey = timelineDayKey;
      return focusNote + timelineHeading + '' +
        '<div class="task-card">' +
          '<div class="pill-row">' +
            '<span class="pill">' + escapeHtml(workflowMemoryCategoryLabel(node)) + '</span>' +
            '<span class="' + escapeHtml(noteStatusClass) + '">' + escapeHtml(noteStatusLabel) + '</span>' +
            (node.workflowId === state.selectedFrontierId ? '<span class="pill">active frontier</span>' : '') +
            '<span class="pill">' + escapeHtml(absoluteDateTimeLabel(node.updatedAt || node.createdAt) || 'recent') + '</span>' +
          '</div>' +
          '<h3>' + escapeHtml(node.title || 'Workflow memory') + '</h3>' +
          '<p>' + escapeHtml(isExpanded ? String(node.body || '') : summaryText) + '</p>' +
          '<div class="connection-actions">' +
            '<button type="button" class="ghost" data-workflow-memory-toggle-id="' + escapeHtml(node.nodeId) + '">' +
              escapeHtml(isExpanded ? 'Hide detail' : 'Show detail') +
            '</button>' +
          '</div>' +
          (
            isExpanded
              ? '<div class="workflow-memory-detail">' +
                  '<div class="task-meta">' +
                    '<span>Domain: ' + escapeHtml(node.domain || 'workflow') + '</span>' +
                    (
                      isEngineNote
                        ? '<span>Context: ' + escapeHtml(engineContextLabel) + '</span>'
                        : isSetupNote
                          ? '<span>Step: ' + escapeHtml(setupContextLabel) + '</span>'
                          : isSkillNote
                            ? '<span>Source: ' + escapeHtml(skillSourceLabel) + '</span>'
                            : isRecoveryNote
                              ? '<span>Reference: ' + escapeHtml(recoveryReferenceLabel) + '</span>'
                        : node.tags && node.tags.length
                          ? '<span>Tags: ' + escapeHtml(node.tags.slice(0, 3).join(', ')) + '</span>'
                          : ''
                    ) +
                  '</div>' +
                  (
                    isEngineNote
                        ? '<p class="setup-note"><strong>Engine context:</strong> ' + escapeHtml(engineContextLabel) + '</p>' +
                          (
                            engineLifecycleLabel
                              ? '<p class="setup-note"><strong>Lifecycle:</strong> ' + escapeHtml(engineLifecycleLabel) + '</p>'
                            : ''
                        ) +
                        (
                          shouldOfferEngineReconnect && engineDetail
                            ? '<p class="setup-note setup-note--attention"><strong>Latest engine detail:</strong> ' + escapeHtml(engineDetail) + '</p>'
                            : localEngineAction && engineDetail
                              ? '<p class="setup-note setup-note--attention"><strong>Latest local detail:</strong> ' + escapeHtml(engineDetail) + '</p>'
                            : ''
                        )
                      : isSetupNote
                        ? '<p class="setup-note"><strong>Setup context:</strong> ' + escapeHtml(setupContextLabel) + '</p>' +
                          (
                            setupLifecycleLabel
                              ? '<p class="setup-note"><strong>Lifecycle:</strong> ' + escapeHtml(setupLifecycleLabel) + '</p>'
                              : ''
                          )
                      : isSkillNote
                        ? '<p class="setup-note"><strong>Skill context:</strong> ' + escapeHtml(skillSourceLabel) + '</p>' +
                          (
                            ['failed', 'pending_approval', 'disabled'].includes(skillMemoryStatus(node))
                              ? '<p class="setup-note setup-note--attention"><strong>Latest skill detail:</strong> ' + escapeHtml(String(node.body || '')) + '</p>'
                              : ''
                          )
                      : isRecoveryNote
                        ? '<p class="setup-note"><strong>Recovery reference:</strong> ' + escapeHtml(recoveryReferenceLabel) + '</p>'
                      : ''
                  ) +
                  (
                    glyphTrailLabel
                      ? '<p class="setup-note"><strong>Glyph trail:</strong> ' + escapeHtml(glyphTrailLabel) + '</p>'
                      : ''
                  ) +
                  (
                    residueLabel
                      ? '<p class="setup-note"><strong>Semantic residue:</strong> ' + escapeHtml(residueLabel) + '</p>'
                      : ''
                  ) +
                  (
                    movementStateLabel
                      ? '<p class="setup-note"><strong>Movement state:</strong> ' + escapeHtml(movementStateLabel) + '</p>'
                      : ''
                  ) +
                  (
                    consentBoundaryLabel
                      ? '<p class="setup-note setup-note--attention"><strong>Consent boundary:</strong> ' + escapeHtml(consentBoundaryLabel) + '</p>'
                      : ''
                  ) +
                  (
                    returnStateLabel
                      ? '<p class="setup-note"><strong>Return state:</strong> ' + escapeHtml(returnStateLabel) + '</p>'
                      : ''
                  ) +
                  (
                    isOpenable || canInspectTask || isSetupNote || isSkillNote || isEngineNote || isRecoveryNote
                      ? '<div class="connection-actions">' +
                          (
                            isOpenable
                              ? '<button type="button" class="ghost" data-workflow-memory-frontier-id="' + escapeHtml(node.workflowId) + '"' +
                                  (node.relationshipId ? ' data-workflow-memory-shard-id="' + escapeHtml(node.relationshipId) + '"' : '') +
                                '>' + escapeHtml(node.relationshipId ? 'Open shard' : 'Open frontier') + '</button>'
                              : ''
                          ) +
                          (
                            isSetupNote
                              ? '<button type="button" class="ghost" data-workflow-memory-setup-step-id="' + escapeHtml(node.relationshipId || '') + '">Open setup step</button>'
                              : ''
                          ) +
                          (
                            localSetupAction
                              ? '<button type="button" class="ghost" data-workflow-memory-local-action="' + escapeHtml(localSetupAction) + '">' + escapeHtml(localSetupActionLabel) + '</button>'
                              : ''
                          ) +
                          (
                            isSkillNote
                              ? '<button type="button" class="ghost" data-workflow-memory-installation-id="' + escapeHtml(node.relationshipId || '') + '">Open skill</button>'
                              : ''
                          ) +
                          (
                            isEngineNote && engineMemoryKind(node) === 'primary_engine'
                              ? '<button type="button" class="ghost" data-workflow-memory-open-engine="1">Open engine</button>'
                              : ''
                          ) +
                          (
                            localEngineAction
                              ? '<button type="button" class="ghost" data-workflow-memory-local-action="' + escapeHtml(localEngineAction) + '">' + escapeHtml(localEngineActionLabel) + '</button>'
                              : ''
                          ) +
                          (
                            shouldOfferEngineReconnect
                              ? '<button type="button" class="ghost" data-workflow-memory-connect-engine="1">Reconnect engine</button>'
                              : ''
                          ) +
                          (
                            isRecoveryNote
                              ? '<button type="button" class="ghost" data-workflow-memory-open-recovery="1">Open recovery</button>'
                              : ''
                          ) +
                          (
                            canInspectTask
                              ? '<button type="button" class="ghost" data-workflow-memory-task-id="' + escapeHtml(node.taskId || '') + '"' +
                                  ' data-workflow-memory-task-frontier-id="' + escapeHtml(node.workflowId || '') + '"' +
                                  (node.relationshipId ? ' data-workflow-memory-task-shard-id="' + escapeHtml(node.relationshipId) + '"' : '') +
                                '>Inspect task</button>'
                              : ''
                          ) +
                        '</div>'
                      : ''
                  ) +
                '</div>'
              : ''
          ) +
        '</div>';
    })
    .join('') +
    (
      state.workflowMemoryPaging.hasMore
        ? '<p class="setup-note">Older operational history is available for this current view.</p>'
          + (
              !state.workflowMemoryFocusLabel
                ? '<p class="setup-note"><strong>Matching notes:</strong> ' + escapeHtml(String(state.workflowMemoryTotalMatching || filteredEntries.length)) + '</p>'
                : ''
            )
        : (
            !state.workflowMemoryFocusLabel
              ? '<p class="setup-note"><strong>Matching notes:</strong> ' + escapeHtml(String(state.workflowMemoryTotalMatching || filteredEntries.length)) + '</p>'
              : ''
          )
        
    );

  host.querySelectorAll('[data-workflow-memory-frontier-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      const frontierId = button.getAttribute('data-workflow-memory-frontier-id');
      const shardId = button.getAttribute('data-workflow-memory-shard-id');
      if (!frontierId) return;
      if (shardId) {
        revealFrontierShard(frontierId, shardId, {
          refreshFirst: true
        });
        return;
      }
      loadFrontierSnapshot(frontierId);
    });
  });
  host.querySelectorAll('[data-workflow-memory-task-frontier-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      inspectWorkflowMemoryTask(
        button.getAttribute('data-workflow-memory-task-frontier-id'),
        button.getAttribute('data-workflow-memory-task-shard-id'),
        button.getAttribute('data-workflow-memory-task-id')
      ).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not inspect this workflow task.', 'error');
      });
    });
  });
  host.querySelectorAll('[data-workflow-memory-setup-step-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      revealSetupStep(button.getAttribute('data-workflow-memory-setup-step-id'), {
        refreshFirst: true,
        refreshGuidanceToo: true
      }).then(function (revealed) {
        if (revealed) {
          setTaskStatus('Background setup details are ready below.', 'info');
        }
      }).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not open this setup step.', 'error');
      });
    });
  });
  host.querySelectorAll('[data-workflow-memory-installation-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      const installationId = String(button.getAttribute('data-workflow-memory-installation-id') || '');
      const installation = (state.skillInstallations || []).find(function (entry) {
        return entry && entry.installationId === installationId;
      }) || null;
      if (installation && installation.source !== 'official') {
        revealImportedSkillInstallation(installation.installationId, {
          refreshFirst: true
        }).then(function (revealed) {
          if (revealed) {
            setTaskStatus('Imported skill details are ready below.', 'info');
          }
        }).catch(function (error) {
          setTaskStatus(error && error.message ? error.message : 'Could not open this skill detail.', 'error');
        });
        return;
      }
      const packageId = installation && installation.packageId ? installation.packageId : '';
      if (!packageId) {
        refreshSetup(true).then(function () {
          document.getElementById('setup-progress').scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTaskStatus('Skill installation details are ready below.', 'info');
        }).catch(function (error) {
          setTaskStatus(error && error.message ? error.message : 'Could not open this skill detail.', 'error');
        });
        return;
      }
      revealStarterSkillArtifact(packageId, {
        refreshFirst: true,
        refreshGuidanceToo: true
      }).then(function (revealed) {
        if (revealed) {
          setTaskStatus('Starter skill details are ready below.', 'info');
        }
      }).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not open this skill detail.', 'error');
      });
    });
  });
  host.querySelectorAll('[data-workflow-memory-open-recovery]').forEach(function (button) {
    button.addEventListener('click', function () {
      performNextAction({
        kind: 'review_recovery',
        title: 'Review recovery',
        detail: 'Check rollback or recovery state before making more live changes.'
      }).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not open recovery details.', 'error');
      });
    });
  });
  host.querySelectorAll('[data-workflow-memory-open-engine]').forEach(function (button) {
    button.addEventListener('click', function () {
      document.getElementById('engine-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
      $('engine-account-label').focus();
      setTaskStatus('Primary engine details are ready below.', 'info');
    });
  });
  host.querySelectorAll('[data-workflow-memory-local-action]').forEach(function (button) {
    button.addEventListener('click', function () {
      const mode = String(button.getAttribute('data-workflow-memory-local-action') || '');
      performNextAction({
        kind: mode === 'repair' ? 'repair_local_path' : 'finish_local_setup',
        title: mode === 'repair' ? 'Repair local path' : 'Finish local setup',
        detail:
          mode === 'repair'
            ? 'Inspect the degraded or disconnected local runtime or model path before local execution takes over again.'
            : 'Review the local runtime and model path so prefer local can actually take over in this workspace.'
      }).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not open local setup details.', 'error');
      });
    });
  });
  host.querySelectorAll('[data-workflow-memory-connect-engine]').forEach(function (button) {
    button.addEventListener('click', function () {
      performNextAction({
        kind: 'connect_engine',
        title: 'Choose compute path',
        detail: 'Choose how ChipOS should think and run, then verify the selected path.'
      }).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not open engine reconnect details.', 'error');
      });
    });
  });
}

function renderDiscoveredProjects() {
  const host = $('discovered-projects');
  if (!state.guidance) {
    host.innerHTML = '<div class="empty-state">Connect first to inspect server projects.</div>';
    $('load-discovered-projects-button').disabled = true;
    $('load-discovered-projects-button').textContent = 'Load more projects';
    return;
  }
  if (!state.discoveredProjects.length) {
    host.innerHTML = '<div class="empty-state">No additional project candidates were detected in the current safe roots.</div>';
  } else {
    host.innerHTML = state.discoveredProjects
      .map(function (project) {
        return '' +
          '<div class="project-card">' +
            '<h3>' + escapeHtml(project.label) + '</h3>' +
            '<p>' + escapeHtml(project.rootPath) + '</p>' +
            '<div class="task-meta">' +
              '<span>' + escapeHtml(project.programmingLanguage || 'unknown stack') + '</span>' +
              '<span>Confidence ' + escapeHtml(String(project.confidence)) + '</span>' +
              '<span>' + (project.gitInitialized ? 'git ready' : 'no git yet') + '</span>' +
            '</div>' +
            '<div class="connection-actions">' +
              '<button type="button" class="ghost" data-root-path="' + escapeHtml(project.rootPath) + '">Adopt into General</button>' +
            '</div>' +
          '</div>';
      })
      .join('');
    host.querySelectorAll('[data-root-path]').forEach(function (button) {
      button.addEventListener('click', function () {
        adoptDiscoveredProject(button.getAttribute('data-root-path'));
      });
    });
  }
  $('load-discovered-projects-button').disabled = state.discoveryPaging.loading;
  $('load-discovered-projects-button').textContent = state.discoveryPaging.loading
    ? 'Loading more projects...'
    : state.discoveryPaging.hasMore
      ? 'Load more projects'
      : 'Refresh discovery';
}

function renderManualMessage() {
  const host = $('manual-message');
  const guidance = state.guidance;
  host.textContent = guidance ? guidance.message : 'Connect to ChipOS to load the built-in founder manual for this server.';
}

function renderSuggestedPrompts() {
  const host = $('suggested-prompts');
  const guidance = state.guidance;
  if (!guidance || !guidance.suggestedPrompts.length) {
    host.innerHTML = '';
    return;
  }
  host.innerHTML = guidance.suggestedPrompts
    .map(function (prompt, index) {
      return '<button type="button" class="prompt-button" data-prompt-index="' + index + '">' + escapeHtml(prompt) + '</button>';
    })
    .join('');
  host.querySelectorAll('[data-prompt-index]').forEach(function (button) {
    button.addEventListener('click', function () {
      const index = Number(button.getAttribute('data-prompt-index'));
      $('task-input').value = guidance.suggestedPrompts[index] || '';
      $('task-input').focus();
    });
  });
}

function renderChannelMessages() {
  const host = $('channel-messages');
  const messages = state.channelMessages;
  if (!state.bootstrap || !messages.length) {
    host.innerHTML = '<div class="empty-state">' + escapeHtml(currentChannelName()) + ' has no durable messages yet. Your next request will start the visible channel history.</div>';
    $('load-older-messages-button').disabled = true;
    $('load-older-messages-button').textContent = 'Load older messages';
    return;
  }
  host.innerHTML = messages
    .map(function (message) {
      const role = message.role || 'assistant';
      return '' +
        '<div class="task-card">' +
          '<div class="pill-row">' +
            '<span class="pill">' + escapeHtml(role) + '</span>' +
            (message.workerSessionId ? '<span class="pill">worker ' + escapeHtml(message.workerSessionId) + '</span>' : '') +
          '</div>' +
          '<h3>' + escapeHtml(message.authorLabel || (role === 'user' ? 'Founder' : 'ChipOS')) + '</h3>' +
          '<p>' + escapeHtml(message.body) + '</p>' +
        '</div>';
    })
    .join('');
  $('load-older-messages-button').disabled = !state.messagePaging.hasMore || state.messagePaging.loading;
  $('load-older-messages-button').textContent = state.messagePaging.loading
    ? 'Loading older messages...'
    : state.messagePaging.hasMore
      ? 'Load older messages'
      : 'No older messages';
}

function renderWorkerSessions() {
  const host = $('worker-sessions');
  if (!state.bootstrap) {
    host.innerHTML = '<div class="empty-state">Connect first to inspect worker lineage.</div>';
    $('load-worker-sessions-button').disabled = true;
    $('load-worker-sessions-button').textContent = 'Load worker lineage';
    return;
  }
  if (!state.workerSessionsLoaded) {
    host.innerHTML = '<div class="empty-state">Worker lineage is available on demand. Load it when you want to inspect backend session history.</div>';
    $('load-worker-sessions-button').disabled = state.workerSessionPaging.loading;
    $('load-worker-sessions-button').textContent = state.workerSessionPaging.loading ? 'Loading worker lineage...' : 'Load worker lineage';
    return;
  }
  if (!state.workerSessions.length) {
    host.innerHTML = '<div class="empty-state">No worker lineage is available for this channel yet.</div>';
    $('load-worker-sessions-button').disabled = state.workerSessionPaging.loading;
    $('load-worker-sessions-button').textContent = state.workerSessionPaging.loading
      ? 'Loading worker lineage...'
      : 'Refresh worker lineage';
    return;
  }
  host.innerHTML = state.workerSessions
    .map(function (session) {
      const isSelected = state.selectedWorkerSessionId === session.workerSessionId;
      return '' +
        '<div class="task-card">' +
          '<div class="pill-row">' +
            '<span class="pill">' + escapeHtml(session.status) + '</span>' +
            '<span class="pill">' + escapeHtml(session.backend) + '</span>' +
            '<span class="pill">' + escapeHtml(session.backendSessionId || 'pending') + '</span>' +
            (isSelected ? '<span class="pill warn">selected</span>' : '') +
          '</div>' +
          '<h3>' + escapeHtml(session.workerSessionId) + '</h3>' +
          '<p>' + escapeHtml(session.handoffSummary || 'No handoff summary captured for this worker yet.') + '</p>' +
          '<div class="task-meta">' +
            '<span>Rollovers: ' + escapeHtml(String(session.rolloverCount || 0)) + '</span>' +
            '<span>Engine: ' + escapeHtml(session.engineId || 'local') + '</span>' +
            '<span>Previous: ' + escapeHtml(session.previousWorkerSessionId || 'none') + '</span>' +
          '</div>' +
          '<div class="connection-actions">' +
            '<button type="button" class="ghost" data-worker-session-id="' + escapeHtml(session.workerSessionId) + '">Inspect session</button>' +
          '</div>' +
        '</div>';
    })
    .join('');
  host.querySelectorAll('[data-worker-session-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      loadWorkerSessionDetail(button.getAttribute('data-worker-session-id'));
    });
  });
  $('load-worker-sessions-button').disabled = state.workerSessionPaging.loading;
  $('load-worker-sessions-button').textContent = state.workerSessionPaging.loading
    ? 'Loading worker lineage...'
    : state.workerSessionPaging.hasMore
      ? 'Load older sessions'
      : 'Refresh worker lineage';
}

function renderWorkerSessionDetail() {
  const host = $('worker-session-detail');
  if (!state.bootstrap) {
    host.innerHTML = '<div class="empty-state">Connect first to inspect a worker session.</div>';
    return;
  }
  if (!state.workerSessionsLoaded) {
    host.innerHTML = '<div class="empty-state">Load worker lineage first, then choose one session to inspect.</div>';
    return;
  }
  if (state.workerSessionDetailLoading) {
    host.innerHTML = '<div class="empty-state">Loading worker session detail...</div>';
    return;
  }
  const detail = state.workerSessionDetail;
  if (!detail || !detail.workerSession) {
    host.innerHTML = '<div class="empty-state">Choose a worker session from the lineage list to inspect it.</div>';
    return;
  }
  const previousSession = detail.previousSession;
  const nextSessions = detail.nextSessions || [];
  const messages = detail.messages || [];
  const tasks = detail.tasks || [];
  host.innerHTML =
    '<div class="task-card">' +
      '<div class="pill-row">' +
        '<span class="pill">' + escapeHtml(detail.workerSession.status) + '</span>' +
        '<span class="pill">' + escapeHtml(detail.workerSession.backend) + '</span>' +
        '<span class="pill">' + escapeHtml(detail.workerSession.backendSessionId || 'pending') + '</span>' +
      '</div>' +
      '<h3>' + escapeHtml(detail.workerSession.workerSessionId) + '</h3>' +
      '<p>' + escapeHtml(detail.workerSession.handoffSummary || 'No handoff summary was captured for this worker.') + '</p>' +
      '<div class="task-meta">' +
        '<span>Project: ' + escapeHtml(detail.project ? detail.project.label : 'unknown') + '</span>' +
        '<span>Previous: ' + escapeHtml(previousSession ? previousSession.workerSessionId : 'none') + '</span>' +
        '<span>Next: ' + escapeHtml(nextSessions.length ? String(nextSessions.length) : 'none') + '</span>' +
      '</div>' +
    '</div>' +
    '<div class="task-card">' +
      '<h3>Visible Messages</h3>' +
      (
        messages.length
          ? messages.map(function (message) {
              return '<p><strong>' + escapeHtml(message.role) + ':</strong> ' + escapeHtml(message.body) + '</p>';
            }).join('')
          : '<p class="muted">No visible messages are attached to this worker session.</p>'
      ) +
    '</div>' +
    '<div class="task-card">' +
      '<h3>Related Tasks</h3>' +
      (
        tasks.length
          ? tasks.map(function (task) {
              const summary = task.result && task.result.summary ? task.result.summary : task.request && task.request.input ? task.request.input.text : task.taskId;
              const isSelectedTask = state.selectedTaskId === task.taskId;
              return '' +
                '<div class="task-card">' +
                  '<div class="pill-row">' +
                    '<span class="pill">' + escapeHtml(task.status) + '</span>' +
                    (isSelectedTask ? '<span class="pill warn">selected</span>' : '') +
                  '</div>' +
                  '<p><strong>' + escapeHtml(task.plan && task.plan.lane ? task.plan.lane : 'unknown') + ':</strong> ' + escapeHtml(summary) + '</p>' +
                  '<div class="connection-actions">' +
                    '<button type="button" class="ghost" data-task-inspect-id="' + escapeHtml(task.taskId) + '">Inspect task</button>' +
                  '</div>' +
                '</div>';
            }).join('')
          : '<p class="muted">No related task records were captured for this worker session.</p>'
      ) +
    '</div>' +
    '<div class="task-card">' +
      '<h3>Lineage</h3>' +
      '<p><strong>Previous:</strong> ' + escapeHtml(previousSession ? previousSession.backendSessionId || previousSession.workerSessionId : 'none') + '</p>' +
      '<p><strong>Next:</strong> ' + escapeHtml(nextSessions.length ? nextSessions.map(function (entry) { return entry.backendSessionId || entry.workerSessionId; }).join(', ') : 'none') + '</p>' +
    '</div>';
  host.querySelectorAll('[data-task-inspect-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      loadTaskDetail(button.getAttribute('data-task-inspect-id'));
    });
  });
}

function renderRecentTasks() {
  const host = $('recent-tasks');
  if (!state.bootstrap || !state.recentTasks.length) {
    host.innerHTML = '<div class="empty-state">No recent task history for this channel yet.</div>';
    $('load-older-tasks-button').disabled = true;
    $('load-older-tasks-button').textContent = 'Load older work';
    return;
  }
  host.innerHTML = state.recentTasks
    .map(function (task) {
      const summary = task.result && task.result.summary ? task.result.summary : task.request && task.request.input ? task.request.input.text : 'No summary';
      const isSelected = state.selectedTaskId === task.taskId;
      return '' +
        '<article class="task-card">' +
          '<div class="pill-row">' +
            '<span class="pill">' + escapeHtml(task.status) + '</span>' +
            (isSelected ? '<span class="pill warn">selected</span>' : '') +
          '</div>' +
          '<h3>' + escapeHtml(summary) + '</h3>' +
          '<p>' + escapeHtml(task.request && task.request.input ? task.request.input.text : '') + '</p>' +
          '<div class="task-meta">' +
            '<span>Status: ' + escapeHtml(task.status) + '</span>' +
            '<span>Lane: ' + escapeHtml(task.plan && task.plan.lane ? task.plan.lane : 'unknown') + '</span>' +
            '<span>Updated: ' + escapeHtml(task.updatedAt) + '</span>' +
          '</div>' +
          '<div class="connection-actions">' +
            '<button type="button" class="ghost" data-recent-task-id="' + escapeHtml(task.taskId) + '">Inspect task</button>' +
          '</div>' +
        '</article>';
    })
    .join('');
  host.querySelectorAll('[data-recent-task-id]').forEach(function (button) {
    button.addEventListener('click', function () {
      loadTaskDetail(button.getAttribute('data-recent-task-id'));
    });
  });
  $('load-older-tasks-button').disabled = !state.taskPaging.hasMore || state.taskPaging.loading;
  $('load-older-tasks-button').textContent = state.taskPaging.loading
    ? 'Loading older work...'
    : state.taskPaging.hasMore
      ? 'Load older work'
      : 'No older work';
}

function renderTaskDetail() {
  const host = $('task-detail');
  if (!state.bootstrap) {
    host.innerHTML = '<div class="empty-state">Connect first to inspect one task at a time.</div>';
    return;
  }
  if (state.taskDetailLoading) {
    host.innerHTML = '<div class="empty-state">Loading task detail...</div>';
    return;
  }
  const detail = state.taskDetail;
  if (!detail || !detail.task) {
    host.innerHTML = '<div class="empty-state">Choose a task from Recent Work or a worker session to inspect it.</div>';
    return;
  }
  const task = detail.task;
  const taskMetadata = task.request && task.request.metadata ? task.request.metadata : {};
  const relatedFrontierId = taskMetadata && taskMetadata.frontierId ? String(taskMetadata.frontierId) : '';
  const relatedShardId = taskMetadata && taskMetadata.shardId ? String(taskMetadata.shardId) : '';
  const relatedSetupStepId = taskMetadata && taskMetadata.setupStepId ? String(taskMetadata.setupStepId) : '';
  const relatedCategory =
    taskMetadata && taskMetadata.source === 'frontier_dispatch'
      ? 'frontier'
      : taskMetadata && taskMetadata.source === 'setup_dispatch'
        ? 'setup'
        : 'all';
  const glyphState = detail.glyphState || null;
  const retrievalNodes = task.retrieval && task.retrieval.nodes ? task.retrieval.nodes : [];
  const auditEvents = detail.auditEvents || [];
  const messages = detail.messages || [];
  host.innerHTML =
    '<div class="task-card">' +
      '<div class="pill-row">' +
        '<span class="pill">' + escapeHtml(task.status) + '</span>' +
        '<span class="pill">' + escapeHtml(task.plan && task.plan.lane ? task.plan.lane : 'unknown') + '</span>' +
        '<span class="pill">' + escapeHtml(task.plan && task.plan.executionPath ? task.plan.executionPath : 'work') + '</span>' +
      '</div>' +
      '<h3>' + escapeHtml(task.result && task.result.summary ? task.result.summary : task.request && task.request.input ? task.request.input.text : task.taskId) + '</h3>' +
      '<p>' + escapeHtml(task.request && task.request.input ? task.request.input.text : 'No founder input recorded for this task.') + '</p>' +
      '<div class="task-meta">' +
        '<span>Project: ' + escapeHtml(detail.project ? detail.project.label : 'unbound') + '</span>' +
        '<span>Worker: ' + escapeHtml(detail.workerSession ? detail.workerSession.workerSessionId : 'none') + '</span>' +
        '<span>Approval: ' + escapeHtml(task.plan && task.plan.approvalRequired ? 'required' : 'not required') + '</span>' +
      '</div>' +
      '<div class="connection-actions">' +
        '<button type="button" class="ghost" id="task-detail-history-button">Related history</button>' +
      '</div>' +
    '</div>' +
    '<div class="task-card">' +
      '<h3>Glyph State</h3>' +
      (
        glyphState
          ? '<p><strong>Becoming:</strong> ' + escapeHtml(glyphState.becoming.glyph + ' ' + glyphState.becoming.summary) + '</p>' +
            '<p><strong>Consent:</strong> ' + escapeHtml(glyphState.consent.state + ' - ' + glyphState.consent.summary) + '</p>' +
            '<p><strong>Movement:</strong> ' + escapeHtml(glyphState.movement.state + ' - ' + glyphState.movement.summary) + '</p>' +
            '<p><strong>Residue:</strong> ' + escapeHtml(glyphState.residue.state + ' - ' + glyphState.residue.summary) + '</p>' +
            '<p><strong>Return:</strong> ' + escapeHtml(glyphState.return.state + ' - ' + glyphState.return.summary) + '</p>' +
            '<p><strong>Core law:</strong> ' +
              escapeHtml(
                'No movement without consent = ' +
                  (glyphState.laws && glyphState.laws.noMovementWithoutConsent ? 'kept' : 'broken') +
                  '; No becoming without return = ' +
                  (glyphState.laws && glyphState.laws.noBecomingWithoutReturn ? 'kept' : 'broken')
              ) +
            '</p>' +
            '<p><strong>Heart:</strong> ' + escapeHtml(glyphState.heart.summary) + '</p>'
          : '<p class="muted">No glyph state projection is available for this task yet.</p>'
      ) +
    '</div>' +
    '<div class="task-card">' +
      '<h3>Plan + Result</h3>' +
      '<p><strong>App:</strong> ' + escapeHtml(task.plan && task.plan.app ? task.plan.app.name : 'unknown') + '</p>' +
      '<p><strong>Skill:</strong> ' + escapeHtml(task.plan && task.plan.skill ? task.plan.skill.name : 'unknown') + '</p>' +
      '<p><strong>Execution path:</strong> ' + escapeHtml(task.plan && task.plan.executionPath ? task.plan.executionPath : 'n/a') + '</p>' +
      (
        task.plan && task.plan.preferredSkillId && task.plan.preferredSkillId !== (task.plan.skill && task.plan.skill.skillId)
          ? '<p><strong>Installed capability:</strong> ' + escapeHtml(task.plan.preferredSkillId) + '</p>'
          : ''
      ) +
      '<p><strong>Risk:</strong> ' + escapeHtml(task.plan && task.plan.risk ? task.plan.risk : 'unknown') + '</p>' +
      '<p><strong>Reason:</strong> ' + escapeHtml(task.plan && task.plan.reasonCode ? task.plan.reasonCode : 'n/a') + '</p>' +
      '<p><strong>Output:</strong> ' + escapeHtml(task.result && task.result.output ? task.result.output : 'No task output captured.') + '</p>' +
    '</div>' +
    '<div class="task-card">' +
      '<h3>Retrieval</h3>' +
      (
        retrievalNodes.length
          ? retrievalNodes.map(function (node) {
              return '<p><strong>' + escapeHtml(node.domain) + ':</strong> ' + escapeHtml(node.title) + '</p>';
            }).join('')
          : '<p class="muted">No retrieval nodes were attached to this task.</p>'
      ) +
    '</div>' +
    '<div class="task-card">' +
      '<h3>Visible Messages</h3>' +
      (
        messages.length
          ? messages.map(function (message) {
              return '<p><strong>' + escapeHtml(message.role) + ':</strong> ' + escapeHtml(message.body) + '</p>';
            }).join('')
          : '<p class="muted">No visible channel messages were attached to this task.</p>'
      ) +
    '</div>' +
    '<div class="task-card">' +
      '<h3>Audit Trail</h3>' +
      (
        auditEvents.length
          ? auditEvents.map(function (event) {
              return '<p><strong>' + escapeHtml(event.action) + ':</strong> ' + escapeHtml(event.outcome) + ' at ' + escapeHtml(event.createdAt) + '</p>';
            }).join('')
          : '<p class="muted">No task-scoped audit events were found for this task.</p>'
      ) +
    '</div>';

  const historyButton = $('task-detail-history-button');
  if (historyButton) {
    historyButton.addEventListener('click', function () {
      focusWorkflowMemoryContext({
        frontierId: relatedFrontierId || undefined,
        relationshipId: relatedShardId || relatedSetupStepId || undefined,
        taskId: task.taskId,
        category: relatedCategory,
        label: 'History for task "' + (task.result && task.result.summary ? task.result.summary : task.taskId) + '"'
      }).catch(function (error) {
        setTaskStatus(error && error.message ? error.message : 'Could not load related operational history.', 'error');
      });
    });
  }
}

function render() {
  $('connect-button').disabled = state.loading;
  $('disconnect-button').disabled = state.loading;
  renderTaskStatusAction();
  renderActiveChannelChrome();
  renderSessionSummary();
  renderSetupProgress();
  renderImportedSkills();
  renderChannels();
  renderEnginePanel();
  renderPolicyPanel();
  renderWarnings();
  renderFrontiers();
  renderFrontierDetail();
  renderWorkerSessions();
  renderWorkerSessionDetail();
  renderTaskDetail();
  renderNextActions();
  renderWorkflowMemory();
  renderDiscoveredProjects();
  renderManualMessage();
  renderSuggestedPrompts();
  renderChannelMessages();
  renderRecentTasks();
}

document.getElementById('connection-form').addEventListener('submit', function (event) {
  event.preventDefault();
  connectAndLoad();
});

document.getElementById('disconnect-button').addEventListener('click', function () {
  clearConnectionState();
});

document.getElementById('create-channel-button').addEventListener('click', function () {
  createWorkstreamChannel();
});

document.getElementById('task-form').addEventListener('submit', function (event) {
  event.preventDefault();
  sendTask();
});

document.getElementById('imported-skill-form').addEventListener('submit', function (event) {
  event.preventDefault();
  importOpenClawSkillFromForm();
});

document.getElementById('task-status-action').addEventListener('click', function () {
  handleTaskStatusAction().catch(function (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not open this setup action.', 'error');
  });
});

document.getElementById('engine-form').addEventListener('submit', function (event) {
  event.preventDefault();
  saveEngineConnection();
});

document.getElementById('engine-execution-path').addEventListener('change', function () {
  syncEngineExecutionPathFields();
});

document.getElementById('engine-auth-mode').addEventListener('change', function () {
  syncEngineExecutionPathFields();
});

document.getElementById('policy-form').addEventListener('submit', function (event) {
  event.preventDefault();
  saveCompanyPolicy();
});

document.getElementById('open-engine-history-button').addEventListener('click', function () {
  const engine = state.bootstrap && state.bootstrap.primaryEngine ? state.bootstrap.primaryEngine : null;
  if (!engine) {
    setTaskStatus('No primary engine history is available yet.', 'error');
    return;
  }
  focusWorkflowMemoryContext({
    relationshipId: engine.engineId,
    category: 'engine',
    label: 'History for primary engine'
  }).catch(function (error) {
    setTaskStatus(error && error.message ? error.message : 'Could not open engine history.', 'error');
  });
});

document.getElementById('frontier-form').addEventListener('submit', function (event) {
  event.preventDefault();
  createFrontierFromForm();
});

document.getElementById('load-older-messages-button').addEventListener('click', function () {
  loadOlderMessages();
});

document.getElementById('load-worker-sessions-button').addEventListener('click', function () {
  handleWorkerSessionsButton();
});

document.getElementById('load-older-tasks-button').addEventListener('click', function () {
  loadOlderTasks();
});

document.getElementById('load-discovered-projects-button').addEventListener('click', function () {
  loadMoreDiscoveredProjects();
});

document.getElementById('refresh-frontiers-button').addEventListener('click', function () {
  refreshFrontiers();
});

document.getElementById('refresh-workflow-memory-button').addEventListener('click', function () {
  loadWorkflowMemory(false, { reset: true });
});

document.getElementById('toggle-workflow-memory-scope-button').addEventListener('click', function () {
  if (!state.selectedFrontierId) return;
  state.workflowMemoryScope = state.workflowMemoryScope === 'frontier' ? 'workspace' : 'frontier';
  loadWorkflowMemory(false, { reset: true });
});

document.getElementById('toggle-workflow-memory-category-button').addEventListener('click', function () {
  state.workflowMemoryCategory =
    state.workflowMemoryCategory === 'all'
      ? 'frontier'
      : state.workflowMemoryCategory === 'frontier'
        ? 'setup'
        : state.workflowMemoryCategory === 'setup'
          ? 'skill'
          : state.workflowMemoryCategory === 'skill'
            ? 'engine'
            : state.workflowMemoryCategory === 'engine'
              ? 'recovery'
              : 'all';
  loadWorkflowMemory(false, { reset: true });
});

document.getElementById('toggle-workflow-memory-filter-button').addEventListener('click', function () {
  state.workflowMemoryFilter =
    state.workflowMemoryFilter === 'all'
      ? 'follow_up'
      : state.workflowMemoryFilter === 'follow_up'
        ? 'cleared'
        : 'all';
  loadWorkflowMemory(false, { reset: true });
});

document.getElementById('toggle-workflow-memory-status-button').addEventListener('click', function () {
  state.workflowMemoryStatus =
    state.workflowMemoryStatus === 'all'
      ? 'attention'
      : state.workflowMemoryStatus === 'attention'
        ? 'stable'
        : 'all';
  loadWorkflowMemory(false, { reset: true });
});

document.getElementById('toggle-workflow-memory-range-button').addEventListener('click', function () {
  state.workflowMemoryRange =
    state.workflowMemoryRange === 'all'
      ? '24h'
      : state.workflowMemoryRange === '24h'
        ? '7d'
        : 'all';
  loadWorkflowMemory(false, { reset: true });
});

document.getElementById('clear-workflow-memory-focus-button').addEventListener('click', function () {
  clearWorkflowMemoryFocus();
  loadWorkflowMemory(false, { reset: true });
});

document.getElementById('load-older-workflow-memory-button').addEventListener('click', function () {
  loadWorkflowMemory(false, { reset: false });
});

document.getElementById('search-workflow-memory-button').addEventListener('click', function () {
  state.workflowMemoryQuery = String(($('workflow-memory-search') && $('workflow-memory-search').value) || '').trim();
  loadWorkflowMemory(false, { reset: true });
});

document.getElementById('workflow-memory-search').addEventListener('keydown', function (event) {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  state.workflowMemoryQuery = String(($('workflow-memory-search') && $('workflow-memory-search').value) || '').trim();
  loadWorkflowMemory(false, { reset: true });
});

loadConnectionFromStorage();
render();
tryInitialAutoConnect();
`;

  return escapeInlineScript(script);
}
