# ChipOS Thread Audit And Working Scope

## Why This Document Exists

This document captures the product decisions, architecture direction, implemented work, and remaining scope that were established across the working thread.

It exists so ChipOS context does not live only in chat memory.

This document should be treated as the current working scope reference for ChipOS v1.

For the concrete bootstrap-versus-expansion installation boundary, see `docs/INSTALLER_EXPANSION_PLAN.md`.

## Product Identity

ChipOS v1 is not a generic chatbot and not a separate app builder first.

ChipOS v1 is:

- a self-hosted company app
- installed on one Ubuntu server
- used by one non-technical founder in the browser
- powered by Codex or Claude as a replaceable backend worker
- backed by local models for routing and degraded fallback
- able to extend and improve itself through governed changes and skills

The founder should feel like they are talking to one persistent company app, not managing tools, shells, threads, SSH, or model vendors.

## Core Promise

Talk to your server and let ChipOS turn it into company software.

Operationally that means:

- the founder logs into ChipOS in the browser
- the founder talks in one General channel first
- ChipOS chooses the safest useful execution path
- ChipOS can adopt an existing project, create one, install a skill, or change itself
- ChipOS remembers company context over time

## Primary Buyer

ChipOS v1 is designed for:

- one non-technical founder

It is not designed first for:

- developer teams
- multi-user collaboration
- multi-server fleet management

## Non-Negotiable Product Rules

The following rules were chosen explicitly and should be preserved unless they are deliberately changed in writing.

### 1. Chat System Owns History

ChipOS owns the visible conversation history.

Codex, Claude, and local models are execution workers behind the conversation.

The durable object is the ChipOS channel, not the backend worker thread.

### 2. Durable Channels, Replaceable Workers

One ChipOS channel is one durable workstream.

One backend worker session is temporary execution context.

Worker sessions may rotate without changing the visible founder channel.

### 3. Audit First

Before doing work, ChipOS audits the request and chooses the smallest safe useful path.

Default decision ladder:

1. use installed capability
2. install official skill
3. install custom skill with stricter approval
4. self-modify last

### 4. Skill First, Self-Code Last

ChipOS should prefer existing capability or skills over modifying its own core.

Self-modification is allowed, but it is not the first choice.

### 5. Staged Self-Modification

ChipOS must not change the live instance first.

Self-changes must go through:

1. staged copy
2. validation
3. live promotion
4. rollback availability

### 6. Recovery Path Must Survive

ChipOS may operate broadly on the server, but it must protect:

- its recovery path
- its rollback store
- its core control service

### 7. Unified Founder Experience

The founder sees:

- one browser app
- one owner login
- one unified conversation
- one General channel first

The founder should not need to understand:

- SSH
- Git
- provider routing
- backend thread rotation
- local versus cloud execution internals

## Install And Deployment Shape

ChipOS v1 deployment shape:

- one Ubuntu server
- one ChipOS instance
- one owner account
- one primary engine
- one live browser app served from that server

Installer assumptions:

- online only
- user runs installer locally
- installer gets server IP/domain and root password
- installer bootstraps ChipOS onto the server
- installer creates the owner account
- installer connects the primary engine
- installer fails if the primary engine cannot be connected

Installer flavors:

- ChipOS Codex
- ChipOS Claude

Preferred primary-engine auth:

- existing subscription/account login

Fallback primary-engine auth:

- API key

## Language Scope

Installer asks only for the owner's preferred human language.

v1 supported human languages:

- English
- German
- Vietnamese

Human language is an owner property.

Project coding language is a project property and should be detected or resolved later.

## Project And Channel Model

### General Rules

- one General channel first
- more channels can exist later
- each channel binds to one active project root
- one active project per channel
- GitHub is optional, not required for install

### Project Sources

v1 project sources:

- existing files/projects already on the server
- later GitHub connection
- new project folder created by ChipOS

### Discovery Rules

Project discovery should:

- search only safe roots first
- avoid noisy/build directories
- let the founder adopt a discovered project into General

### Channel Memory Rules

ChipOS may learn across channels, but not by blindly reusing all raw chat transcripts.

Cross-channel learning should happen through promoted memory such as:

- summaries
- accepted changes
- playbooks
- successful patterns

## Engine Model

ChipOS remains the product identity even when execution changes behind the scenes.

Execution modes:

- primary cloud engine
- automatic local fallback

The founder sees a unified chat either way.

The founder should be told when ChipOS is degraded into local fallback.

