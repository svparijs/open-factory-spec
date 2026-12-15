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

## Run stages side by side

Some work needs independent contributions before it can move on, such as a security review and a review by the team that owns the service. An edge with `stages` starts several stages at once, each as its own child run. An edge with `join` waits until every stage it lists has reached it, then continues once:

```yaml
blueprint:
  worker: foreman
  start:
    to: incident
  stages:
    incident:
      worker: incident-worker
      outputs: Incident summary and affected services.
      prompt: Open an incident and measure the impact of the leaked secret.
      to:
        - stages: [advise-security, advise-owner]
          when: The secret was exposed publicly.
        - stage: end
          when: The secret was never exposed.

    advise-security:
      worker: security-worker
      outputs: Recommended remediation.
      prompt: Advise whether to rotate the secret and rewrite history.
      to:
        - stage: decide
          join: [advise-security, advise-owner]

    advise-owner:
      worker: service-worker
      outputs: Impact on open branches and deployments.
      prompt: Advise on the impact of a history rewrite on the service.
      to:
        - stage: decide
          join: [advise-security, advise-owner]

    decide:
      worker: foreman
      inputs: Both recommendations.
      prompt: Weigh both recommendations and choose the remediation.
      to: end
```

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
