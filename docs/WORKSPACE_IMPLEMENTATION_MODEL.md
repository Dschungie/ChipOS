# ChipOS Workspace Implementation Model

This document explains how the ChipOS repo should guide UI work without falsely implying that one exact implementation will fit every system.

## Core Position

ChipOS should publish:

- the path
- the structure
- the visual language
- the interaction rules
- the brand guide
- the workspace contract

ChipOS should not force:

- one exact frontend framework
- one exact runtime renderer
- one rigid implementation across every environment

## What The Repo Should Define

The repo should act as the source of truth for:

### Product Structure

- what the workspace is
- what the first screen should prioritize
- how Chip, Memory, Inbox, Approvals, and Workflows relate to each other

### Design Contract

- brand tokens
- layout system
- component patterns
- preview versus production rules
- visual do and do not

### Interaction Model

- Chip is the primary entry surface
- Memory, Inbox, Approvals, and Workflows are context surfaces
- truth boundaries stay visible
- conversation leads, system panels support

## What The Repo Can Include As Reference

The repo can include:

- HTML mockups
- screenshots
- sample component layouts
- one or more reference workspace directions

These should be labeled clearly as:

- reference mockup
- reference implementation
- visual direction
- example only

Not:

- final universal UI
- only valid frontend
- guaranteed identical runtime surface everywhere

## What Implementers Can Adapt

Implementers may adapt:

- framework choice
- routing structure
- animation details
- responsive behavior
- system-specific rendering details
- environment-specific layout adjustments

As long as they preserve:

- the ChipOS brand language
- the chat-first hierarchy
- the truth boundary rules
- the main workspace structure

## The Non-Negotiables

Whatever framework or environment is used, a valid ChipOS workspace should still make these true:

1. Chip is speakable from the first screen.
2. The workspace feels like one system, not many disconnected tools.
3. Inbox, Memory, Approvals, and Workflows support the conversation instead of replacing it.
4. Preview mode and production mode are visually distinct without feeling like separate products.
5. The installed UI still feels like the operational continuation of `chipos.io`.

## Recommended Repo Pattern

The repo should hold three layers:

### 1. Design Constitution

- brand guide
- workspace guide
- rules

### 2. Reference Surfaces

- mockups
- screenshots
- sample layouts

### 3. Actual Implementations

- environment-specific UI code
- optional
- adaptable
- clearly marked when only one implementation exists

## Recommended Execution Flow

When another coding agent is asked to rebuild the workspace, the repo flow should be:

1. brand guide
2. implementation model
3. HTML reference mockup
4. rebuild prompt

Use:

- [CHIPOS_BRAND_AND_WORKSPACE_GUIDE.md](./CHIPOS_BRAND_AND_WORKSPACE_GUIDE.md)
- [mockups/chipos-workspace-reference-mockup.html](./mockups/chipos-workspace-reference-mockup.html)
- [../PROMPTS/workspace-from-reference.md](../PROMPTS/workspace-from-reference.md)

## Working Rule

The repo should define how ChipOS should feel, behave, and be structured.

It does not need to guarantee one identical UI implementation across every system.

That is the difference between:

- a durable open-source concept and design contract

and:

- a prematurely rigid frontend promise
