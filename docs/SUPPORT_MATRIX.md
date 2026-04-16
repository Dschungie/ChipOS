# ChipOS Support Matrix

## Purpose

This matrix defines what ChipOS officially supports for deployment and runtime.

ChipOS support must be defined across three layers:

1. deployment agent
2. server target
3. runtime backend

This prevents “supports every model” confusion.

## Deployment Agent Matrix

### Officially Supported

These are the first-class deployment paths ChipOS should document and test against.

| Agent | Status | Why |
| --- | --- | --- |
| Codex | Supported | Strong coding agent for SSH, file changes, verification, and infra work |
| Claude Code | Supported | Strong terminal-native coding agent with good tool and workflow control |
| Gemini CLI | Supported | Official CLI agent path and good broad third deployment surface |

### Experimental

These are valid targets for future support, but should not be the primary public promise yet.

| Agent | Status | Why |
| --- | --- | --- |
| Kimi CLI | Experimental | Promising, but still preview-stage and should be validated before first-class support |
| OpenHands | Experimental | Useful as a generic agent shell, but better as an advanced/operator path |
| Aider | Experimental | Useful for technical operators, but weaker as the main founder-facing deployment story |

### Not Supported

- plain chat interfaces without terminal and SSH capability
- arbitrary AI-generated deployment flows outside official ChipOS prompts
- unsupported or unverified agent shells

## Server Target Matrix

### Officially Supported Target

ChipOS foundation bootstrap currently assumes:

| Requirement | Status |
| --- | --- |
| Ubuntu 22.04+ | Required |
| `systemd` | Required |
| Node.js 22+ | Required |
| `npm` | Required |
| At least 2048 MB RAM | Required |
| At least 4 GiB free disk across `/`, `/var`, `/opt` | Required |
| SSH access | Required |
| Founder browser access after bootstrap | Required |

### Preferred Deployment Mode

| Requirement | Status |
| --- | --- |
| SSH key auth | Preferred |
| Password SSH | Fallback only |

### Not Supported Initially

- Windows servers
- non-systemd Linux targets
- shared hosting
- unsupported distro variants
- “works anywhere Docker works” as a public promise

## Runtime Backend Matrix

These are the backends ChipOS can use after it is installed.

### Supported Runtime Backends

| Backend | Status | Role |
| --- | --- | --- |
| Ollama | Supported | Primary local runtime layer |
| Claude / Anthropic cloud path | Supported | Higher-capability cloud execution where policy allows |
| OpenAI / Codex cloud path | Supported | Higher-capability cloud execution where policy allows |
| Kimi API | Supported backend target | Lower-cost cloud reasoning path when integrated |
| Llama-family through Ollama | Supported backend target | Local/open model path via supported runtime |

### Backend-Only, Not Deployment Agents

These matter for ChipOS runtime compatibility, but they are not the founder-facing deploy surface.

- Llama-family models
- Kimi-family models through API
- other local/open models through Ollama

## Official Product Language

ChipOS should say:

- deployed through supported coding agents
- expanded through supported local and cloud backends
- governed after first boot inside the product

ChipOS should not say:

- works with every model
- works with any AI
- no technical boundary exists

## Rollout Recommendation

### Phase 1

- Codex deployment path
- Claude Code deployment path
- Gemini CLI deployment path
- Ollama as the default local runtime story

### Phase 2

- Kimi CLI experimental deployment path
- Kimi API integration
- OpenHands and Aider advanced/operator guidance

### Phase 3

- broader local model backend support
- enterprise-controlled deployment variants
- stricter doctor/repair/upgrade pathways
