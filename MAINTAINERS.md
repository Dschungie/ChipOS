# ChipOS Maintainer Notes

This file is for maintainers, reviewers, and core contributors making changes that affect the protected base or the deployment model.

ChipOS can grow in many directions, but some layers must stay stable enough that the product promise remains true. This note is meant to keep that boundary explicit.

## What Must Stay Protected

The following are part of the protected Chip base or the governed deployment surface and should not drift casually:

- security posture
- data treatment rules
- approval behavior
- auditability
- memory continuity
- identity and context awareness
- behavioral constitution
- execution boundaries
- founder-visible deployment phases
- agent approval and verification rules
- founder handoff expectations

If a change affects one of these, it should be treated as a protected-base or deployment-contract change.

## Protected-Base Review Questions

Before merging a sensitive change, ask:

1. Does this change alter what ChipOS promises founders or operators?
2. Does this change alter what the coding agent is allowed or required to do?
3. Does this change reduce approval visibility, verification, or handoff clarity?
4. Does this change weaken memory continuity, auditability, or security posture?
5. Does this change belong in the protected base, or should it live in the company layer instead?

If the answer to any of these is yes, the change deserves explicit review and documentation updates.

## Docs That Must Stay Aligned

Protected-base or deployment changes usually require updates across more than one file.

Review these together:

- [README.md](./README.md)
- [INSTALL.md](./INSTALL.md)
- [AGENTS.md](./AGENTS.md)
- [DEPLOYMENT_CONTRACT.md](./DEPLOYMENT_CONTRACT.md)
- [DEPLOYMENT_CHANNELS.md](./DEPLOYMENT_CHANNELS.md)
- [INSTALL_FLOW.md](./INSTALL_FLOW.md)
- [SUPPORTED_ENVIRONMENTS.md](./SUPPORTED_ENVIRONMENTS.md)
- [PROMPTS/install.md](./PROMPTS/install.md)

If the code changes but these docs do not, the public ChipOS story will drift from the real system.

## Merge Guidance

Prefer extra caution when a PR changes:

- deploy/bootstrap behavior
- approval or refusal logic
- security or data-handling behavior
- health verification
- founder claim or handoff behavior
- the meaning of the protected Chip base
- release or deployment-source expectations

For these PRs:

- keep scope narrow where possible
- require clear change explanations
- ask whether the change belongs in the protected base
- update docs before merge
- make sure tests cover the new behavior when practical

## Deployment Trust Guidance

ChipOS is open source and AI-deployed, but that does not remove release discipline.

For meaningful deployments, prefer:

1. a tagged release
2. an explicitly reviewed commit
3. an approved internal branch or mirror in a controlled environment

Do not represent an unreviewed moving repository state as a production safety guarantee.

See [DEPLOYMENT_CHANNELS.md](./DEPLOYMENT_CHANNELS.md) for the public-facing version of this guidance.

See [docs/RELEASE_PROCESS.md](./docs/RELEASE_PROCESS.md) for the maintainer-side release checklist and release-note expectations.

## Maintainer Principle

ChipOS should feel adaptive and powerful without becoming opaque or reckless.

Maintain the line:

- adaptive to real environments
- clear about approvals
- strict about verification
- consistent about the protected Chip base
- honest about what is experimental and what is governed
