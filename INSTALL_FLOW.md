# ChipOS Install Flow

ChipOS deployment is designed to be visible, phased, and understandable to a founder.

The coding agent should not behave like a blind deployment tool. It should explain where it is, what it is doing, and what happens next.

Before Phase 1, the coding agent should clarify whether the user wants:

- the supported server deployment path
- a local preview path on this machine, or
- a managed setup / operator handoff path because the real server target is not ready yet

Only the server deployment path is officially supported for first-time non-technical install today.

If the user chose server deployment but the current machine is only a local laptop or desktop, the coding agent should stop and ask for the real server target instead of continuing on the wrong machine.

## Phase 1: Audit The Environment

The coding agent inspects the real server first.

This includes:

- operating system and version
- runtime and service assumptions
- memory and disk
- existing services and conflicts
- whether ChipOS is already partially installed

Nothing destructive should happen before this audit is complete.

## Phase 2: Prepare The Secure Foundation

The server is prepared so ChipOS can run safely and consistently.

This includes:

- runtime structure
- service foundation
- access boundaries
- the basic machine shape ChipOS needs before its protected base is installed

## Phase 3: Install The Protected Chip Base

This is the non-negotiable ChipOS foundation.

It is the layer that defines:

- security posture
- data treatment rules
- approvals and checks
- auditability
- memory continuity
- identity and context awareness
- the core operating behavior of Chip

This layer should be the same across all valid ChipOS installs.

## Phase 4: Publish And Verify Founder Access

Before deployment is called complete, the coding agent must verify:

- ChipOS service health
- runtime stability
- browser reachability
- founder preview route
- founder access readiness
- founder handoff readiness

The coding agent should not stop at a healthy service. It should bring the live Chip interface online, prepare founder entry, and verify that handoff is actually ready.

## Phase 5: Founder Claim And Company Expansion

After the protected base is live, the founder continues in the browser.

The expected handoff includes:

- a founder preview URL
- temporary founder access
- a clear next step for claim or first sign-in

This is where the company layer begins:

- workflows
- tools
- automations
- apps
- connectors
- company memory
- org-specific operating structure

The protected base comes first. The company layer comes after.

## Founder Experience Principle

The user should always know:

- what phase is active
- what just completed
- whether approval is required
- what happens next

ChipOS is not only being installed for the founder. The founder is also being guided through what is being installed and why.
