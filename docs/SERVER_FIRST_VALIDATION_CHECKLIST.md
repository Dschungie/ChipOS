# Server-First Production Validation Checklist

This checklist prepares a future ChipOS production validation run without
starting a real server install.

The public production truth remains server-first. A local Mac preview or
internal local install/test path is useful for QA, but it does not replace the
official first-time production path on a supported server.

## Claim Boundary

Use this checklist to validate the path promised by the public install story:

- choose the real environment before changing anything
- use a supported server for first-time production deployment
- audit the real server before mutation
- install the protected ChipOS base from the official repository
- verify service health and browser reachability
- prepare founder owner access before handoff
- leave company-specific expansion inside ChipOS after first boot

Do not use this checklist to deploy to a laptop or desktop as the public
production path.

## Exact Prerequisites

### Installer Machine

The machine running the coding agent or bootstrap command needs:

- this repository checked out at the reviewed reference to validate
- Node.js 22+ and npm available for the repo tooling
- OpenSSH client available as `ssh`
- `sshpass` for the current deterministic password-based SSH transport
- `rsync` for syncing the core app to the target
- `curl` for browser reachability and health checks
- no secrets pasted into shell history

Current implementation note: SSH key authentication is preferred as product
direction, but the deterministic SSH transport currently requires
password-based root SSH plus `sshpass`. If only SSH-key or non-root access is
available, treat that as an installer blocker to surface, not something to hide.

### Target Server

The target server needs:

- Ubuntu 22.04 or newer
- `systemd` and `systemctl`
- Node.js 22+
- npm
- at least 2048 MB RAM
- at least 4 GiB free disk across `/`, `/var`, and `/opt`
- root SSH access for the current deterministic bootstrap
- browser/network reachability to `http://SERVER_HOST:4321` after bootstrap
- approval before overwriting existing ChipOS state or service configuration

The current bootstrap writes or manages:

- `/opt/chipos`
- `/var/lib/chipos/runtime-state`
- `/etc/chipos/chipos.env`
- `/etc/systemd/system/chipos.service`
- the `chipos` system user
- the `chipos` systemd service

Because the app sync step uses the ChipOS install root, stop and ask before a
real run if `/opt/chipos`, `/var/lib/chipos`, `/etc/chipos`, or the `chipos`
service already exist.

### Founder Owner Inputs

Collect these through a secure editor or password manager flow, not shell
history:

- `serverHost`
- `rootPassword`
- `ownerEmail`
- `ownerPassword`
- `preferredLanguage`: `en`, `de`, or `vi`
- `installerFlavor`: `codex` or `claude`
- `engineAuthMode`: `account_login` or `api_key`
- `engineAccountLabel` when using account login
- `engineApiKey` only when using the advanced API-key path

Do not print root passwords, owner passwords, API keys, tokens, or generated
state secrets in logs or reports.

## Safe Validation Without A Server

These checks are safe before a real server target exists:

- read the current public website claims and compare them to repo docs
- run `npm run check`
- run `npm test`
- render the installer example config
- render the installer plan as text or JSON
- run the deterministic installer through `--transport dry-run`
- inspect generated plan steps and handoff reporting
- verify local/internal Mac preflight separately from production readiness

These checks do not prove production deployment. They only prove the repo can
plan the supported path and that the deterministic bootstrap reporting still
matches the public contract.

## Must Wait For A Real Server

These checks require a real supported target and explicit approval:

- SSH reachability to the target
- Ubuntu version validation from `/etc/os-release`
- disk validation across `/`, `/var`, and `/opt`
- memory validation from `free -m`
- systemd, Node.js, and npm validation on the target
- creating the `chipos` user
- syncing files to `/opt/chipos`
- writing `/etc/chipos/chipos.env`
- writing `/etc/systemd/system/chipos.service`
- enabling and starting the `chipos` service
- browser reachability to `http://SERVER_HOST:4321/health`
- founder owner creation and handoff against the live instance
- primary engine verification against the chosen real engine path
- basic task execution through the live instance

## Future Command Sequence