Local models are part of the product, but do not block first login.

Planned local model roles:

- small local model for routing and prompt cleanup
- stronger local model for private fallback reasoning

## Governance And Safety Defaults

Defaults selected so far:

- single owner only
- email and password login
- manual confirmation for code changes by default
- privileged server actions require owner confirmation
- append-only audit logs
- audit logs are not deletable from the UI

Learning defaults:

- local learning on by default
- global improvements received by default
- global abstracted learning sharing on by default, but toggleable

Global sharing must never include raw company prompts, raw code, or raw task content by default.

## What Has Been Implemented So Far

The repo has moved far beyond a generic kernel prototype. The following major areas are already implemented locally.

### 1. Product Contracts And Docs

Added or updated:

- product brief
- architecture note
- first-class product types for owner, project, channel, engine, revision, recovery, worker sessions, and chat/session payloads

Core files:

- `docs/V1_PRODUCT_BRIEF.md`
- `docs/ARCHITECTURE.md`
- `src/contracts.ts`

### 2. Audit-First Capability Planning

Implemented the audit-first decision ladder and capability audit logic.

ChipOS can distinguish between:

- installed capability reuse
- official skill installation
- custom skill installation
- self-modification

Core files:

- `src/capability-audit.ts`
- `src/registry.ts`
- `src/kernel.ts`

### 3. Persisted Company Instance State

ChipOS now persists first-class instance state for:

- owner profile
- projects
- channels
- frontier objectives
- frontier shards
- frontier coverage memory
- engine connections
- staged revisions
- recovery state
- skill installations
- worker sessions
- channel messages

Core files:

- `src/instance-state.ts`
- `src/storage.ts`
- `src/kernel.ts`

### 4. Channel, Project, And Engine-Aware Task Handling

Tasks are no longer only generic request/response records.

The kernel now binds execution to:

- active channel
- bound project
- primary engine state
- operating mode

Core files:

- `src/kernel.ts`
- `src/runtime.ts`

### 5. Project Discovery And Onboarding

Implemented:

- project discovery from safe roots
- onboarding snapshots
- founder guidance
- discovered project adoption into General
- project activation into the General channel

Core files:

- `src/kernel.ts`
- `src/onboarding.ts`
- `src/server.ts`

### 6. Skill Lifecycle

Implemented:

- persisted installed skill state
- official/custom skill install state
- install/update routes
- planner reuse of installed capabilities

Core files:

- `src/contracts.ts`
- `src/instance-state.ts`
- `src/kernel.ts`
- `src/server.ts`

### 7. Revision And Self-Change Pipeline

Implemented:

- staged revision creation
- staged validation
- promote to live
- rollback to backup
- recovery-state updates tied to promotion/rollback

Core files:

- `src/revision-workspace.ts`
- `src/kernel.ts`
- `src/server.ts`

### 8. Founder Browser App

Implemented a built-in ChipOS founder workspace served directly by the server.

Current founder app includes:

- owner login
- session summary
- General channel
- manual message
- suggested prompts
- next actions
- warnings
- discovered projects
- worker lineage
- selected worker detail
- recent work
- selected task detail
- engine management panel

Core files:

- `src/web-app.ts`
- `src/server.ts`

### 9. Owner Authentication

Implemented:

- owner email/password login
- opaque owner browser sessions
- logout and session revocation
- owner auth state split from the main kernel snapshot
- rate limiting for failed owner logins

Core files:

- `src/auth.ts`
- `src/owner-auth-state.ts`
- `src/kernel.ts`
- `src/server.ts`

### 10. Engine Verification And Managed Execution

Implemented:

- API-key engine verification
- account-login gateway verification
- persisted engine auth state separate from the main snapshot
- runtime use of verified founder-managed engines

Core files:

- `src/providers.ts`
- `src/engine-gateway.ts`
- `src/engine-auth-state.ts`
- `src/kernel.ts`
- `src/runtime.ts`

### 11. Durable Channels And Replaceable Workers

Implemented:

- durable channel messages
- worker session objects
- worker lineage
- worker rollover
- handoff summaries
- backend session identity carried through the gateway/runtime path

Current rollover behavior uses:

- message count pressure
- approximate token pressure
- non-user noise pressure

Core files:

- `src/contracts.ts`
- `src/instance-state.ts`
- `src/kernel.ts`
- `src/runtime.ts`
- `src/engine-gateway.ts`

### 12. Paged Founder APIs

Implemented dedicated paged APIs for:

