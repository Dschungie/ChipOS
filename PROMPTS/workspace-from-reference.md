# ChipOS Workspace Rebuild Prompt From Reference

Use this prompt when you want a coding agent to rebuild or adapt the ChipOS workspace UI from the repo reference materials instead of inventing a new direction.

This prompt is for workspace implementation work, not deployment.

## Prompt

```text
Audit this codebase first, then rebuild or adapt the ChipOS workspace UI from the repo reference materials instead of inventing a new interface.

Use these files as the source of truth:
- docs/CHIPOS_BRAND_AND_WORKSPACE_GUIDE.md
- docs/WORKSPACE_IMPLEMENTATION_MODEL.md
- docs/mockups/chipos-workspace-reference-mockup.html

Read the current implementation carefully before changing anything.
Do not assume the existing runtime, framework, or layout matches the reference.
Adapt the workspace to the real environment instead of forcing a fake pixel-perfect copy when the system constraints differ.

What must stay true:
1. The workspace must feel like the operational continuation of chipos.io.
2. The first thing visible in the workspace should be a small live chat box where the user can talk to Chip immediately.
3. Chip must be speakable from the first screen without scrolling.
4. The larger workspace hero can stay below the top chat entry.
5. Inbox, Memory, Approvals, and Workflows must feel like context surfaces around the conversation, not replacements for it.
6. Truth boundaries must stay visible.
7. Preview mode and production mode may differ, but they must still feel like the same product.

What may adapt:
- framework choice
- exact component structure
- routing shape
- responsive behavior
- motion details
- implementation details required by the current runtime

Implementation rules:
- Use the HTML mockup as the main visual reference artifact.
- Use the brand guide as the design contract.
- Use the workspace implementation model as the adaptation contract.
- Keep the top live chat entry compact, immediate, and clearly usable.
- Preserve the ChipOS visual language instead of defaulting to a generic admin dashboard or generic chatbot clone.
- Ask before destructive changes.
- Do not revert unrelated local work.

Before finishing:
- verify the first viewport clearly shows where to talk to Chip
- verify the conversation is visually primary
- verify supporting surfaces still exist and remain secondary
- summarize what changed, what was adapted to the current environment, and any remaining mismatches with the reference
```

## When To Use This

Use this prompt when:

- you want a user-facing ChipOS workspace rebuilt from the repo reference
- the current workspace feels off-brand or too dashboard-like
- the UI needs to be adapted to a real codebase without pretending one universal frontend exists
- you want another coding agent to follow the ChipOS workspace direction more accurately

## Reference Order

For the cleanest result, tell the coding agent to read the sources in this order:

1. [docs/CHIPOS_BRAND_AND_WORKSPACE_GUIDE.md](../docs/CHIPOS_BRAND_AND_WORKSPACE_GUIDE.md)
2. [docs/WORKSPACE_IMPLEMENTATION_MODEL.md](../docs/WORKSPACE_IMPLEMENTATION_MODEL.md)
3. [docs/mockups/chipos-workspace-reference-mockup.html](../docs/mockups/chipos-workspace-reference-mockup.html)

## Short Rule

The repo defines the direction, structure, and brand language.

The coding agent should rebuild that direction inside the real environment.
