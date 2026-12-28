import test from "node:test";
import assert from "node:assert/strict";
import { expenseRows, matchesPlan, saveQueue } from "../lib/editor.ts";

test("save requests must identify the active plan", () => {
  assert.ok(matchesPlan({ planId: 2 }, 2));
  for (const payload of [null, {}, { planId: 1 }, { planId: "2" }])
    assert.equal(matchesPlan(payload, 2), false);
});
test("editing sorted duplicate rows retains original indexes", () => {
  const items = [10, 500, 500, 30].map((amount) => ({
    name: "Food",
    amount,
    frequency: "monthly",
  }));
  const rows = expenseRows(items);
  assert.deepEqual(
    rows.map((row) => row.index),
    [1, 2, 3, 0],
  );
  items[rows[1].index].amount = 5;
  assert.deepEqual(
    items.map((row) => row.amount),
    [10, 500, 5, 30],
  );
  assert.deepEqual(expenseRows([{ name: "Expense", frequency: "monthly", amount: 0 }]), []);
});
test("coalesces pending edits without overlapping requests", async () => {
  const calls = [];
  const gate = Promise.withResolvers();
  const queue = saveQueue(async (value) => {
    calls.push(value);
    await gate.promise;
  });
  queue.enqueue(1);
  const saving = queue.flush();
  queue.enqueue(2);
  queue.enqueue(3);
  assert.equal(queue.flush(), saving);
  assert.deepEqual(calls, [1]);
  gate.resolve();
  await saving;
  assert.deepEqual(calls, [1, 3]);
  assert.equal(queue.dirty(), false);
});
test("failed saves retain the latest snapshot for retry", async () => {
  const calls = [];
  const queue = saveQueue(async (value) => {
    calls.push(value);
    if (calls.length === 1) throw Error("offline");
  });
  queue.enqueue(1);
  const saving = queue.flush();
  queue.enqueue(2);
  await assert.rejects(saving);
  assert.equal(queue.dirty(), true);
  await queue.flush();
  assert.deepEqual(calls, [1, 2]);
  assert.equal(queue.dirty(), false);
});
