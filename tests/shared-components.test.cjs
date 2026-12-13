const assert = require("node:assert/strict");
const { test } = require("node:test");
const Ajv2020 = require("ajv/dist/2020");
const commonSchema = require("../schemas/common.schema.json");
const factorySchema = require("../schemas/factory.schema.json");
const workerSchema = require("../schemas/worker.schema.json");

const ajv = new Ajv2020({ strictTypes: false });
ajv.addSchema(commonSchema, "common.schema.json");
const validateFactory = ajv.compile(factorySchema);
const validateWorker = ajv.compile(workerSchema);

function factory(blueprint) {
  return {
    schemaVersion: "0.1",
    name: "Test Factory",
    repositories: [],
    workerDefaults: { model: "auto" },
    blueprint,
  };
}

function inlineBlueprint(stage) {
  return {
    worker: "foreman",
    start: { to: "work" },
    stages: { work: stage },
  };
}

test("accepts a shared root blueprint and scoped customizations", () => {
  assert.equal(validateFactory(factory({
    extends: "warp/core@>=1.0.0 <2.0.0",
    params: { implement: { checks: { text: "" } } },
    staffing: { foreman: "local-foreman" },
    gateOverrides: { triage: { scoping: { when: "" }, legacy: null } },
  })), true, ajv.errorsText(validateFactory.errors));
});

test("accepts an imported scope with its own outgoing transition", () => {
  assert.equal(validateFactory(factory(inlineBlueprint({
    extends: "warp/core@^1",
    workers: { "warp/core/task-worker": "local-worker" },
    to: "end",
  }))), true, ajv.errorsText(validateFactory.errors));
});

test("still accepts a local nested scope and its leaf stage", () => {
  assert.equal(validateFactory(factory(inlineBlueprint({
    worker: "local",
    start: { to: "check" },
    stages: { check: { worker: "local", prompt: "Check.", to: "end" } },
    to: "end",
  }))), true, ajv.errorsText(validateFactory.errors));
});

test("rejects invalid blueprint extension shapes", () => {
  const cases = [
    ["shared root with an inline graph", { ...inlineBlueprint({}), extends: "warp/core@^1" }],
    ["shared scope without an exit", inlineBlueprint({ extends: "warp/core@latest" })],
    ["shared scope with a local prompt", inlineBlueprint({ extends: "warp/core@^1", prompt: "Work.", to: "end" })],
    ["worker reference used as a blueprint", { extends: "warp/core/task-worker@^1" }],
    ["blueprint reference missing its selector", { extends: "warp/core@" }],
    ["flat instead of stage-scoped params", { extends: "warp/core@^1", params: { checks: "always" } }],
    ["versioned worker replacement key", { extends: "warp/core@^1", workers: { "warp/core/task-worker@^1": "local" } }],
    ["inline scope with extension options", { ...inlineBlueprint({ worker: "local", prompt: "Work.", to: "end" }), staffing: {} }],
  ];
  for (const [name, blueprint] of cases) {
    assert.equal(validateFactory(factory(blueprint)), false, name);
  }
});

test("accepts a shared worker with prompt parameters and local settings", () => {
  assert.equal(validateWorker({
    extends: "warp/core/task-worker@1.0.0",
    model: "auto",
    params: { review: "always", additional_instructions: { text: "Run targeted tests." } },
  }), true, ajv.errorsText(validateWorker.errors));
});

test("rejects invalid shared worker shapes", () => {
  const cases = [
    ["blueprint reference used as a worker", { extends: "warp/core@^1" }],
    ["params without a shared worker", { params: { review: "always" } }],
    ["empty worker text parameter", { extends: "warp/core/task-worker@^1", params: { checks: { text: "" } } }],
  ];
  for (const [name, worker] of cases) {
    assert.equal(validateWorker(worker), false, name);
  }
});
