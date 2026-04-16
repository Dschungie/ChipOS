# ChipOS Brand And Workspace Guide

This guide turns the public `chipos.io` website into the baseline visual and product language for the installed ChipOS workspace.

The goal is simple:

> The installed UI should feel like the website became operational.

It should not feel like a separate product, a generic admin panel, or a cloned chatbot shell.

This guide is a design contract, not a requirement that every ChipOS implementation ships the exact same frontend stack or identical UI code.

## Design Contract Versus Implementation

ChipOS should define:

- the workspace structure
- the interaction hierarchy
- the visual language
- the truth boundaries
- the preview-versus-production rules
- what must stay primary and what must stay secondary

ChipOS should not pretend that one exact frontend implementation will fit every system equally well.

That means this guide defines:

- what must stay aligned
- what a valid ChipOS workspace should feel like
- how the workspace should be structured

And it leaves open:

- exact frontend framework
- exact runtime rendering strategy
- system-specific implementation details
- environment-specific delivery tradeoffs

For the explicit implementation framing, read:

- [WORKSPACE_IMPLEMENTATION_MODEL.md](./WORKSPACE_IMPLEMENTATION_MODEL.md)

For the explicit coding-agent rebuild prompt, use:

- [../PROMPTS/workspace-from-reference.md](../PROMPTS/workspace-from-reference.md)

## Why This Exists

The website already communicates a real ChipOS identity:

- owned
- deliberate
- calm
- governed
- technical without becoming cold
- premium without looking like shiny SaaS theater

The installed workspace should continue that same identity. If the website promises one owned AI system, the workspace must look and feel like the living continuation of that promise.

## Recommended Repo Flow

Use the repo in this order:

1. Read this guide as the design contract.
2. Read [WORKSPACE_IMPLEMENTATION_MODEL.md](./WORKSPACE_IMPLEMENTATION_MODEL.md) as the adaptation contract.
3. Use [mockups/chipos-workspace-reference-mockup.html](./mockups/chipos-workspace-reference-mockup.html) as the main visual reference artifact.
4. Give [../PROMPTS/workspace-from-reference.md](../PROMPTS/workspace-from-reference.md) to the coding agent that will rebuild the real workspace in its actual environment.

## Visual Thesis

ChipOS should feel like a calm operating atmosphere with warm intelligence inside it.

- Material: dark indigo field, soft luminous panels, low-gloss surfaces
- Energy: deliberate, not frantic
- Tone: one system, not many disconnected tools
- Emotion: confidence without aggression

## Content Plan

Every primary workspace screen should follow this order:

1. Orientation
2. Speakable surface
3. Working context
4. Next action

That means:

- first tell the owner where they are
- then make Chip directly speakable
- then show Memory, Inbox, Approvals, and Workflows as context
- then suggest what to do next

## Interaction Thesis

The installed UI should use motion and interaction to reinforce one thing:

> Chip is the entry point. The rest of the system supports that entry point.

Recommended motion language:

- one calm page-load reveal
- one subtle focus shift when context changes
- one visible state transition when Chip opens a workflow, approval, or memory thread

No decorative motion loops. No ornamental bouncing. No noisy dashboard activity.

## Core Product Rule

Every ChipOS workspace must make Chip speakable within the first screen.

That means the owner should immediately see:

- a small live chat box at the top of the workspace
- a conversation area
- a visible composer
- suggested prompts
- recent context

If the owner lands on cards, panels, and labels without a visible way to talk to Chip, the product feels like a shell instead of a living system.

## Product Positioning Inside The UI

ChipOS is not primarily an app replacement layer.

The installed UI should present ChipOS as:

- the owned AI workspace
- the control layer across tools and workflows
- the memory and governance layer above execution

That means:

- Chat is primary
- Inbox, Memory, Approvals, and Workflows are context surfaces
- Settings and Docs are support surfaces

## Website-Derived Tokens

These are the first-pass tokens derived from the website.

### Color

- `--bg`: `#0b0e1d`
- `--surface`: `#12162a`
- `--surface-strong`: `rgba(24, 29, 54, 0.9)`
- `--surface-soft`: `rgba(18, 22, 42, 0.72)`
- `--line`: `rgba(143, 129, 255, 0.18)`
- `--text`: `#f7f2ff`
- `--muted`: `#a7a1c6`
- `--soft`: `#d4cfea`
- `--accent`: `#f07ec8`
- `--accent-alt`: `#7f92ff`
- `--shadow`: `rgba(8, 10, 22, 0.34)`