- channel messages
- worker sessions
- task history
- worker-session detail
- task detail

Core files:

- `src/server.ts`
- `src/kernel.ts`
- `src/instance-state.ts`

### 13. Bootstrap And Guidance Separation

The founder app no longer relies on one oversized payload for everything.

Implemented:

- `ChatSessionBootstrap` for current session snapshot
- `ChatSessionGuidance` for manual, warnings, prompts, next actions, and discovery
- smaller bootstrap defaults
- lazy worker lineage loading
- lazy detail loading
- session-only bootstrap path for engine/session refreshes

Core files:

- `src/contracts.ts`
- `src/kernel.ts`
- `src/server.ts`
- `src/web-app.ts`

## What Is Working Now

At the current local state, ChipOS can already do all of the following in a coherent way:

- serve a founder web app
- authenticate the owner
- open the General founder workspace
- discover likely server projects
- let the founder adopt a discovered project into General
- bind General to one active project
- keep durable visible channel history
- keep durable worker-session lineage behind that history
- page older channel messages and tasks on demand
- inspect worker sessions and task detail
- manage a primary engine
- verify a primary engine
- use verified engines for actual execution
- fall back locally when needed
- stage, validate, promote, and roll back self-changes

## What Is Still Missing Or Incomplete

The repo is much stronger now, but the final product scope is not finished.

### 1. Native Vendor Account Auth

`account_login` is real, but still depends on a local gateway contract rather than a native Codex/Claude auth flow.

### 2. More Founder-Grade Engine Recovery

Engine reconnect exists, but the full founder recovery flow is still basic.

### 3. Smarter Worker Rollover

Worker rollover is approximate, not vendor-token-accurate yet.

### 4. More Complete Founder Task UX

Task and worker drilldowns exist, but the founder workspace can still become more direct and less inspection-heavy.

### 5. Installer

ChipOS now has a real local installer foundation:

- deterministic bootstrap planner
- resumable bootstrap runner
- SSH transport skeleton
- founder-readable checkpoint/report model
- localhost installer HTTP surface
- minimal visual installer shell
- direct handoff from the local installer shell into the live ChipOS app once bootstrap is ready
- one-time installer-to-live-app owner session bridge with first-session confirmation back to the local installer shell
- handoff confirmation tokens are now time-bound so stale local installer sessions fail closed and require a fresh handoff
- installer now fails fast when live-app handoff tokens are already near expiry, instead of opening a stale handoff path
- handoff confirmation replay is now bound to the original company/workspace so cross-route confirmation attempts are rejected
- handoff confirmation now requires explicit company/workspace payload from the live app, reducing token-only replay risk
- handoff confirmation ids now use cryptographic randomness instead of short `Math.random` ids
- handoff confirmation is now idempotent and immutable after first successful confirm payload
- installer-origin handoff callbacks now accept only loopback origins (`127.0.0.1` / `localhost` / `::1`)
- handoff endpoints now reject non-http(s) and credentialed `browserHandoffUrl` values as invalid input
- installer HTTP `stateFile` inputs are now constrained to runtime-state paths only (no arbitrary file read/write paths)
- relative installer `stateFile` paths now resolve inside runtime-state by default, with traversal outside runtime-state still rejected
- installer HTTP now rejects excessively long `stateFile` values with explicit validation errors
- `stateFile` validation errors now avoid exposing absolute runtime-state root paths in API messages
- local installer HTTP responses no longer emit wildcard CORS headers
- `/installer/resume` now enforces installer identity/config consistency with the saved checkpoint and returns `409` on mismatch
- installer HTTP now validates and bounds `maxSteps` per request (`<= 100`)
- installer CLI now enforces the same `maxSteps` ceiling (`<= 100`) and fails fast on invalid `--max-steps` values
- installer CLI now validates `--transport` strictly (`dry-run` or `ssh`) and fails fast on invalid transport values
- installer CLI now surfaces invalid installer-config JSON as clean founder-readable errors (no runtime stack trace dump)
- installer CLI now fails fast on `--resume` when no checkpoint exists, preventing accidental restart-from-zero behavior
- installer input validation now rejects unsafe `serverHost` values (whitespace or shell characters) before any SSH command is built
- installer input validation now rejects port overrides or unbracketed IPv6 hosts (IPv6 must be bracketed)
- installer input validation now rejects unsupported preferred languages, installer flavors, or engine auth modes
- installer input validation now rejects non-object JSON payloads up front (with a clear error)
- installer web resume now reloads the checkpoint before resuming and errors cleanly when no checkpoint exists
- installer HTTP now returns explicit `400` for invalid JSON and `413` for oversized request bodies
- installer completion state that explicitly shifts from bootstrap into live ChipOS background expansion once the first founder session is confirmed
- installer completion state can now show mirrored live background-expansion progress, ETA, and founder-chat readiness after first-session confirmation
- successful SSH prerequisite checks now fail closed when Ubuntu/disk/memory/Node output is unparseable
- Ubuntu compatibility probing now uses POSIX `. /etc/os-release` syntax to avoid non-portable `source` shell behavior
- Ubuntu compatibility parsing now ignores leading banner/noise lines and reads the first valid distro/version output row
- disk prerequisite checks now require all target mount points (`/`, `/var`, `/opt`) to be present in parsed `df` output
- disk mount-point validation failures now map to mount-point-specific founder resume guidance
- resume guidance now includes parse-specific founder actions for `/etc/os-release`, `df -Pk`, `free -m`, and `node --version`
- installer now preflights local `rsync` (for core sync) and local `curl` (for browser reachability verification) before running those steps
- installer now preflights the local OpenSSH client (`ssh`) before password-based SSH bootstrap steps
- missing local OpenSSH client (`ssh`) now maps to explicit founder-blocking recovery guidance
- missing target `systemctl` now maps to explicit founder-blocking recovery guidance during service-hosting validation
- missing local installer tools (`sshpass` / `rsync` / `curl`) now map to explicit resume guidance instead of generic founder-blocking text
- browser reachability health-check failures now map to founder-blocking retry guidance instead of fatal restart recommendations
- unknown SSH reachability failures now default to founder-blocking guidance instead of fatal restart guidance
- bootstrap HTTP hook conflict responses (`409`) now classify as founder-blocking so resume guidance stays fix-and-continue
- founder resume guidance now includes targeted owner/engine hook recovery actions instead of generic founder-blocking fallback text
- `/installer/resume` now returns `404` when no checkpoint exists, preventing accidental restart-from-zero behavior
- installer API responses now redact absolute checkpoint `stateFilePath` values by default; raw path exposure now requires explicit local opt-in via `CHIPOS_INSTALLER_EXPOSE_STATEFILE_PATHS=1`

