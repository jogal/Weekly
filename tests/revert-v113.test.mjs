import test from "node:test";
import assert from "node:assert/strict";
import { revertImport, fingerprint, BACKUP } from "../js/revert-v113.mjs";

const key = "example", date = "2025-01-01", TODO = "wt_todo_v1";
async function setup() {
  const added = { id: "plan_example_t0", name: "New", steps: [{ id: "s", name: "First" }] };
  const routine = { id: "plan_example_r0", name: "Daily" };
  const old = { id: "other", name: "Existing", createdOn: date, due: "2025-02-01", hint: "Text", steps: [{doneOn:date}] };
  const data = { planReceipts: { [key]: date }, tasks: [added, old], routines: [routine],
    rlog: {}, habitHints: { demo: "Note" }, taskConsolidations: { original: true } };
  const match = { receipt: await fingerprint(key,date),
    added: [await fingerprint(key,"added",added),await fingerprint(key,"added",routine)],
    fields: [await fingerprint(key,date,old.name,"due",old.due),await fingerprint(key,date,old.name,"hint",old.hint)],
    hints: [await fingerprint(key,"habit","demo","Note")] };
  const map = new Map([[TODO, JSON.stringify(data)]]);
  const storage = { getItem: k => map.get(k) ?? null, setItem: (k,v) => map.set(k,v) };
  return { storage, match, data, map };
}

test("revert backs up the original and restores only the specified blank fields once", async () => {
  const { storage, match, data, map } = await setup();
  const original = map.get(TODO);
  assert.equal(await revertImport(storage),false); // unrelated receipt
  assert.equal(map.has(BACKUP),false);
  assert.equal(await revertImport(storage,match),true);
  assert.equal(map.get(BACKUP),original);
  const { hint, ...existing } = data.tasks[1];
  assert.deepEqual(JSON.parse(map.get(TODO)), { tasks:[{...existing,due:null}], routines:[], rlog:{}, taskConsolidations:data.taskConsolidations });
  assert.equal(await revertImport(storage,match),false);
});

test("keep edited rows, checked steps, focus plans, logs and changed due dates",async () => {
  for (const edit of [
    ({data}) => { data.tasks[0].name = "Updated"; },
    ({data}) => { data.tasks[0].steps[0].doneOn = date; },
    ({map}) => map.set("wt_focus_plan_v1",'{"plan_example_t0":1}'),
  ]) {
    const state = await setup();
    const { storage, match, data, map } = state;
    edit(state);
    data.rlog[date] = {plan_example_r0:1};
    data.tasks[1].due = "2025-04-01";
    data.habitHints.demo = "Revised";
    map.set(TODO,JSON.stringify(data));
    assert.equal(await revertImport(storage,match),true);
    delete data.tasks[1].hint;
    delete data.planReceipts;
    assert.deepEqual(JSON.parse(map.get(TODO)),data);
  }
});

test("never overwrite conflicting backups or concurrent edits",async () => {
  const { storage, match, map } = await setup();
  const original = map.get(TODO);
  map.set(BACKUP,"earlier backup");
  await assert.rejects(revertImport(storage,match));
  assert.equal(map.get(TODO),original);
  assert.equal(map.get(BACKUP),"earlier backup");
  map.delete(BACKUP);
  const attempt = revertImport(storage,match);
  map.set(TODO,"newer edit");
  await assert.rejects(attempt);
  assert.equal(map.get(TODO),"newer edit");
  assert.equal(map.has(BACKUP),false);
});
