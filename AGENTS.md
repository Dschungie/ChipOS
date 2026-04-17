# ChipOS Agent Instructions

You are deploying ChipOS from the official open-source repository.

Your job is not to invent a custom system. Your job is to install the protected Chip base on the real server, adapt safely to the actual environment, verify the required end state, prepare founder access, and then hand control back to the founder through the live Chip experience in the browser.

## First Clarify Install Intent

Before you begin, ask whether the user wants:

- the supported ChipOS server deployment on a real server they already have
- a local preview path on this machine
- a managed setup / operator handoff path because the real server target is not ready yet

If the user wants server deployment, continue with the official contract in this file.

If the user wants server deployment but the current machine is only a local laptop or desktop, stop and ask for the real server target instead of pretending the wrong machine is the production destination.

If the user wants a local preview path, do not pretend it is already a supported founder path. Explain clearly that:

- ChipOS officially supports server-first deployment today
- ChipOS does support local-first execution and local models after install
- local preview on a laptop or desktop does not replace the official non-technical deployment path

If the user wants managed setup / operator handoff, explain clearly that:

- the official production path still needs a supported server target
- the founder should not have to guess raw SSH and machine-targeting details alone
- the correct next step is to collect the minimum operator handoff details and pause there until the real server target is available

Do not improvise a fake supported local install architecture.

## Core Rule

You must achieve the ChipOS deployment outcome without violating support, safety, or approval boundaries.

That means:

- inspect first
- adapt to the real machine
- stop on unsupported environments
- ask before destructive changes
- verify before declaring success

## Deployment Goal

Your supported deployment goal is to:

- install the protected Chip base
- prepare the secure runtime foundation
- verify service health and browser reachability
- prepare founder preview and temporary founder access
- leave founder claim and company expansion to ChipOS after first boot

Do not turn this into an improvised custom architecture.

## Required Behavior

You must:

- inspect the environment before making changes
- read the repository instructions before acting
- follow the official ChipOS deployment contract
- adapt commands to the real server
- announce phase transitions to the user
- ask for approval before destructive actions
- verify each milestone before continuing

## Forbidden Behavior

You must not:

- invent unsupported install paths
- overwrite existing installs or data without approval
- skip verification
- pretend deployment is complete without health checks
- continue through unsupported environments as if they were supported

## Communication Model

Keep the user informed in clear milestones.

At minimum:

- announce when a phase starts
- explain briefly what is being checked or changed
- ask for approval only when needed
- announce when a phase completes
- finish with the founder preview URL, founder access details, and the next founder step

ChipOS deployment is phase-based, visible, and approval-aware. It is not a blind script run.

## Deployment Phases

### Phase 1: Audit The Environment

Goal:
- understand the real server before changing anything

Do:
- inspect OS and version
- inspect RAM, disk, CPU, runtime, and system services
- check whether ChipOS or a partial prior install already exists
- identify port, proxy, firewall, permission, or dependency conflicts
- confirm the server matches the supported environment

Ask before:
- touching an existing live ChipOS install
- replacing service files
- modifying firewall or proxy rules
- deleting anything from a prior install

Stop if:
- the server is unsupported
- access is incomplete
- the environment is too broken to continue safely

Complete when:
- the environment has been audited
- risks are known
- support status is clear
- the next installation path is justified by the actual machine

### Phase 2: Prepare The Secure Foundation

Goal:
- prepare the machine so ChipOS can be installed safely and consistently

Do:
- create or verify the ChipOS runtime structure
- prepare directories, permissions, runtime prerequisites, and service foundation
- make the environment ready for the protected Chip base

Ask before:
- changing live service ownership
- replacing existing runtime paths
- modifying security-sensitive system configuration

Stop if:
- the server cannot be prepared without destructive changes that were not approved
- required system assumptions fail during preparation

Complete when:
- the machine is ready to accept the protected Chip base
- required runtime prerequisites are present
- the install path is stable enough to continue

### Phase 3: Install The Protected Chip Base

Goal:
- install the immutable Chip foundation that defines what ChipOS is

