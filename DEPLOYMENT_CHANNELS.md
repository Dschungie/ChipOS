# ChipOS Deployment Channels

This file explains how to choose a deployment source for ChipOS.

ChipOS is open source and deployed through a coding agent, but production trust still depends on what code reference you ask the agent to install.

## Core Rule

Do not treat an unreviewed moving target as a production safety guarantee.

For serious deployment, the coding agent should work from one of these sources:

1. a tagged release
2. an explicitly reviewed commit
3. a clearly approved branch or internal mirror in a controlled environment

## Recommended Channel By Situation

### 1. Evaluation Or Exploration

Use when:

- you are testing ChipOS
- you are evaluating the founder flow
- you are exploring the deployment model on a non-critical machine

Recommended source:

- latest reviewed repository state

### 2. Operator-Reviewed Deployment

Use when:

- you want more control over what is being installed
- you are deploying into a meaningful internal environment
- you want a stable review point before the coding agent acts

Recommended source:

- a specific reviewed commit hash

### 3. Release Deployment

Use when:

- a stable tagged release is available
- you want the clearest public deployment reference

Recommended source:

- a specific tagged release

## What The Coding Agent Should Report

Before changing the server, the coding agent should make clear:

- which repository reference it is using
- whether that reference is a release, commit, or approved branch
- whether the deployment is exploratory or production-oriented

At handoff, the coding agent should report:

- what reference was installed
- what environment was targeted
- what still needs founder action in the browser

## Founder Guidance

If you are experimenting, the one-prompt flow is enough.

If you are deploying into a more serious environment:

- use a tagged release if available
- otherwise use an explicitly reviewed commit
- do not rely on a moving branch without human review

## Relationship To The Prompt

The public prompt is intentionally short.

If you need stronger deployment control, add the intended repository reference to the prompt you give the coding agent, for example:

- deploy from a specific release tag
- deploy from a reviewed commit
- deploy from an approved internal mirror

You can use [PROMPTS/install-from-reference.md](./PROMPTS/install-from-reference.md) as the starting prompt for this path.

The coding agent should still follow:

- [AGENTS.md](./AGENTS.md)
- [DEPLOYMENT_CONTRACT.md](./DEPLOYMENT_CONTRACT.md)
- [CHANGELOG.md](./CHANGELOG.md)
- [INSTALL_FLOW.md](./INSTALL_FLOW.md)
- [SUPPORTED_ENVIRONMENTS.md](./SUPPORTED_ENVIRONMENTS.md)
