# ChipOS Supported Environments

This file defines the first official support boundary for ChipOS deployment.

## Supported Coding Agents

Officially supported deployment agents:

- Codex
- Claude Code
- Gemini CLI

Experimental deployment agents:

- Kimi CLI
- OpenHands
- Aider

ChipOS should not be presented as supporting arbitrary chatbots or unsupported agent shells.

## Supported Install Modes

Officially supported today:

- first-time deployment to a supported server you control

Not yet officially supported as the founder-facing install path:

- first-time local install on a laptop or desktop

ChipOS does support local-first execution concepts after install, but that is not the same thing as a supported first-time local deployment path.

## Supported Server Target

ChipOS currently assumes this baseline:

- Ubuntu 22.04+
- `systemd`
- Node.js 22+
- `npm`
- at least 2048 MB RAM
- at least 4 GiB free disk across `/`, `/var`, `/opt`
- SSH access
- founder browser access after bootstrap

## Preferred Access Model

- SSH key auth is preferred
- password SSH is fallback only

Current bootstrap implementation note:

- the deterministic SSH bootstrap transport still depends on password-based root SSH on the installer machine today
- if the environment only has non-root login-user access or SSH key access without the current bootstrap requirements, that is an install blocker to surface rather than hide

## Not Supported Initially

- Windows servers
- first-time laptop or desktop install as the public founder path
- non-systemd Linux targets
- shared hosting
- unsupported distro variants
- “works anywhere Docker works” as a public promise

## Runtime Backends After Install

ChipOS can be expanded after install through supported runtime backends such as:

- Ollama
- Claude / Anthropic cloud path
- OpenAI / Codex cloud path
- Kimi API
- Llama-family models through Ollama

These runtime backends are not the same thing as the founder-facing deployment agent.
