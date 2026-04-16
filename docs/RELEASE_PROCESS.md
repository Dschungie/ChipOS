# ChipOS Release Process

This document describes the maintainer-side release discipline behind the public ChipOS deployment story.

ChipOS is open source and AI-deployed, but that does not mean every repository state should be treated as production-ready. Releases should preserve the protected Chip base, the governed deployment contract, and the founder handoff model.

## Release Principle

Ship with the same honesty that ChipOS expects from a coding agent:

- clear about what changed
- clear about what was verified
- clear about what is still experimental
- clear about what founders and operators should trust

## Deployment Channels

ChipOS currently recognizes three deployment trust levels:

1. evaluation or exploration
2. operator-reviewed deployment
3. release deployment

See [../DEPLOYMENT_CHANNELS.md](../DEPLOYMENT_CHANNELS.md) for the public-facing explanation.

## Before You Cut A Release

Review whether the proposed release changes any of these protected areas:

- protected Chip base behavior
- deployment contract
- coding-agent instructions
- founder-visible install phases
- approval or refusal behavior
- health verification
- founder handoff
- deployment-source or trust assumptions

If yes, the release should include explicit documentation review, not just code review.

## Pre-Release Checklist

Before a release tag is created:

1. Confirm scope
   - what changed
   - why it changed
   - whether it affects protected-base or deployment-contract behavior

2. Review aligned docs
   - [../README.md](../README.md)
   - [../INSTALL.md](../INSTALL.md)
   - [../AGENTS.md](../AGENTS.md)
   - [../DEPLOYMENT_CONTRACT.md](../DEPLOYMENT_CONTRACT.md)
   - [../DEPLOYMENT_CHANNELS.md](../DEPLOYMENT_CHANNELS.md)
   - [../INSTALL_FLOW.md](../INSTALL_FLOW.md)
   - [../CHANGELOG.md](../CHANGELOG.md)
   - [../SUPPORTED_ENVIRONMENTS.md](../SUPPORTED_ENVIRONMENTS.md)
   - [../PROMPTS/install.md](../PROMPTS/install.md)
   - [../PROMPTS/install-from-reference.md](../PROMPTS/install-from-reference.md)
   - [../MAINTAINERS.md](../MAINTAINERS.md)

3. Review founder/operator impact
   - what changes in deployment behavior
   - what changes in approval boundaries
   - what changes in founder handoff
   - whether any messaging needs to become more explicit

4. Run validation
   - `npm run check`
   - targeted tests for changed areas
   - any additional manual verification needed for deployment-facing behavior

5. Review release channel suitability
   - exploratory only
   - reviewed commit suitable
   - tagged release suitable

6. Prepare release-facing surfaces
   - update [../CHANGELOG.md](../CHANGELOG.md)
   - make sure prompt guidance still matches the intended deployment channel
   - update any founder/operator-facing notes that should accompany the release

## Release Notes Guidance

Release notes should answer:

- what changed
- why it matters
- whether deployment behavior changed
- whether protected-base behavior changed
- whether any founder or coding-agent instructions changed
- what operators should watch during rollout

Avoid vague release notes that hide governance or deployment changes behind generic wording.

## When Not To Cut A Release

Do not cut a release if:

- protected-base changes are not yet documented
- deployment-contract changes are still unclear
- approval or verification behavior has changed without review
- founder handoff is known to be misleading
- the release story depends on undocumented maintainer judgment

## Maintainer Handoff

For any meaningful release, maintainers should be able to point to:

- the repository reference being released
- the docs that define the deployment behavior
- the tests or checks that were run
- any known limitations or experimental edges

If that handoff is weak, the release is not yet trustworthy enough for public deployment guidance.
