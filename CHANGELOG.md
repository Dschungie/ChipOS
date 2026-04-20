# Changelog

All meaningful ChipOS changes should be recorded here in a way that helps founders, operators, and maintainers understand what changed, what was verified, and what deployment guidance shifted.

ChipOS is an AI-deployed system with a protected Chip base. Release notes should not hide deployment-contract, approval, verification, or founder-handoff changes behind vague summaries.

## Release Note Format

For each meaningful release or reviewed deployment milestone, capture:

- what changed
- why it matters
- whether deployment behavior changed
- whether protected-base behavior changed
- whether founder or coding-agent instructions changed
- what operators should watch during rollout

## Unreleased

## v0.1.1 - 2026-04-20

### Release Alignment

- Added the missing `npm run doctor` script so the documented command surface now matches the actual public CLI.
- Aligned the package and README description with the public ChipOS positioning as a self-hosted AI workspace.

### Notes

- Corrective patch release after the first public `v0.1.0` tag.
- Verified before release with:
  - `npm run check`
  - `npm run doctor -- --help`
  - `npm test`

## v0.1.0 - 2026-04-20

### Repository And Deployment Model

- Reframed ChipOS around an AI-first deployment model instead of an installer-first story.
- Added root deployment docs for the human install flow, coding-agent instructions, deployment contract, supported environments, and deployment channels.
- Added the canonical one-prompt install entry in [PROMPTS/install.md](./PROMPTS/install.md).
- Added the stable-reference deployment prompt in [PROMPTS/install-from-reference.md](./PROMPTS/install-from-reference.md).

### Trust And Governance

- Added maintainer guidance for protected-base and deployment-contract changes in [MAINTAINERS.md](./MAINTAINERS.md).
- Reworked [CONTRIBUTING.md](./CONTRIBUTING.md) around the protected Chip base, company layer, and approval-aware deployment model.
- Added [docs/RELEASE_PROCESS.md](./docs/RELEASE_PROCESS.md) to make release discipline explicit.
- Updated GitHub PR and issue templates to ask about protected-base, deployment-model, and founder/operator impact.

### Product And Runtime Surface

- Documented the protected Chip base versus company layer distinction directly in the repo entry docs.
- Kept transitional bootstrap and repair command language explicit while positioning installer-era commands as legacy or fallback tooling.

### Notes

- Initial public ChipOS release.
- Verified before release with:
  - `npm run check`
  - `npm test` (`346/346` passing)
- This release establishes the current public deployment model, governance baseline, and integrated runtime/workspace surface as the first tagged reference.
