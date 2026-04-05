# ChipOS v1 Product Brief

For the fuller thread-derived scope, implementation audit, and current build direction, see `docs/THREAD_SCOPE_AUDIT.md`.
For the install boundary and rollout split between bootstrap and background expansion, see `docs/INSTALLER_EXPANSION_PLAN.md`.

## Product Position

ChipOS v1 is a server-installed company app for non-technical founders.

It is not a generic chatbot and it is not a separate app builder first.
It is the company app itself, and it grows through:

- governed self-changes
- owner-approved skills
- persistent company memory
- orchestration of Codex or Claude Code
- automatic local fallback when cloud engines are unavailable

## Buyer

Primary buyer:

- one non-technical founder

v1 is not designed around multi-user collaboration.

## Core Promise

Talk to your server and it builds software for you.

Operationally, that means:

- the founder talks to ChipOS in the browser
- ChipOS uses Codex or Claude Code on the server
- ChipOS can improve and extend itself
- the founder does not need to understand SSH, Git, or server internals

## Deployment Shape

ChipOS v1 is:

- one Ubuntu server
- one ChipOS instance
- one owner account
- one primary coding engine chosen during install
- one live browser app exposed from that server

The installer is:

- online only
- run locally by the user
- given the server IP/domain and root password
- responsible for bootstrap and first browser open

The installer must:

- install ChipOS
- create the owner account
- connect the primary coding engine
- fail if the primary engine is not connected

The installer must not require:

- GitHub
- Docker
- existing repo knowledge

## Engine Model

ChipOS v1 ships as two installer flavors:

- ChipOS Codex
- ChipOS Claude

The user chooses one primary engine during install.

Preferred engine auth:

- existing account/subscription login

Fallback engine auth:

- API key

ChipOS remains the product identity. The owner sees one unified conversation, even if execution moves between:

- primary cloud engine
- local fallback

## Local Models

Two local models are part of the product, but they do not block first use.

They install later in the background after first login.

Roles:

- small local model: routing and prompt cleanup
- stronger local model: private fallback reasoning and local-only degraded operation

Local mode is automatic when the primary cloud engine is unavailable.
The owner must see that ChipOS is in degraded local mode.

The owner does not manually switch between cloud and local modes in v1.

## Chat and Channel Model

ChipOS opens directly into chat after login.

The first message is an onboarding/manual message that should:

- explain what ChipOS can do
- confirm current system status
- inspect the server safely
- suggest likely next actions

v1 starts with one default `General` channel.
The owner can create more channels later.

Rules:

- one active project root per channel
- one unified conversation history per channel
- channels are for conversation and work organization
- long-term intelligence comes from promoted memory, not raw transcript reuse

ChipOS may learn across channels, but only through promoted memory and playbooks, not by dumping all channel history into every task.

## Project Model

GitHub is optional and not part of install.

v1 project sources:

- existing files/projects already on the server
- later GitHub connection
- new empty project folder created by ChipOS

If no project is found:

- ChipOS should offer to create a new project folder
- initialize Git automatically

v1 project discovery should scan only safe directories first.

## Operating Rule

ChipOS must audit before it acts.

Default decision ladder:

1. use installed capability
2. install an official skill
3. install a custom skill with stricter approval
4. modify ChipOS itself

This is the core operating model for founder requests.

## Self-Modification Rule

ChipOS v1 is allowed to modify itself.

However:

- it must not change the live instance first
- every self-change must happen in a staging/shadow copy
- validation must run before live switch
- version history must be retained
- rollback targets must exist
- an emergency recovery page must exist if the main UI breaks

ChipOS may operate broadly on the server, but it must protect its own:

- recovery path
- rollback store
- control service

## Governance Defaults

Defaults:

- single owner only
- email + password login
- manual confirmation for code changes by default
- privileged server actions always require owner confirmation
- append-only audit logs
- audit logs are not deletable from the UI

Local learning:

- on by default
- can be reduced or disabled later

Mandatory operational state remains on even if optional learning is disabled.

## Global Learning Rule

Two independent defaults:

- receive global ChipOS improvements: on
- share company-derived abstracted learning: on, but user can toggle off

Global sharing must include only:

- abstracted patterns
- promoted playbooks
- telemetry

Global sharing must never include raw company prompts, raw code, or raw task content by default.

## Language Support

The installer asks only for the owner's preferred human language.

v1 supported human languages:

- English
- German
- Vietnamese

Human language is an owner/account property.
Project coding language is a project property and should be detected or resolved later.

## Explicitly Out of Scope For v1

- multi-user collaboration
- multi-server orchestration
- GitLab support
- offline installer mode
- broad generic business-assistant surfaces
- silent self-updates
- unrestricted deletion of audit history
