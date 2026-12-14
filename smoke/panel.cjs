const assert = require("node:assert/strict");
const { openPanel } = require("./open.cjs");

exports.run = async () => {
  const state = await openPanel();
  assert.equal(state.kind, "tests", JSON.stringify(state));
  assert.deepEqual(state.problems, []);
  assert.deepEqual(
    state.projects.map((project) => [project.name, project.classes.length]),
    [["NUnit.Sample", 4]],
  );
};
