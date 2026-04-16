# ChipOS Command Surface Proposal

## Purpose

This document proposes how ChipOS should rename and reframe its current installer-oriented command surface.

The goal is to make the product read as:

- AI-first deployment
- deterministic bootstrap
- explicit doctor and repair flows
- in-app expansion after first boot

## Current Command Surface

The current repo exposes:

- `npm run installer:plan`
- `npm run installer:serve`
- `npm run installer:auto`

These commands still work, but they frame ChipOS as an installer-led product.

## Proposed Public Command Surface

### Bootstrap

Use for deterministic foundation bring-up on a supported server.

Proposed command:

- `chipos bootstrap`

Intended responsibilities:

- validate support matrix
- produce the foundation bootstrap plan
- run the foundation bootstrap plan
- checkpoint and resume if needed

Current backing implementation:

- `npm run installer:plan`

### Doctor

Use for environment validation, diagnostics, and preflight checks.

Proposed command:

- `chipos doctor`

Intended responsibilities:

- check OS support
- check Node.js and npm
- check systemd
- check RAM and disk
- check service status
- check `/health`
- check local runtime and local model readiness
- check setup status

Current backing implementation:

- bootstrap prerequisite checks
- setup environment health checks
- installer reporting logic

### Repair

Use for safe recovery when a ChipOS install or runtime path is unhealthy.

Proposed command:

- `chipos repair`

Intended responsibilities:

- resume failed bootstrap
- repair service/config/state issues
- re-run health verification
- surface exact next safe recovery step

Current backing implementation:

- bootstrap checkpoint and resume logic
- founder-blocking guidance
- setup resume flows

### Upgrade

Use for governed update and migration flows.

Proposed command:

- `chipos upgrade`

Intended responsibilities:

- update the ChipOS core
- preserve and validate encrypted state
- restart and verify service health
- confirm browser and app continuity

Current backing implementation:

- not yet first-class
- should be built on the same deterministic execution and reporting patterns as bootstrap

## Transitional Mapping

| Current command | Future public meaning |
| --- | --- |
| `npm run installer:plan` | `chipos bootstrap` |
| `npm run installer:auto` | local bootstrap shell only, not primary product |
| `npm run installer:serve` | local bootstrap HTTP shell only, not primary product |

## Product Guidance

### What should be public

- `chipos bootstrap`
- `chipos doctor`
- `chipos repair`
- `chipos upgrade`

### What should remain internal or transitional

- local installer shell
- local installer HTTP surface
- browser installer UI
- auto-open installer flow

## Rollout Recommendation

### Phase 1

- keep current commands working
- document bootstrap as the public meaning of `installer:plan`
- document `installer:auto` and `installer:serve` as fallback/internal tooling

### Phase 2

- add explicit public aliases for bootstrap and doctor
- move repair semantics into a dedicated command

### Phase 3

- de-emphasize installer naming in docs and website
- keep installer naming only as compatibility surface if still needed

## Success Condition

ChipOS should read as:

- deployed through supported coding agents
- diagnosed through doctor
- recovered through repair
- expanded from inside the product

It should not read as:

- a wizard-led installer product
