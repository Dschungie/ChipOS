# ChipOS Architecture

## Core Position

ChipOS is the company intelligence kernel.

It is separate from any interface product. Nessha should eventually become one interface on top of this kind of core, not the place where the core is buried.

For ChipOS v1, the kernel and the founder-facing browser app are delivered together on one server. The kernel still owns governance, memory, routing, and learning, but the first product embodiment is a self-hosted company app, not a separate downstream UI.

## Layers

### 1. Constitution

The constitution decides:

- whether a movement is allowed
- whether review is required
- how risky a movement is

This keeps policy and dignity above raw execution.

### 2. Registry

The registry decides:

- which app owns the task
- which skill is the smallest useful capability
- which lane is the default for that domain

### 3. Glyph Signals

Glyphs exist here only as internal additive orientation.

They are not the only truth and they are not pushed directly into user-facing prompts as a replacement for reasoning. They help the kernel stay structured while preserving room for benchmark-led evolution later.

### 4. Memory

ChipOS stores:

- workspace memory
- relationship memory
- workflow memory
- experience memory
- promoted playbooks

### 4.5 Company policy

ChipOS must know the company boundary before it chooses a model boundary.

That means each company should carry policy for:

- jurisdiction
- deployment mode
- default data region
- cross-border transfer posture
- restricted-data handling
- approved provider classes

This lets the same kernel support:

- US cloud-first companies
- EU region-locked companies
- Vietnam sovereign-local companies

### 5. Runtime

The runtime abstracts away:

- model providers
- executor lanes
- technical workers
- local models
- future external tools

### 6. Learning

Successful repeated work becomes reusable playbooks.

This is the beginning of the self-improving loop:

1. task
2. governed execution
3. outcome
4. experience record
5. repeated success
6. promoted playbook

## Separation Rule

ChipOS should own:

- intelligence law
- memory
- retrieval
- planning
- routing
- execution contracts
- learning

Interface apps should own:

- UI
- chat flows
- visual workspaces
- human navigation
- brand/product surface
