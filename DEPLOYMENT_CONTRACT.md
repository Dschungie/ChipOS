# ChipOS Deployment Contract

This document defines the official deployment contract for ChipOS.

ChipOS is deployed through a supported coding agent from the official open-source repository. Today, this contract defines the supported server-first deployment path. The coding agent must adapt to the real server, but it must stay inside the ChipOS deployment boundaries defined here.

This contract defines:

- what ChipOS deployment must achieve
- what must never be violated
- when human approval is required
- when deployment must stop
- what counts as successful completion

ChipOS deployment is not a blind script run. It is a governed, adaptive, approval-aware installation process.

## Current Support Truth

This contract currently governs:

- supported server deployment on a supported Ubuntu host

This contract does not currently define:

- a finished official first-time local install path for non-technical operators on a laptop or desktop

If a user asks for local install, the coding agent must say so clearly instead of pretending that the server contract already covers it.

## Core Deployment Principle

The coding agent must install the protected Chip base safely on the real server and verify that the founder can continue in the live Chip interface through the browser.

The coding agent must not invent a custom ChipOS architecture.

## Required End State

A successful ChipOS deployment must achieve all of the following:

1. The server has been audited and confirmed as a supported or intentionally approved environment.
2. The secure runtime foundation has been prepared.
3. The protected Chip base has been installed from the official repository.
4. The ChipOS service is healthy.
5. Browser access is reachable for the founder.
6. Founder preview and temporary founder access are ready.
7. The founder can proceed into claim and company expansion.
8. The deployment result has been reported clearly to the user.

If any of these are not true, deployment is not complete.

## Protected Chip Base

Every ChipOS deployment must install the same protected Chip base.

This protected base includes:

- security posture
- data treatment rules
- approval behavior
- audit behavior
- memory continuity behavior
- identity and context awareness
- behavioral constitution
- execution-policy boundaries

This layer defines what ChipOS is. It must not be casually replaced or reinterpreted during deployment.

## Company Layer

Company-specific expansion happens after the protected base is live.

This may include:

- workflows
- tools
- automations
- apps
- connectors
- memory extensions
- org-specific policy
- team operating structures

Company-layer choices must not be silently made during base deployment unless explicitly requested.

## Required Deployment Behavior

The coding agent must:

- inspect before changing
- adapt to the actual environment
- follow the official ChipOS phase flow
- ask before destructive changes
- verify each major milestone
- stop when safety or support boundaries are violated
- communicate clearly with the user during deployment

## Forbidden Deployment Behavior

The coding agent must not:

- invent unsupported installation paths
- silently overwrite live state
- delete data without approval
- skip environment checks
- skip verification
- claim completion without proof
- continue through unsupported conditions as if they were acceptable

## Human Approval Is Required For

The coding agent must ask before:

- overwriting an existing ChipOS install
- deleting or replacing existing data
- replacing live service or proxy configuration
- changing firewall or routing behavior
- exposing or replacing a founder preview route
- rotating or replacing secrets or credentials
- making destructive recovery decisions
- making company-specific decisions beyond protected base deployment

## Stop Conditions

The coding agent must stop and explain the reason if:

- the server is unsupported
- required access is missing
- deployment would require destructive changes without approval
- the install path has drifted outside the official contract
- health verification fails
- browser handoff cannot be established safely

## Phase Model

ChipOS deployment follows these five phases:

1. Audit the environment
2. Prepare the secure foundation
3. Install the protected Chip base
4. Publish and verify founder access
5. Founder claim and company expansion

The coding agent must report progress at phase boundaries.

## Verification Rule

No deployment may be called complete until verification has happened.

Verification must confirm:

- service health
- runtime stability
- browser reachability
- founder access readiness
- founder handoff readiness

## Final Handoff Rule

The coding agent must end with a clear founder handoff.

That handoff must include:

- what was installed
- what was verified
- what preview URL to open
- what temporary founder access was created
- what the founder does next
- what remains for ChipOS to complete inside the app

## Short Contract Summary

ChipOS deployment means:

- install the protected Chip base
- adapt safely to the real server
- ask before destructive changes
- verify health before success
- publish founder access
- hand the founder into the browser
