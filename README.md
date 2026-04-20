# ChipOS

ChipOS is a self-hosted AI workspace for founders, operators, and teams who want memory, workflows, and system value to stay on infrastructure they control.

ChipOS is not meant to be introduced through a traditional installer. It is deployed through a supported coding agent from the official open-source repository. Today, the official first-time deployment path is a supported server you control. The coding agent audits the real server, adapts the deployment to the actual environment, installs the protected Chip base, verifies health, prepares founder access, and then hands the founder into the live Chip experience in the browser.

Every ChipOS install starts with the same protected Chip base. After that, each company builds its own operating layer on top.

One prompt. One repository. One governed branching flow to bringing ChipOS online.

## At A Glance

- Entry: paste one prompt into a supported coding agent
- Official first install today: supported server deployment
- Fallback when the real server is not ready yet: managed setup / operator handoff
- Source of truth: this open-source repository
- Protected first layer: the Chip base
- Human control: approval-aware and phase-visible deployment
- Handoff: founder enters live Chip in the browser

## Why Founders Trust This

- Open source: the deployment model is defined in this repository
- Protected base: every valid ChipOS install begins with the same Chip foundation
- Approval-aware: destructive changes require human approval
- Health-verified: ChipOS is not considered live until health and browser access are confirmed
- Clear handoff: the founder receives a preview URL, temporary access, and the next step

## Deployment Flow

```mermaid
flowchart LR
    A["Founder Copies Prompt"] --> B["Coding Agent Reads Repo"]
    B --> C["Phase 1-2: Audit and Prepare"]
    C --> D["Phase 3: Install Protected Chip Base"]
    D --> E["Phase 4: Publish Founder Access"]
    E --> F["Phase 5: Founder Claim in Browser"]
    F --> G["Company Layer Expands Inside ChipOS"]
```

## Quick Start

Paste this into a supported coding agent:

```text
First ask whether I want:
1. the supported ChipOS server deployment on a real server I already have,
2. a local preview path on this machine, or
3. a managed setup / operator handoff path because I still need help with the real server target.

If I choose server deployment, first confirm that the current machine is the real supported server target. If the current machine is only a local laptop or desktop, stop and ask for the actual server SSH host or command, the server IP or domain plus login user, or confirmation that I want a different path instead.
Once the real server target is confirmed, collect the current deterministic bootstrap inputs the installer actually uses: serverHost, rootPassword, ownerEmail, ownerPassword, preferredLanguage, installerFlavor, engineAuthMode, and engine credential if needed.
If I choose local preview, explain clearly that ChipOS currently supports server-first deployment as the official non-technical install path, and that local preview on this machine does not replace the supported production path.
If I choose managed setup / operator handoff, explain clearly that ChipOS still needs a supported server target for the official path, then ask for the minimum handoff details needed from the operator or internal team instead of pretending the founder should already know SSH and machine targeting.

If I choose server deployment:

Audit this server and install ChipOS from the official repository:
https://github.com/Dschungie/ChipOS

Read the repository instructions first.
Follow the official ChipOS deployment contract only.
Adapt the installation to the real server environment.
Ask before destructive changes.
Verify service health and browser access before finishing.
Publish the founder preview URL and create founder claim access before completion.
Then give me the final ChipOS URL, the founder access details, and the next founder step.
```

This short prompt is the public entrypoint. The detailed rules for the coding agent live in:

- [INSTALL.md](./INSTALL.md)
- [AGENTS.md](./AGENTS.md)
- [DEPLOYMENT_CONTRACT.md](./DEPLOYMENT_CONTRACT.md)
- [DEPLOYMENT_CHANNELS.md](./DEPLOYMENT_CHANNELS.md)
- [INSTALL_FLOW.md](./INSTALL_FLOW.md)
- [SUPPORTED_ENVIRONMENTS.md](./SUPPORTED_ENVIRONMENTS.md)

The canonical public prompt also lives at [PROMPTS/install.md](./PROMPTS/install.md).

For deployments that should point at a reviewed commit or tagged release, use [PROMPTS/install-from-reference.md](./PROMPTS/install-from-reference.md).

For production use, prefer a tagged release or an explicitly reviewed commit when that deployment path is available in your environment. Do not treat an unreviewed moving target as a production safety guarantee.

## Choose Your Path

Today, ChipOS has one official first-time deployment path for non-technical operators:

- supported server deployment

And two important non-production or handoff branches the coding agent should surface clearly:

- local preview on this machine
- managed setup / operator handoff when the real server target is not ready yet

That means:

- a supported Ubuntu server you control
- a supported coding agent
- a governed bootstrap and founder handoff path

Local operation still matters to ChipOS, but it currently shows up in a different place:

- local-first execution after install
- local runtime and local model paths inside ChipOS
- developer or maintainer exploration of the repo

These are not the same thing as a supported first-time local install for non-technical users.

If a coding agent is asked to install ChipOS locally today, it should say so clearly instead of pretending that the official founder install path already exists on laptops or desktops.

If the user chooses server deployment but the coding agent only sees a local laptop or desktop, it should stop and ask for the real server target instead of acting as if the wrong machine is the production destination.

Current implementation note:

- the public prompt can still start by asking for the real server target in human terms
- once the target is confirmed, the deterministic bootstrap currently expects root-password-based server bootstrap plus founder owner credentials
- if those implementation inputs are not available yet, the honest next move is managed setup / operator handoff

## Start Here

If you are evaluating or deploying ChipOS as a founder, operator, or human reviewer, start here:

