# Install ChipOS

ChipOS is deployed through your coding agent from the official open-source repository.

You do not need to download a traditional installer. You give one prompt to a supported coding agent, the agent reads this repository, audits the real server, adapts the deployment to the actual environment, installs the protected Chip base, verifies health, prepares founder access, and then hands the live system back to you in the browser.

Today, the official first-time ChipOS install path is server-first. Local-first execution inside ChipOS is part of the product, but local install on a laptop or desktop is not yet the supported non-technical deployment path.

## The One-Prompt Entry

Paste this into a supported coding agent:

```text
First ask whether I want:
1. the supported ChipOS server deployment on a real server I already have,
2. a local preview path on this machine, or
3. a managed setup / operator handoff path because I still need help with the real server target.

If I choose server deployment, first confirm that the current machine is the real supported server target. If the current machine is only a local laptop or desktop, stop and ask for the actual server SSH host or command, the server IP or domain plus login user, or confirmation that I want a different path instead.
Once the real server target is confirmed, collect the current deterministic bootstrap inputs the installer actually uses: serverHost, rootPassword, ownerEmail, ownerPassword, preferredLanguage, installerFlavor, engineAuthMode, and engine credential if needed.
If I choose local preview, explain clearly that ChipOS currently supports server-first deployment as the official non-technical install path, and that local preview on this machine does not replace the supported production path.
If I choose managed setup / operator handoff, explain clearly that ChipOS still needs a supported server target for the official path, then ask for the minimum handoff details needed from the operator or internal team instead of pretending the founder should already know SSH and machine targeting.

If I choose server deployment:

Audit this server and install ChipOS from the official repository:
https://github.com/Dschungie/ChipOS

Read the repository instructions first.
Follow the official ChipOS deployment contract only.
Adapt the installation to the real server environment.
Ask before destructive changes.
Verify service health and browser access before finishing.
Publish the founder preview URL and create founder claim access before completion.
Then give me the final ChipOS URL, the founder access details, and the next founder step.
```

Supported first deployment agents:

- Codex
- Claude Code
- Gemini CLI

See [SUPPORTED_ENVIRONMENTS.md](./SUPPORTED_ENVIRONMENTS.md) for the current support boundary.

The short truth is:

- supported now: server deployment on a supported Ubuntu host
- not supported yet as a public founder path: first-time local install on a laptop or desktop
- if the real server target is not ready yet: use managed setup / operator handoff instead of pretending the local machine is the production target

For production use, prefer a tagged release or an explicitly reviewed commit when that deployment path is available in your environment. See [DEPLOYMENT_CHANNELS.md](./DEPLOYMENT_CHANNELS.md).

If you already know the exact release tag or reviewed commit you want to install, use [PROMPTS/install-from-reference.md](./PROMPTS/install-from-reference.md).

For a no-deploy server-first production validation checklist, use
[docs/SERVER_FIRST_VALIDATION_CHECKLIST.md](./docs/SERVER_FIRST_VALIDATION_CHECKLIST.md).

## What This Prompt Tells The Agent To Do

When you paste the prompt, the coding agent must:

- ask whether you want the supported server path, a local preview path, or managed setup / operator handoff
- stop and ask for the real server target if the user chose server deployment but the current machine is only a local laptop or desktop
- once the real server target is confirmed, collect the current deterministic bootstrap inputs before bootstrap starts
- audit the real server before changing anything
- read the official ChipOS repository first
- follow the official deployment contract
- adapt the install to the actual machine
- ask before destructive changes
- prepare founder preview and temporary founder access
- verify health and browser access before handoff

The agent does not invent a system. It follows the official ChipOS deployment model from this open-source repository.

If the user asks for a local install, the agent must tell the truth:

- ChipOS supports server-first deployment today
- local-first execution and local models exist inside ChipOS after install
- local install as the official non-technical founder path is not yet supported

If the user does not yet have the real server target or SSH details, the agent must also tell the truth:

- the official production path still needs a supported server target
- the founder should not have to guess raw SSH and machine-targeting details alone
- the correct next move is managed setup / operator handoff, not improvising on the wrong machine

Current implementation truth for server bootstrap:

