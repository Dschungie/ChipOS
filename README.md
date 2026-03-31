# ChipOS

ChipOS is a fresh intelligence kernel for companies.

It is not a chat app and it is not a model wrapper alone.
It is the company-side control plane that:

- receives owner intent
- resolves company context and memory
- selects the right app, skill, and execution lane
- governs action through policy and approval
- records outcomes
- promotes successful work into reusable company intelligence

## What ChipOS Is

ChipOS is built as:

- a kernel
- a structured memory system
- an app and skill registry
- a model and executor abstraction layer
- a learning and promotion loop
- a minimal API surface

That means products like Nessha should sit on top of ChipOS, not contain it.

## Current Scope

This repository starts with a clean v0 kernel:

- constitutional movement rules
- task contracts
- internal glyph signals as additive orientation only
- company, workspace, actor, workflow, and experience memory primitives
- app and skill registries
- model provider abstraction
- executor routing
- a simple promotion engine for successful repeated tasks
- a minimal HTTP API and demo flow

## Scripts

- `npm run check`
- `npm run build`
- `npm run demo`
- `npm run start`
- `npm run test`

## API

The development server exposes:

- `GET /health`
- `GET /registry`
- `GET /memory/:companyId`
- `POST /memory/:companyId`
- `POST /tasks`
- `GET /tasks/:taskId`

## Separation Rule

ChipOS owns:

- law
- routing
- retrieval planning
- memory activation
- lane choice
- execution contracts
- promotion and learning

Interfaces such as Nessha should own:

- chat UI
- workspace UI
- inboxes
- settings
- visual task centers
- human product flows
