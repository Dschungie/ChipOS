# ChipOS

ChipOS is a fresh intelligence kernel for companies.

It is not just a model wrapper. It is the company-side control plane that:

- receives owner intent
- resolves company context and memory
- selects the right app, skill, and execution lane
- governs action through policy and approval
- records outcomes
- promotes successful work into reusable company intelligence

## What ChipOS Is

ChipOS is built as:

- a kernel
- a structured memory system
- an app and skill registry
- a model and executor abstraction layer
- a learning and promotion loop
- a minimal API surface
- a built-in founder browser workspace served directly by the server

ChipOS can still power other products, but the repository now also includes the first-party founder surface for the `General` channel.

## Current Scope

This repository now includes:

- constitutional movement rules
- task contracts
- internal glyph signals as additive orientation only
- company policy and jurisdiction-aware execution boundaries
- company, workspace, actor, workflow, and experience memory primitives
- persistent kernel state for policies, memory, playbooks, and task records
- app and skill registries
- model provider abstraction
- executor routing
- a simple promotion engine for successful repeated tasks
- a minimal HTTP API and demo flow
- a built-in web app that opens the active `General` founder session from one bootstrap payload

## Scripts

- `npm run check`
- `npm run build`
- `npm run demo`
- `npm run installer:plan -- --example`
- `npm run installer:plan -- --config ./installer.json`
- `npm run installer:plan -- --config ./installer.json --run`
- `npm run installer:plan -- --config ./installer.json --run --transport ssh`
- `npm run installer:plan -- --config ./installer.json --resume`
- `npm run installer:plan -- --config ./installer.json --report-json`
- `npm run installer:serve`
- `npm run start`
- `npm run test`

Development scripts explicitly enable a local bootstrap key for convenience.
Production deployments should set `CHIPOS_BOOTSTRAP_API_KEY` and should not rely on development bootstrap.

`npm run installer:plan` is the local deterministic bootstrap installer skeleton for the two-phase ChipOS install model. It can now:

- validate founder bootstrap input
- build the 0%-75% bootstrap step plan
- dry-run deterministic bootstrap execution hooks
- run the deterministic bootstrap plan through an SSH transport skeleton
- persist checkpoint state for resume across local installer restarts
- attach checkpoint guidance so failed bootstrap runs explain what to fix before resume
- render a founder-readable bootstrap report for CLI or future installer UI use
- expose structured report JSON envelopes for future visual installer work
- expose a local HTTP installer surface on `127.0.0.1` for future GUI work

Installer JSON output now has two modes:

- `--json` keeps the raw snapshot/checkpoint shape
- `--report-json` returns a structured `{ snapshot|checkpoint, report }` envelope that a GUI installer can render directly

`npm run installer:serve` starts the local bootstrap installer HTTP surface. It currently exposes:

- `GET /`
- `GET /app.js`
- `GET /app.css`
- `GET /health`
- `GET /installer/example`
- `GET /installer/checkpoint?stateFile=...`
- `POST /installer/plan`
- `POST /installer/run`
- `POST /installer/resume`
- `POST /installer/handoff/check`
- `POST /installer/handoff/session`
- `GET /installer/handoff/status?confirmationToken=...`
- `POST /installer/handoff/confirm`