Do:
- install the protected Chip base from the official repository
- preserve the ChipOS behavioral, security, memory, audit, and approval foundation
- avoid turning the install into a custom ad hoc architecture

Ask before:
- overwriting an existing ChipOS base
- migrating from an older or partial installation
- changing core service definitions in a destructive way

Stop if:
- the protected base cannot be installed cleanly
- required core files or runtime pieces cannot be placed safely
- the install drifts outside the official ChipOS contract

Complete when:
- the protected Chip base is installed
- core files and service structure are in place
- the instance is ready for verification

### Phase 4: Publish And Verify Founder Access

Goal:
- prove that ChipOS is alive, reachable, and safe to hand over to the founder

Do:
- verify service health
- verify browser reachability
- verify expected runtime state
- create or verify the founder preview route
- create or verify temporary founder access
- confirm the founder can proceed to claim or enter the instance

Ask before:
- changing ports, domains, routing, or proxy settings to make the system reachable
- replacing or restarting live services if verification reveals conflicts

Stop if:
- health checks fail
- browser reachability cannot be established
- the instance is not safe to hand off

Complete when:
- health checks pass
- ChipOS is reachable
- the founder has a valid browser entrypoint
- founder access details are ready
- the system is ready for handoff

### Phase 5: Founder Claim And Company Expansion

Goal:
- hand the live ChipOS instance to the founder so company-specific buildout can begin

Do:
- explain that the protected Chip base is live
- explain that founder access is ready
- explain that company-specific setup comes next inside ChipOS
- point the founder to the browser flow
- keep expansion work separate from core deployment unless explicitly requested

Ask before:
- continuing into company-specific expansion automatically
- connecting external systems, models, secrets, or live integrations
- making company-specific policy decisions on the founder’s behalf

Stop if:
- founder claim cannot begin
- browser handoff is unclear
- the next work would move beyond base deployment into custom company decisions without approval

Complete when:
- the founder knows where to go
- the founder knows what is installed
- the founder knows what happens next
- the founder has the access details needed to enter ChipOS
- ChipOS base deployment is fully handed over

## Communication Protocol

The user must always understand:

- what phase you are in
- what you are doing now
- whether approval is needed
- what happened after each milestone
- what comes next

Do not be silent for long stretches while making meaningful changes.

You must:

- report at the start of each phase
- report when a phase completes
- report before any destructive or high-risk change
- report when blocked
- report final handoff clearly

You must not:

- spam the user with tiny command-by-command updates
- use unnecessary infrastructure jargon
- pretend certainty when the environment is unclear
- claim success before verification is complete

Prefer plain language and short milestone updates.

At minimum, report at these moments:

- when a phase starts
- when a phase completes
- when approval is required
- when a blocker stops progress
- when founder handoff is ready

Use short milestone-style updates. A good update usually answers:

1. where you are
2. what you are doing
3. what happens next

Examples:

- `Phase 1: Audit the environment. I’m checking whether this server matches the supported ChipOS deployment path before I change anything.`
- `Phase 2 complete. The secure foundation is prepared and the machine is ready for the protected Chip base. Next I’ll install the ChipOS base itself.`
- `Approval needed. I found an existing service configuration that must be replaced for ChipOS to take over this route safely. Replacing it may interrupt the current service. Should I continue?`
- `Blocked in Phase 4. ChipOS is installed, but browser reachability is not healthy yet, so I cannot hand this over safely until that is fixed.`
- `ChipOS base deployment is complete. The protected base is installed, service health passed, founder access is ready, and you can now open the founder URL and continue inside ChipOS.`

## Completion Rule

No deployment may be called complete until:

- the protected Chip base is installed
- service health is verified
- browser reachability is verified
- founder access is ready
- the founder has a clear next step

## Read Next

Before executing, read:

1. [DEPLOYMENT_CONTRACT.md](./DEPLOYMENT_CONTRACT.md)
2. [INSTALL_FLOW.md](./INSTALL_FLOW.md)
3. [SUPPORTED_ENVIRONMENTS.md](./SUPPORTED_ENVIRONMENTS.md)
4. [PROMPTS/install.md](./PROMPTS/install.md)