1. [INSTALL.md](./INSTALL.md)
2. [SUPPORTED_ENVIRONMENTS.md](./SUPPORTED_ENVIRONMENTS.md)
3. [DEPLOYMENT_CHANNELS.md](./DEPLOYMENT_CHANNELS.md)
4. [DEPLOYMENT_CONTRACT.md](./DEPLOYMENT_CONTRACT.md)
5. [docs/SERVER_FIRST_VALIDATION_CHECKLIST.md](./docs/SERVER_FIRST_VALIDATION_CHECKLIST.md)

If you are a coding agent deploying ChipOS, start here:

1. [AGENTS.md](./AGENTS.md)
2. [DEPLOYMENT_CONTRACT.md](./DEPLOYMENT_CONTRACT.md)
3. [DEPLOYMENT_CHANNELS.md](./DEPLOYMENT_CHANNELS.md)
4. [INSTALL_FLOW.md](./INSTALL_FLOW.md)
5. [SUPPORTED_ENVIRONMENTS.md](./SUPPORTED_ENVIRONMENTS.md)

## What ChipOS Installs

### Protected Chip Base

This is the non-negotiable layer that defines what Chip is and how Chip behaves. It includes:

- security posture
- data treatment rules
- approval behavior
- auditability
- memory continuity
- identity and context awareness
- behavioral constitution
- execution boundaries

### Company Layer

This is the company-specific operating layer that grows after the protected base is live. It can include:

- workflows
- internal tools
- automations
- apps
- connectors
- company memory extensions
- org-specific policies
- team operating structure

## How ChipOS Comes Online

ChipOS deployment follows five visible phases:

1. Audit the environment
2. Prepare the secure foundation
3. Install the protected Chip base
4. Publish and verify founder access
5. Founder claim and company expansion

Read the human walkthrough in [INSTALL.md](./INSTALL.md) and the detailed phase explanation in [INSTALL_FLOW.md](./INSTALL_FLOW.md).

## Founder Handoff

ChipOS deployment is not complete when the service is merely healthy.

ChipOS deployment is complete when all of the following are true:

- the protected Chip base is installed
- the live app is reachable in the browser
- the founder has a preview URL or founder entrypoint
- temporary founder access has been prepared
- the founder knows the next step inside ChipOS

The intended completion shape is:

- installed
- published
- claimed

The coding agent installs the base. ChipOS then hands the founder into the live interface.

## Repository Truth

These files define the current deployment model:

- [INSTALL.md](./INSTALL.md)
- [AGENTS.md](./AGENTS.md)
- [DEPLOYMENT_CONTRACT.md](./DEPLOYMENT_CONTRACT.md)
- [DEPLOYMENT_CHANNELS.md](./DEPLOYMENT_CHANNELS.md)
- [INSTALL_FLOW.md](./INSTALL_FLOW.md)
- [CHANGELOG.md](./CHANGELOG.md)
- [SUPPORTED_ENVIRONMENTS.md](./SUPPORTED_ENVIRONMENTS.md)
- [PROMPTS/install.md](./PROMPTS/install.md)
- [PROMPTS/install-from-reference.md](./PROMPTS/install-from-reference.md)

Historical and deeper architecture references remain in:

- [docs/AI_FIRST_DEPLOYMENT_MODEL.md](./docs/AI_FIRST_DEPLOYMENT_MODEL.md)
- [docs/CHIP_BASE_AND_EXECUTION_MODEL.md](./docs/CHIP_BASE_AND_EXECUTION_MODEL.md)
- [docs/RELEASE_PROCESS.md](./docs/RELEASE_PROCESS.md)

The root deployment docs above are the current public source of truth.

## Current Product Surface

This repository currently includes:

- company policy and jurisdiction-aware execution boundaries
- task contracts and execution routing
- structured memory, retrieval, experiences, and playbook promotion
- app and skill registries
- OpenClaw-compatible skill metadata import into the governed custom-skill lifecycle
- founder-triggered adapter review for compatible imported capabilities
- a built-in founder browser workspace served directly by the server
- background setup, repair, and guided self-expansion inside ChipOS

OpenClaw-compatible imports currently bring skill metadata into the governed ChipOS skill lifecycle. Founders can run an explicit adapter review to map compatible imports into an existing ChipOS app and lane, but ChipOS still does not execute arbitrary OpenClaw runtimes directly.

## Supported Deployment Summary

ChipOS currently treats these as the first supported deployment paths:

- Codex
- Claude Code
- Gemini CLI

The current supported server target is documented in full in [SUPPORTED_ENVIRONMENTS.md](./SUPPORTED_ENVIRONMENTS.md). The short version is:

- Ubuntu 22.04+
- `systemd`
- Node.js 22+ with `npm`
- at least 2048 MB RAM
- at least 4 GiB free disk across `/`, `/var`, `/opt`
- SSH access
- founder browser access after bootstrap

Local execution inside ChipOS is real. Official first-time local installation for non-technical operators is not yet the supported public path.

## Release Notes

- [CHANGELOG.md](./CHANGELOG.md)

## Open Source

ChipOS is open source under Apache 2.0.

- [LICENSE](./LICENSE)
- [CONTRIBUTING.md](./CONTRIBUTING.md)
- [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)
- [SECURITY.md](./SECURITY.md)
- [MAINTAINERS.md](./MAINTAINERS.md)

## Transitional Command Surface

The repo is moving from installer-first language toward bootstrap and repair language.

Current transitional commands:

- `npm run bootstrap`
- `npm run doctor`
- `npm run repair`
- `npm run check`
- `npm run build`
- `npm run demo`
- `npm run start`

Older installer-era scripts still exist in `package.json` as transitional maintainer tooling, but they should not be treated as the public founder path or the long-term ChipOS product story.

## Development Note

Development scripts may enable a local bootstrap key for convenience. Production deployments should set `CHIPOS_BOOTSTRAP_API_KEY` and should not rely on development bootstrap behavior.
