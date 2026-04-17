# Contributing to ChipOS

Thanks for helping build ChipOS.

ChipOS is not just another app repository. It is an AI-deployed, approval-aware company operating system with a protected Chip base and a company layer that grows on top of it. Contributions should keep that model clear, governed, and inspectable.

## Before You Contribute

Read these files first:

1. [README.md](./README.md)
2. [INSTALL.md](./INSTALL.md)
3. [AGENTS.md](./AGENTS.md)
4. [DEPLOYMENT_CONTRACT.md](./DEPLOYMENT_CONTRACT.md)
5. [DEPLOYMENT_CHANNELS.md](./DEPLOYMENT_CHANNELS.md)
6. [SUPPORTED_ENVIRONMENTS.md](./SUPPORTED_ENVIRONMENTS.md)
7. [MAINTAINERS.md](./MAINTAINERS.md)
8. [docs/RELEASE_PROCESS.md](./docs/RELEASE_PROCESS.md)

These files define how ChipOS is introduced, what the coding agent is allowed to do, what the founder sees, and what parts of the system must stay protected.

## Contribution Principles

Contributions should preserve these core ideas:

- one-prompt entry through a supported coding agent
- repository-as-truth deployment model
- protected Chip base before company-specific expansion
- approval-aware and visible deployment
- health verification before handoff
- founder-readable language instead of internal-only infrastructure language

If a change weakens those principles, it should be treated as a design-level change, not a routine patch.

## Where Contributions Are Most Useful

- founder-facing product clarity
- deployment documentation and explainability
- approval, governance, and safety boundaries
- runtime stability and verification
- memory, retrieval, and execution consistency
- company-layer workflows, tools, and expansion systems
- tests that keep the protected base and deployment behavior trustworthy

## Protected Base Versus Company Layer

Contributors should understand the difference:

### Protected Chip base

This is the non-negotiable layer that defines what ChipOS is and how Chip behaves.

It includes:

- security posture
- data treatment rules
- approval behavior
- auditability
- memory continuity
- identity and context awareness
- behavioral constitution
- execution boundaries

### Company layer

This is the layer that grows after the protected base is live.

It can include:

- workflows
- internal tools
- automations
- apps
- connectors
- company memory extensions
- org-specific policies
- team operating structure

If your change affects the protected Chip base, read [MAINTAINERS.md](./MAINTAINERS.md) before opening or merging work.

## Getting Started

1. Use Node.js 22 or newer.
2. Install dependencies:
   - `npm install`
3. Helpful scripts:
   - `npm run check`
   - `npm run build`
   - `npm run bootstrap -- --help`
   - `npm run doctor -- --help`
   - `npm run repair -- --help`

Legacy installer scripts still exist as transitional tooling, but they are not the founder-facing product story.

## Pull Request Expectations

- Keep PRs focused and explain intent clearly.
- Update docs when behavior, deployment flow, or governance changes.
- Add or adjust tests when logic changes.
- Keep founder-facing and agent-facing language aligned.
- Preserve approval boundaries and verification behavior.
- Avoid introducing “AI magic” copy that hides risk or removes human visibility.

## When A Change Needs Extra Care

Treat a change as high-sensitivity if it affects any of these:

- deployment contract
- agent instructions
- approval boundaries
- health verification
- protected Chip base behavior
- founder handoff
- deployment source / release trust assumptions

For those changes:

- explain the risk clearly in the PR
- call out what founder or agent behavior changes
- update the relevant root docs
- add or update tests where possible

## Architecture And Product References

Current repo-level references:

- [README.md](./README.md)
- [INSTALL.md](./INSTALL.md)
- [AGENTS.md](./AGENTS.md)
- [DEPLOYMENT_CONTRACT.md](./DEPLOYMENT_CONTRACT.md)
- [DEPLOYMENT_CHANNELS.md](./DEPLOYMENT_CHANNELS.md)
- [INSTALL_FLOW.md](./INSTALL_FLOW.md)
- [SUPPORTED_ENVIRONMENTS.md](./SUPPORTED_ENVIRONMENTS.md)
- [docs/RELEASE_PROCESS.md](./docs/RELEASE_PROCESS.md)
- [docs/AI_FIRST_DEPLOYMENT_MODEL.md](./docs/AI_FIRST_DEPLOYMENT_MODEL.md)
- [docs/CHIP_BASE_AND_EXECUTION_MODEL.md](./docs/CHIP_BASE_AND_EXECUTION_MODEL.md)

Historical planning references may still exist in `docs/`, but the root deployment docs are the current source of truth.

## Security

Please report vulnerabilities privately as described in [SECURITY.md](./SECURITY.md). Do not open public issues for security-sensitive reports.

## License

By contributing, you agree that your contributions will be licensed under the Apache 2.0 License. See [LICENSE](./LICENSE).
