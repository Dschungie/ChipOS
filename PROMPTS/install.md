# ChipOS Deployment Prompt

Use this as the canonical public ChipOS deployment prompt.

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

This prompt is intentionally short. The coding agent should take its detailed rules from:

- `README.md`
- `INSTALL.md`
- `AGENTS.md`
- `DEPLOYMENT_CONTRACT.md`
- `DEPLOYMENT_CHANNELS.md`
- `INSTALL_FLOW.md`
- `SUPPORTED_ENVIRONMENTS.md`

If you want the coding agent to install from a specific reviewed commit or tagged release, use [install-from-reference.md](./install-from-reference.md).