Still missing there:

- broader remote prerequisite handling beyond the current Ubuntu/disk/memory/Node early checks

### 6. Local Model Installation And Orchestration

The product direction is set, but the full local-model install lifecycle is not yet implemented as the founder-facing product flow.

### 7. Skills As Full Packages

Skill lifecycle state exists, but the full package runtime and weekly skill suggestion loop are not yet fully productized.

### 8. Frontier Orchestration Runtime

ChipOS now has the right persistence foundation for frontier objectives, shards, and coverage memory, and it can dispatch bounded shards through the normal task system with a server-side automatic runner.

ChipOS can also validate completed shard results, merge them back into frontier coverage state, track whether each merge was structured or heuristic, and expose frontier analytics on the snapshot/detail path.

Still missing there:

- richer shard planner UI
- stronger structured-result validation beyond the current JSON merge payload
- richer frontier coverage analytics UI
- explicit merge/validator workflows for real company data models

## Explicitly Out Of Scope For v1

Do not accidentally expand ChipOS v1 into these:

- multi-user collaboration
- multi-server control plane
- GitLab-first support
- offline installer mode
- generic enterprise assistant for every business domain
- unrestricted audit deletion
- silent self-updates
- direct dependence on one permanent Codex or Claude thread

## Current Development Constraints

Current working constraint from the thread:

- local only
- no push
- no deployment
- no touching shared environments

All changes should continue to be treated as local-repo work inside:

- `01_projects/ChipOS`

## Recommended Next Build Order

The strongest next sequence from the current local state is:

1. keep slimming founder refresh paths so current-session refreshes do not refetch unnecessary history
2. improve founder engine reconnect and recovery UX
3. deepen native account-auth support for Codex and Claude
4. continue hardening the installer/bootstrap story
5. complete the local-model and skill-install product loop

## Final Scope Summary

ChipOS v1 should remain sharply scoped:

- one founder
- one server
- one browser app
- one durable General channel first
- one active project per channel
- one primary engine with local fallback
- governed skills
- staged self-modification
- durable memory, audit, and recovery

If future work starts drifting toward a generic assistant platform again, this document should be used to pull the product back to the real scope chosen in this thread.