Do not run the SSH transport until a real supported server target is confirmed
and the owner has approved the target and mutation scope.

From the runtime repo:

```sh
cd /Users/zayd/Documents/ChipOS/ChipOS-runtime
git switch main
git pull --ff-only origin main
git rev-parse HEAD
node /Users/zayd/Documents/ChipOS/.tooling/npm/bin/npm-cli.js run check
node /Users/zayd/Documents/ChipOS/.tooling/npm/bin/npm-cli.js test
```

Prepare the future server config through an editor, not shell history:

```sh
umask 077
touch /tmp/chipos-server-validation.json
chmod 600 /tmp/chipos-server-validation.json
"${EDITOR:-vi}" /tmp/chipos-server-validation.json
```

Use this shape in the editor and replace placeholders securely:

```json
{
  "serverHost": "SERVER_IP_OR_DOMAIN",
  "rootPassword": "REPLACE_WITH_REAL_ROOT_PASSWORD",
  "ownerEmail": "founder@example.com",
  "ownerPassword": "REPLACE_WITH_STRONG_OWNER_PASSWORD",
  "preferredLanguage": "en",
  "installerFlavor": "codex",
  "engineAuthMode": "account_login",
  "engineAccountLabel": "founder@example.com"
}
```

For the advanced API-key path only, use:

```json
{
  "installerFlavor": "codex",
  "engineAuthMode": "api_key",
  "engineApiKey": "REPLACE_WITH_REAL_ENGINE_API_KEY"
}
```

Render the non-mutating plan:

```sh
node /Users/zayd/Documents/ChipOS/.tooling/npm/bin/npm-cli.js run installer:plan -- --config /tmp/chipos-server-validation.json --report-json
```

Run a non-mutating dry run:

```sh
node /Users/zayd/Documents/ChipOS/.tooling/npm/bin/npm-cli.js run installer:plan -- --config /tmp/chipos-server-validation.json --run --transport dry-run --report-json --state-file /tmp/chipos-server-validation.checkpoint.json
```

Only after explicit approval for a real supported server target, run SSH
transport:

```sh
node /Users/zayd/Documents/ChipOS/.tooling/npm/bin/npm-cli.js run installer:plan -- --config /tmp/chipos-server-validation.json --run --transport ssh --report-json --state-file /tmp/chipos-server-validation.checkpoint.json
```

If the SSH run stops at a founder-blocking issue, fix the blocker first, then
resume from the checkpoint:

```sh
node /Users/zayd/Documents/ChipOS/.tooling/npm/bin/npm-cli.js run installer:plan -- --config /tmp/chipos-server-validation.json --resume --transport ssh --report-json --state-file /tmp/chipos-server-validation.checkpoint.json
```

After successful bootstrap, verify the browser health endpoint:

```sh
curl -fsS http://SERVER_IP_OR_DOMAIN:4321/health
```

Then open the founder preview URL reported by the installer and complete the
owner handoff inside ChipOS.

## Expected Milestone Interpretation

- `planned`: no server mutation has started.
- `running`: deterministic bootstrap is in progress or checkpointed.
- `failed` with `resume_after_fix`: fix the named blocker, then resume.
- `failed` with `restart_recommended`: do not resume until target state is reviewed.
- `handoff_ready`: the protected base reached the 75% founder handoff target.

The 75% handoff target means deterministic foundation bootstrap completed. The
remaining 25% is governed expansion inside the live ChipOS app, not more hidden
terminal bootstrap.

## Current No-Deploy QA Status

As of the post-merge validation for PR #5:

- merged `main` check passed
- full test suite passed
- internal Mac local install/test path remained `fully_ready`
- no production/server deployment was started
- no live website or production server was touched

## Known Gaps Before Real Production Validation

- a real supported Ubuntu server target is still required
- current deterministic SSH execution still requires root password plus
  `sshpass`
- SSH-key-first and non-root sudo bootstrap are not first-class in the current
  deterministic transport
- a real production run still needs owner approval for target mutation
- live founder handoff still must be verified on the real target
- public website wording is slightly more environment-first than the older repo
  prompt wording, but both preserve the server-first public production truth
