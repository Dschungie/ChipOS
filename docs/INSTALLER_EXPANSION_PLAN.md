# ChipOS Installer And Expansion Plan

## Purpose

This document defines the practical install boundary for ChipOS v1.

The key rule is:

- bootstrap must be deterministic
- expansion can be intelligent

ChipOS should not try to put every setup task into the installer.
The installer should bring ChipOS alive.
After that, ChipOS itself should complete richer setup from inside the product.

## Product Principle

ChipOS is already much closer to a live server app than to an installer-only product.

That means the install strategy should be:

1. install the minimum safe ChipOS foundation
2. open the founder into the browser app
3. let ChipOS complete deeper setup with Codex or Claude in the background

This keeps the installer:

- simpler
- more reliable
- easier to support
- easier to evolve later

## Two-Phase Model

### Phase 1: Bootstrap

Bootstrap is the fixed installation layer.

Its job is only to:

- connect to the server
- verify the target machine is compatible
- install ChipOS core
- create the owner account
- connect the primary engine
- confirm ChipOS can run
- open the founder into the live app

When bootstrap is complete, ChipOS must already be usable.

### Phase 2: Background Expansion

Background expansion is the post-bootstrap enrichment layer.

Its job is to complete longer-running or optional setup work after the founder can already log in.

This is the layer where ChipOS can use Codex or Claude to help execute structured setup tasks.

Expansion must still be governed by ChipOS. It is not freeform AI installation from zero.

## What The Repo Already Supports

The current local repo already supports most of the post-bootstrap product shape:

- founder browser app
- owner login and session handling
- General channel
- project discovery and project adoption
- primary engine state and verification
- durable founder-visible channel history
- durable worker session lineage
- task and worker drilldown
- staged revision and rollback pipeline
- guidance/bootstrap founder session model

In other words:

- the application side is real
- the installer side is still mostly missing
- the background expansion side is partly implied by the product, but not yet implemented as a setup system

## Bootstrap Checklist

These tasks belong in the installer.

### Founder Inputs

- server IP or domain
- root password
- owner email
- owner password
- preferred human language
- installer flavor:
  - Codex
  - Claude

### Server Validation

- verify server reachability
- verify Ubuntu compatibility
- verify enough disk for core install
- verify enough memory for core install
- verify the server can host the ChipOS service

### Core Provisioning

- create `chipos` runtime or service user
- install ChipOS core app files
- initialize encrypted state
- configure the ChipOS service
- start the ChipOS service
- verify the ChipOS browser app is reachable

### First Access Provisioning

- create owner account
- store owner language
- initialize founder session/login path

### Primary Engine Provisioning

- choose installer flavor:
  - Codex
  - Claude
- connect the primary engine
- verify the primary engine
- fail install if the primary engine cannot be connected

### Bootstrap Exit Criteria

Bootstrap is finished only when:

- founder can log in
- General opens
- ChipOS is reachable in the browser
- the primary engine is connected
- ChipOS can execute one basic task

## What Must Not Be In Bootstrap

To keep the installer reliable, these should not block bootstrap:

- full local model installation
- long-running package expansion
- deep project scanning
- GitHub setup
- skill installation
- rich environment customization
- self-modification of ChipOS core
- large optional dependency installs

Those belong to background expansion.

## Background Expansion Checklist

These tasks should happen after first login, inside ChipOS, as structured background work.

### Core Health Confirmation

- confirm ChipOS service health
- confirm owner session flow is healthy
- confirm primary engine health

### Base Developer Environment

- install Git if missing
- install other minimum repo/runtime helpers if needed

### Local Runtime Preparation

- install local model runtime
- install small local model
- install stronger local model
- verify local fallback execution

### Founder Setup Enrichment

- scan safe project roots
- prepare discovered project suggestions
- prepare starter prompts
- prepare recommended next actions

### Skill And Capability Enrichment

- prepare starter official skills
- queue optional follow-up installs
- surface founder-approved capability suggestions later

### Environment Validation

- run environment health checks
- record failures
- support retry and resume

## Expansion Execution Rules

Background expansion should not be a vague “let Codex install everything” flow.

It should be governed by a structured setup plan.

ChipOS should own:

- the setup plan
- the ordered steps
- the retry policy
- the progress model
- the audit trail

Codex or Claude should be used as execution workers inside that plan.

## Planned Setup Objects

These are the likely first-class objects ChipOS needs for the expansion layer:

- `SetupPlan`
- `SetupStep`
- `SetupStepStatus`
- `SetupProgressSnapshot`
- `SetupFailure`
- `SetupResumePoint`

Each step should record:

- id
- label
- kind
- status
- percent contribution
- startedAt
- completedAt
- error summary
- retry count

## Founder Experience

The founder experience should feel like this:

1. run installer
2. provide minimal required inputs
3. ChipOS bootstrap completes
4. browser opens
5. founder logs in
6. ChipOS says it is ready and finishing background setup

ChipOS should show:

- current progress
- rough percentage
- current step
- estimated time remaining
- whether the founder can already keep chatting

The intended product feeling is:

- ChipOS is already alive
- ChipOS is still improving its environment
- the founder does not have to wait for every optional task to finish

## Recommended Progress Model

Example rough install shape:

- `0% - 20%` server connection and validation
- `20% - 45%` ChipOS core install
- `45% - 60%` owner account and browser app ready
- `60% - 75%` primary engine connected and verified
- `75% - 100%` background expansion

This means ChipOS becomes usable before every optional enhancement is done.

## Rollout Plan

### Stage 1: Local Bootstrap Alpha

- local-only testing
- one known Ubuntu target
- one installer flavor first if needed
- no public installer distribution

### Stage 2: Bootstrap MVP

- deterministic bootstrap works end to end
- founder can log in
- General opens
- primary engine is connected
- ChipOS can execute

### Stage 3: Expansion MVP

- structured setup plan exists
- progress UI exists
- Git install if missing
- local runtime install
- safe project scan

### Stage 4: Private Beta

- Codex installer flavor
- Claude installer flavor
- resume and retry behavior
- failure reporting gets clearer

### Stage 5: Production Hardening

- stronger native account auth path
- safer expansion checkpoints
- better founder recovery UX
- optional skill and setup enrichment polish

## Current Gaps Relative To This Plan

What is already real:

- founder app
- owner login
- General
- engine state
- project discovery
- worker/session model
- task and worker inspection
- staged revision pipeline

What is still missing:

- actual local installer implementation
- setup plan/state machine
- setup progress UI
- expansion retry/resume layer
- local model install loop as a first-class setup flow
- official starter-expansion job system

## Final Rule

The install boundary for ChipOS v1 should be:

- installer brings ChipOS alive
- ChipOS completes its own enrichment afterward

This should be treated as the default architecture unless deliberately changed.
