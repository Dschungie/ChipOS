# ChipOS AI-First Deployment Model

## Purpose

This document defines the product boundary for ChipOS after the installer-first assumption is removed.

The core rule is:

- ChipOS should be deployed through a supported coding agent
- ChipOS should complete richer setup from inside the product

ChipOS should not rely on a heavyweight founder-facing installer as the primary product entrypoint.

## Product Position

ChipOS should be presented as:

- an AI-deployed operating foundation for companies
- a governed company system after first boot
- a product that uses deterministic bootstrap plus in-app expansion

The founder flow becomes:

1. provision a supported server
2. open a supported coding agent
3. paste the official ChipOS deployment prompt
4. let the agent install the ChipOS foundation
5. open ChipOS in the browser
6. claim the instance
7. let ChipOS continue setup and expansion inside the app

## Three-Phase Model

### Phase 1: Foundation Bootstrap

This is the only part the coding agent should install.

Its job is only to:

- validate server reachability
- validate OS, disk, memory, and runtime support
- create the ChipOS runtime user
- install the ChipOS core files
- initialize encrypted state
- configure the ChipOS service
- start the service
- verify the health endpoint and founder browser reachability

This phase is infrastructure bring-up only.

### Phase 2: Founder Claim

This should happen in the browser after the service is healthy.

Its job is to:

- claim the instance
- establish the founder session
- choose language
- confirm company/workspace identity
- expose current setup status

This should not depend on a local installer shell.

### Phase 3: In-App Expansion

This happens inside ChipOS after first boot.

Its job is to:

- connect and verify the primary engine
- prepare local runtime
- prepare local fast and local strong models
- run environment health checks
- install or prepare starter skills
- continue governed background setup
- surface repair, resume, and recovery

This is where ChipOS should use structured setup plans rather than a bootstrap wizard.

## Exact Boundary

### Foundation Bootstrap Includes

- `validate_server_reachability`
- `validate_ubuntu_compatibility`
- `validate_core_disk_capacity`
- `validate_core_memory_capacity`
- `validate_service_hosting`
- `create_runtime_user`
- `install_core_app`
- `initialize_encrypted_state`
- `configure_service`
- `start_service`
- `verify_browser_reachability`

### Founder Claim / In-App Setup Includes

- `create_owner_account`
- `store_owner_language`
- `initialize_owner_login`
- `connect_primary_engine`
- `verify_primary_engine`
- `verify_basic_task_execution`
- all local runtime and local model bring-up
- all starter skill preparation
- all background setup and repair flows

## Why This Model Is Better

It reduces the hardest support burden:

- no primary installer UI to maintain across edge cases
- no claim that every environment can be abstracted into one wizard
- supported coding agents handle machine-specific friction live
- ChipOS itself owns the product setup after first boot

It also creates a cleaner support boundary:

- ChipOS owns the deployment contract
- ChipOS owns supported environments
- ChipOS owns doctor, repair, and upgrade paths
- ChipOS does not own arbitrary AI improvisation outside the contract

## Deployment Contract

All official deployment prompts must require the coding agent to:

1. inspect first
2. stop if unsupported
3. ask before destructive actions
4. use only the official ChipOS bootstrap path
5. verify health before completion
6. print exact next steps for founder claim and in-app setup

## Security Position

AI-first deployment does not remove responsibility. It changes it.

ChipOS still owns:

- the supported bootstrap procedure
- the supported target matrix
- the repair and upgrade path
- the verification contract

Customers still need to understand that a coding agent may see:

- server connection details
- filesystem layout
- service configuration
- deployment secrets used during bootstrap

For stricter customers, ChipOS should support an enterprise-controlled deployment mode where the customer chooses the approved agent/runtime and secret handling policy.

## Transitional Note

Existing `installer:*` commands remain useful as bootstrap infrastructure and fallback tooling.

They should be treated as:

- internal bootstrap tooling
- CLI bootstrap/reporting tools
- doctor/repair scaffolding

They should not remain the main founder-facing story.
