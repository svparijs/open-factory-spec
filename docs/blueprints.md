# Blueprints (`factory.yaml` → `blueprint`)

A **Blueprint** is an optional workflow graph declared in [`factory.yaml`](./factory.md) that structures how work moves through a Software Factory across stages, semantic transitions, and human gates.

- **Location:** `blueprint` in `factory.yaml`
- **Schema:** [`schemas/factory.schema.json#/$defs/blueprint`](../schemas/factory.schema.json)
- **Specification:** [`SPEC.md` §5.3](../SPEC.md#53-blueprint-factoryyaml--blueprint)
- **Examples:** [`warp-factory-examples`](https://github.com/warpdotdev/warp-factory-examples/tree/main/examples)

---

## Example

```yaml
blueprint:
  worker: foreman
  start:
    to: triage
  stages:
    triage:
      worker: task-worker
      outputs: Scope classification and affected repositories.
      prompt: Research and assess the scope of the incoming request.
      to:
        - stage: spec
          when: A spec is needed, or the change spans multiple services or schemas.
        - stage: implement
          when: Well-defined change in a single service, no spec needed.
        - stage: handoff
          when: Simple question or unclear ask that can be answered directly.

    spec:
      worker: task-worker
      outputs: Technical spec path and rollout plan.
      prompt:
        file: stages/spec.md
      gates:
        infra_signoff:
          when: The spec modifies a database schema or public API contract.
          prompt: Review the proposed spec and confirm whether it is safe to build.
          outputs: "'approved' to proceed, or 'revise' with requested changes."
      to:
        - stage: spec
          when: The gate or requester returned 'revise' with feedback.
        - stage: implement
          when: The spec is approved and ready to build.

    implement:
      worker: task-worker
      inputs: Triage findings and approved spec (if any).
      outputs: Pull request URL and test verification output.
      prompt: Implement the change, run tests and linters, and open a pull request.
      to: handoff

    handoff:
      worker: foreman
      prompt: Respond with the result and link any pull requests or artifacts.
      to: end
```

---

## Overview

- **Stages:** Define what happens at each station, either as a single step (inline prompt or a Markdown file under `stages/`) or as a nested group of stages for inner loops like implementation and review.
- **Transitions:** Natural-language conditions evaluated by the orchestrating worker to choose the next stage based on the stage's outputs.
- **Gates:** Checkpoints where work pauses until a human provides input or approval.
- **Workers & execution:** Stages assigned to the same [`worker`](./workers.md) share one conversation; stages assigned to different workers run as separate child runs with their own models and [`runners`](./runners.md).

## End a run on an outside event

A stage's edges are evaluated when the stage finishes, but some work ends outside the factory: the issue is closed as a duplicate, or the request is withdrawn. `closesOn` lists the events that move the run to `end` from whatever stage it is in, without an edge on every stage. Events use the same `provider`, `event`, and `filter` as [automation triggers](./automations.md). Add `from` to apply an event only in some stages, and `when` to add a condition:

```yaml
blueprint:
  worker: foreman
  start:
    to: triage
  closesOn:
    - provider: github
      event: issue_closed
      from: [triage, spec]
      when: The issue was closed as not planned or as a duplicate.
  stages:
    triage:
      worker: task-worker
      prompt: Research and assess the scope of the incoming request.
      to: spec
    spec:
      worker: task-worker
      prompt:
        file: stages/spec.md
      to: implement
    implement:
      worker: task-worker
      prompt: Implement the change and open a pull request.
      to: end
```

An inline nested scope can declare its own `closesOn`; there it completes the scope and the parent continues with the scope stage's `to`.

## Use Warp hosted shared factory components

You can extend another factory blueprint with shared factory components.

When using [Warp Factories](https://docs.warp.dev/factories/) as your runtime, Warp provides shared blueprints you can extend either as your entire workflow (`blueprint: { extends: warp/core@^1 }`) or as an imported stage in your own blueprint. Learn more in [the shared factory components spec](../SPEC.md#41-shared-factory-components).

This example imports Warp's core blueprint into an `engineering` stage, tracking compatible updates to major version 1 (`^1`). As compatible releases ship, updates to that component, including its stages and default worker settings, are picked up without copying its definition:

```yaml
blueprint:
  worker: foreman
  start:
    to: engineering
  stages:
    engineering:
      extends: warp/core@^1
      workers:
        warp/core/task-worker: task-worker
      to: end
```

## Further reading

For guides on authoring stages, transitions, and gates as implemented within Warp Factories, see [Factory Blueprints](https://docs.warp.dev/factories/blueprints/) in the Warp documentation and the [Factory Blueprints announcement](https://www.warp.dev/blog/factory-blueprints-a-new-format-for-defining-software-factories-as-code).
