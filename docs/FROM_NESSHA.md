# What ChipOS Keeps From Nessha

ChipOS is not a refactor of Nessha.

It is a new kernel that keeps only the parts of Nessha that are worth preserving as operating-system ideas.

## We Keep These Ideas

### Governed task fabric

We keep the idea that intelligence work is a governed task, not just a prompt call.

That means:

- task contracts
- reason codes
- explicit lanes
- approval gates
- audit-friendly movement

### App and skill boundaries

We keep the idea that domain capability should live outside the kernel.

That means:

- apps own domains
- skills own executable capability
- workflows own live state

### Memory as multiple domains

We keep the idea that memory is not one blob.

That means:

- workspace memory
- relationship memory
- workflow memory
- experience memory

### Glyphs as internal structure

We keep glyphs only as internal orientation structure.

We do not treat glyphs as a magical replacement for reasoning or a prompt language for users.

### Model and executor abstraction

We keep the idea that the system should survive model changes.

That means ChipOS should work with:

- OpenAI
- Claude
- Kimi
- local models
- technical workers like Codex-style executors

## We Do Not Carry Over These Problems

### Nessha UI coupling

ChipOS should not bury core intelligence inside a chat page or product interface.

### Giant server monoliths

ChipOS should not put kernel, registry, retrieval, workflow, approval, runtime, and product glue into one file.

### Product-specific wording in core logic

ChipOS should produce structured state and reason codes. Interface apps should own presentation language.

### Gmail-first or product-first assumptions

ChipOS should stay provider-neutral and company-kernel first.

## Build Rule

If a feature is only needed for one product UI, it should not enter the ChipOS kernel.

If a feature changes how intelligence is governed, routed, remembered, or improved, it belongs in ChipOS.