It binds to `127.0.0.1:4330` by default and is meant for local installer GUI work, not shared deployment. The root shell now provides a minimal visual installer that talks to the same local JSON endpoints for plan, run, resume, checkpoint inspection, and live handoff checks.
When bootstrap reaches founder handoff, the local installer shell can open the live ChipOS app directly, prepare a one-time owner session bridge with a cryptographically random time-bound confirmation token (and reject near-expired upstream handoff tokens), confirm that the first live founder session really landed in the app, and then shift into a clean “ChipOS is live” completion state with the latest background-expansion progress, ETA, and founder-chat readiness mirrored from the live app. Handoff confirmations are also bound to the original company/workspace, must include explicit company/workspace context, are limited to loopback installer origins, and become immutable after first success so cross-route token replay or late overwrite attempts fail closed.
`/installer/resume` now fails fast with `404` when no checkpoint exists (instead of silently starting from scratch), and handoff endpoints now reject non-http(s) URLs plus credentialed `browserHandoffUrl` values with explicit `400` errors.
Installer `stateFile` inputs are now constrained to the installer runtime-state root, so HTTP endpoints cannot read/write arbitrary filesystem paths.
Relative `stateFile` inputs now resolve inside the installer runtime-state root by default (while traversal outside that root is still rejected).
Installer HTTP now rejects excessively long `stateFile` values with explicit `400` validation errors.
When `stateFile` validation fails, error messages now avoid echoing absolute runtime-state root paths.
The local installer HTTP API no longer sends permissive wildcard CORS headers; same-origin installer shell usage remains unchanged.
`/installer/resume` now also rejects installer identity/config mismatches against the saved checkpoint with `409` and explicit mismatch fields.
Installer HTTP now bounds `maxSteps` per request (`<= 100`) and rejects oversized values with explicit `400` validation errors.
Installer HTTP now returns explicit `400` for invalid JSON and `413` for oversized request bodies, without dropping the connection.
Installer CLI now also validates `--max-steps` with the same safe upper bound (`<= 100`) and fails fast on invalid values.
Installer CLI now validates `--transport` strictly and rejects unknown values instead of silently falling back.
Installer CLI now reports invalid installer-config JSON with clean founder-readable errors instead of runtime stack traces.
Installer API responses now redact absolute `stateFilePath` values by default and return runtime-state-relative paths; set `CHIPOS_INSTALLER_EXPOSE_STATEFILE_PATHS=1` only when local diagnostics need the raw absolute path.

The SSH transport is still intentionally narrow:

- deterministic shell commands execute over password-based SSH
- remote prerequisite checks now fail early with founder-readable gates (Ubuntu 22.04+, disk floor, memory floor, Node.js 22+)
- Ubuntu compatibility detection now uses a POSIX-compatible `/etc/os-release` probe command for better cross-shell reliability
- Ubuntu compatibility parsing now tolerates leading SSH/banner noise and extracts the first valid distro/version line
- successful prerequisite steps now fail closed when output is unparseable, instead of silently passing ambiguous results
- disk-capacity validation now requires explicit coverage of all required mount points (`/`, `/var`, `/opt`) before passing
- checkpoint guidance now gives parse-specific recovery actions (for `/etc/os-release`, `df -Pk`, `free -m`, and `node --version` formatting)
- disk mount-point mismatches now return mount-point-specific resume guidance (not generic “free more disk” advice)
- installer now preflights local `rsync` and `curl` tool availability with founder-blocking guidance before running affected steps
- missing local OpenSSH client (`ssh`) now returns explicit founder guidance instead of generic SSH bootstrap failure text
- missing `systemctl` during service-hosting validation now returns explicit founder guidance (instead of generic bootstrap failure text)
- browser reachability health-check failures now stay resumable (`founder_blocking`) with explicit endpoint-level recovery guidance
- unknown SSH reachability failures now default to founder-blocking recovery (instead of fatal restart recommendations)
- bootstrap HTTP hook `409` responses now classify as founder-blocking (resume-after-fix) instead of fatal restart paths
- checkpoint resume guidance now includes targeted founder actions for owner/engine bootstrap HTTP hook failures (instead of generic blocker text)
- owner, engine, and basic-task bootstrap hooks now bridge through existing ChipOS HTTP APIs
- unsupported future bootstrap hooks still fail cleanly as founder-blocking stops
- failure classification distinguishes transient, founder-blocking, and fatal paths

The final 25% remains reserved for post-login background expansion inside ChipOS.

## API

The development server exposes:

- `GET /`
- `GET /app.js`
- `GET /app.css`
- `GET /health`
- `GET /auth/whoami`
- `GET /registry`
- `GET /companies/:companyId/chat/bootstrap`
- `GET /companies/:companyId/tasks`
- `GET /companies/:companyId/policy`
- `PUT /companies/:companyId/policy`
- `GET /memory/:companyId`
- `POST /memory/:companyId`
- `POST /tasks`
- `GET /tasks/:taskId`

## Enterprise Direction

ChipOS is being built to support:

- cloud execution for lower-sensitivity US-style deployments
- regional execution for EU-style region locking
- sovereign local execution for Vietnam and other high-sovereignty customers
- provider-neutral execution so OpenAI, Claude, Kimi, and local models can sit behind one kernel

## Separation Rule

ChipOS owns:

- law
- routing
- retrieval planning
- memory activation
- lane choice
- execution contracts
- promotion and learning

Richer interfaces such as Nessha can still own:

- chat UI
- workspace UI
- inboxes
- settings
- visual task centers
- human product flows