Recommended semantic additions for the installed UI:

- `--success`: `#88d7b3`
- `--warning`: `#ffbe6b`
- `--danger`: `#ff8ea1`
- `--info-soft`: `rgba(127, 146, 255, 0.14)`

### Typography

Primary:

- IBM Plex Sans for body, controls, workspace navigation, buttons, and dense product text
- IBM Plex Mono for system labels, pills, metadata, and truth boundaries

Optional display rule:

- a restrained editorial serif may be used for one major workspace heading or a single opening statement
- serif should never dominate dense operational UI
- if used, it must feel like emphasis, not a second competing system

### Shape And Space

- radius base: `24px`
- large panel radius: `28px` to `32px`
- buttons and pills: fully rounded
- border treatment: thin and luminous, never heavy
- spacing: generous, breathable, never card-packed

## Layout Rules

### Global Workspace Shape

The end-state workspace should use a three-zone layout:

1. Left rail
2. Main conversation column
3. Right context rail

### Left Rail

Purpose:

- orientation
- section switching
- instance identity

Contains:

- ChipOS mark
- workspace name
- primary navigation
- environment badge

Should feel stable, quiet, and persistent.

### Main Column

Purpose:

- talk to Chip
- see the thread
- review what Chip is doing next

Contains:

- workspace headline
- recent thread
- composer
- quick actions
- recent work or active flow below the thread

This should be the visual center of gravity.

### Right Rail

Purpose:

- tell the truth without overpowering the work

Contains:

- truth boundary
- current lane
- approval queue
- memory in scope
- active tools / connectors

This rail exists to inform and govern, not to become the product.

## Component Rules

### Top Bar

- keep it light
- one environment indicator
- one workspace state label
- one action if needed

### Message Thread

- user and Chip messages must read clearly at a glance
- avoid oversized chat bubbles
- let message groups feel editorial, not messenger-app cartoonish
- support inline actions inside Chip responses

### Composer

- always visible without scrolling
- wide enough for real intent
- should include suggested actions nearby
- should feel like “talk to your system,” not “submit a ticket”

### Truth Boundary Blocks

- always visible in preview mode
- quieter in production mode
- use mono labels and low-contrast borders
- should clarify reality, not scare the owner

### Status Pills

Use for:

- lane
- preview / production
- local / server
- approvals waiting
- memory live

Do not use pills as decoration or pile them into visual soup.

## Preview Mode Versus Production Mode

### Preview Mode

Preview mode should stay honest and explicit:

- seeded messages allowed
- demo-only states allowed
- truth labels visible
- simulated actions clearly marked

But preview mode should still feel like real ChipOS, not like a fake mock dashboard.

### Production Mode

Production mode should reduce teaching chrome:

- fewer explanatory blocks
- stronger conversation focus
- live state emphasized
- approvals and memory shown as actual operating context

## Reference Workspace Anatomy

The ideal first screen should feel like this:

### First view

- a compact live Chip entry box above the larger workspace headline
- workspace title
- a short active state line
- visible Chip thread
- composer at the bottom of the thread
- one compact right rail showing:
  - truth boundary
  - current lane
  - memory in scope
  - approvals waiting

### Below first view

- recent work
- active workflow cards
- tool connections
- memory snapshots

### Never first view

- a wall of cards with no conversation surface
- a settings-heavy shell
- a handoff-only dashboard that hides the actual system interaction

## Do / Do Not

### Do

- make Chip speakable immediately
- keep the website’s dark atmospheric palette
- use mono labels for system truth
- let the workspace feel spacious and composed
- present Inbox, Memory, Approvals, and Workflows as support surfaces for Chip

### Do Not

- build a generic beige admin console
- make cards the main product language
- hide the composer behind secondary routes
- turn preview truth into visual noise
- make the workspace feel unrelated to `chipos.io`

## First Practical Output

Before changing the real installed UI, use this guide to produce:

1. a reference mockup of the intended workspace direction
2. a chat-first `Workspace` redesign
3. aligned states for `Inbox`, `Memory`, `Approvals`, and `Workflows`

## Linked Reference Mockup

The first visual reference mockup based on this guide lives here:

- [docs/mockups/chipos-workspace-reference-mockup.html](./mockups/chipos-workspace-reference-mockup.html)

This mockup is intentionally a reference surface:

- it shows the direction
- it shows the hierarchy
- it shows the expected ChipOS feeling

It does not claim to be the only valid final implementation.