- the public conversation can begin with SSH host or command, IP or domain, and login user
- the deterministic bootstrap currently asks for serverHost, rootPassword, ownerEmail, ownerPassword, preferredLanguage, installerFlavor, and engineAuthMode
- if those bootstrap inputs are not available yet, the honest path is managed setup / operator handoff

## Why This Is Governed

ChipOS deployment is designed to stay visible and controlled.

That means:

- the repository is the public source of truth
- the protected Chip base is installed before company-specific expansion
- destructive changes require human approval
- the coding agent must report phase progress
- the system must pass health and access verification before handoff

## How ChipOS Comes Online

Before Phase 1, the coding agent should clarify the install mode:

- supported server deployment
- local preview request
- managed setup / operator handoff request

Only the server deployment path is officially supported for first-time non-technical install today.

### Phase 1: Audit The Environment

The coding agent checks the real server first.

This includes:

- operating system and version
- memory, disk, and runtime assumptions
- existing services and conflicts
- whether ChipOS is already partially installed

Nothing destructive should happen before this phase is complete.

### Phase 2: Prepare The Secure Foundation

The agent prepares the machine so ChipOS can run safely and consistently.

This includes:

- runtime structure
- service foundation
- access boundaries
- the basic machine shape ChipOS needs before its protected base is installed

### Phase 3: Install The Protected Chip Base

Every ChipOS deployment begins with the same protected base.

This is the non-negotiable layer that defines what Chip is and how Chip behaves. It includes:

- security posture
- data treatment rules
- approvals and checks
- auditability
- memory continuity
- identity and context awareness
- behavioral constitution
- execution boundaries

### Phase 4: Publish And Verify Founder Access

Before deployment is called complete, the coding agent must verify:

- ChipOS service health
- browser reachability
- runtime stability
- founder preview and handoff readiness

ChipOS should never be declared ready without this verification.

### Phase 5: Founder Claim And Company Expansion

After the protected base is live, the founder continues in the browser.

The expected handoff includes:

- a founder preview URL
- temporary founder access
- a clear next step for claim or first sign-in

This is where the company layer begins:

- workflows
- internal tools
- automations
- apps
- connectors
- company memory
- org-specific operating structure

The protected base comes first. The company layer comes after.

## Human Approval And Visibility

ChipOS is not a blind deployment path.

The coding agent must pause and ask when deployment would require:

- overwriting an existing install
- deleting or replacing data
- replacing live service or proxy configuration
- changing firewall or routing behavior
- rotating or replacing secrets or credentials
- making company-specific decisions beyond base deployment

The founder should always understand:

- what phase is active
- what is being changed
- whether approval is required
- what happens next

## Founder Access Kit

ChipOS should end deployment with a real founder handoff package instead of a vague success message.

The handoff should include:

- preview URL
- access mode
- temporary founder claim key or equivalent short-lived access
- expiry time
- what is installed and what is ready
- the next founder step inside ChipOS

## Open Source Trust Model

Everything the agent installs is defined in the public ChipOS repository.

Use these files as the source of truth:

- [README.md](./README.md)
- [AGENTS.md](./AGENTS.md)
- [DEPLOYMENT_CONTRACT.md](./DEPLOYMENT_CONTRACT.md)
- [DEPLOYMENT_CHANNELS.md](./DEPLOYMENT_CHANNELS.md)
- [INSTALL_FLOW.md](./INSTALL_FLOW.md)
- [CHANGELOG.md](./CHANGELOG.md)
- [SUPPORTED_ENVIRONMENTS.md](./SUPPORTED_ENVIRONMENTS.md)
- [PROMPTS/install.md](./PROMPTS/install.md)
- [PROMPTS/install-from-reference.md](./PROMPTS/install-from-reference.md)

## What Happens After Install

Once ChipOS is live in the browser, the founder continues from inside the product.

That next layer includes:

- founder claim
- company setup
- model connection
- workflow expansion
- guided self-expansion inside ChipOS

ChipOS is not only being installed for the founder. The founder is also being guided through what is being installed and what comes next.

## Local Direction, Told Honestly

ChipOS does care about local operation.

That currently means:

- local-first execution policy
- local runtime and model readiness inside ChipOS
- the ability for maintainers and developers to run the repo locally

That does not yet mean:

- a finished official local-first install path for non-technical founders on their own computer

The website, prompt, and repo should all tell the same truth.
