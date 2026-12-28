import assert from "node:assert/strict";
import test from "node:test";
import Database from "better-sqlite3";
import baseline from "../lib/financial-baseline.json" with { type: "json" };
import { calculateOntarioNetIncomeFromGross as net, healthPremium } from "../lib/tax.ts";
import { due, setupRules, snapshot, refresh, validateRules } from "../lib/financial-store.ts";
import { ontarioDate } from "../lib/financial.ts";
import { investments } from "../lib/cra.ts";
import { DEFAULT_STATE } from "../lib/budget-state.ts";

const [current, next] = baseline;
test("T4127 annual employment estimates include enhanced CPP deductions and base credits", () => {
  assert.equal(net(0, current).annualNetIncome, 0);
  const result = net(100000, current);
  assert.equal(result.cppContribution, 4230.45 + 416);
  assert.equal(result.taxableIncome, 98873);
  assert.equal(result.eiPremium, 1123.07);
  // First two federal bands and the employment, BPA, EI and base CPP credits.
  assert.equal(result.federalTax, 13301.6);
  assert.equal(result.provincialTax, 6722.75);
  assert.equal(result.annualNetIncome, 74206.13);
  assert.equal(net(300000, current).federalTax, 69667.99);
  assert.equal(net(300000, current).provincialTax, 44425.69);
  assert.equal(net(100000, next).cppContribution, 4637);
  assert.equal(net(100000, next).annualNetIncome, 74436.53);
});
test("Ontario reduction excludes health premium and the final premium ramps gradually", () => {
  assert.equal(net(21000, current).provincialTax, 118.87);
  for (const [income, expected] of [
    [20000, 0],
    [25000, 300],
    [38500, 450],
    [48600, 600],
    [72600, 750],
    [200000, 750],
    [200300, 825],
    [200600, 900],
    [500000, 900],
  ])
    assert.equal(healthPremium(income, current), expected);
});
test("Toronto rollover, overdue checks and retry cadence", () => {
  const db = new Database(":memory:");
  setupRules(db);
  assert.equal(snapshot(db, ontarioDate(new Date("2027-01-01T04:59:59Z"))).rules.tfsa, 7000);
  assert.equal(snapshot(db, ontarioDate(new Date("2027-01-01T05:00:00Z"))).rules.tfsa, 7500);
  assert.match(snapshot(db, "2028-01-01").warning, /2027 estimates/);
  assert.ok(due("2027-01-01", { attempted: "2026-12-31" }));
  assert.ok(!due("2027-03-31", { attempted: "2027-03-01" }));
  assert.ok(due("2027-03-02", { attempted: "2027-03-01", failed: 1 }));
  assert.ok(due("2027-11-08", { attempted: "2027-11-01" }));
  assert.ok(due("2027-12-02", { attempted: "2027-12-01" }));
  db.close();
});

const table = (rows) =>
  "<table>" +
  rows.map((row) => "<tr><td>" + row.split("|").join("</td><td>") + "</td></tr>").join("") +
  "</table>";
const limits = investments(
  table([
    "Year|RRSP dollar limit|YMPE|YAMPE",
    "2027|$35,390|$76,700|$87,400",
    "Year|TFSA dollar limit",
    "2027|$7,500",
  ]),
  "Participation room in the year you open your first FHSA is $8,000.",
  "18% of your earned income in the previous year",
);
const bands = table([
  "Federal|A|0|60,044|120,088|186,157|265,203",
  "R|0.14|0.205|0.26|0.29|0.33",
  "ON|A|0|55,023|110,049|150,000|220,000",
  "V|0.0505|0.0915|0.1116|0.1216|0.1316",
  "|||||CEA|S2",
  "Federal|BPAF||||1,540",
  "ON|13,261|||||306",
  "5,940|0.20",
  "7,603|0.36",
]);
const january =
  "<h1>Payroll Deductions Formulas Effective January 1, 2027</h1>" +
  bands +
  table([
    "CPP (Canada except QC)|76700|3500|73200|0.0575|4209",
    "CPP (Canada except QC)|76700|0.0475|3477",
    "CPP (Canada except QC)|76700|0.01|732",
    "CPP (Canada except QC)|76700|87400|10700|0.04|428",
    "Canada except QC|70800|0.0164||1161.12",
  ]) +
  "<p>Where NI* ≤ $186,157, BPAF = $16,879</p><p>Where NI* ≥ $265,203, BPAF = $15,214</p>" +
  "<p>V2 = Where</p>" +
  next.health
    .map(
      ([start, rate, cap]) =>
        "<p>Band</p><p>(i) $" + cap + "</p><p>(ii) " + rate + " × (A – $" + start + ")</p>",
    )
    .join("");
const feed = (html) => async () => ({ limits, documents: [{ source: next.source, html }] });

test("a future year with no bundled data can activate entirely from SQLite", async () => {
  const db = new Database(":memory:");
  setupRules(db);
  const future = async () => ({
    documents: [{ source: next.source, html: january.replace("2027", "2028") }],
    limits: (year) => {
      assert.equal(year, "2028");
      return { ...limits("2027"), tfsa: 8000 };
    },
  });
  await refresh(db, "2027-12-15", future);
  assert.equal(snapshot(db, "2027-12-31").rules.tfsa, 7500);
  const active = snapshot(db, "2028-01-01");
  assert.equal(active.warning, null);
  assert.equal(active.rules.tfsa, 8000);
  assert.equal(active.rules.effective, "2028-01-01");
  db.close();
});

test("validated imports activate on schedule, retain revisions and survive failed checks", async () => {
  const db = new Database(":memory:");
  setupRules(db);
  await refresh(db, "2026-12-28", feed(january));
  assert.equal(snapshot(db, "2026-12-28").rules.tfsa, 7000);
  assert.deepEqual(snapshot(db, "2027-01-01").rules, next);
  assert.equal(snapshot(db, "2027-01-01").checked, "2026-12-28");
  await refresh(db, "2027-01-01", feed(january.replace("13,261", "13,300")));
  assert.equal(snapshot(db, "2027-01-02").rules.provincialBpa, 13300);
  await refresh(db, "2027-02-01", feed(january.replace("1161.12", "0")));
  assert.match(snapshot(db, "2027-02-02").warning, /failed/);
  assert.equal(snapshot(db, "2027-02-02").rules.provincialBpa, 13300);
  assert.equal(db.prepare("SELECT count(*) AS n FROM financial_rules").get().n, 2);
  const july =
    "<h1>Payroll Deductions Formulas Effective July1,2027</h1>" +
    bands.replace("13,261", "13,400") +
    "<p>No updates to Chapter 2</p><p>Option 1 – Tax formulas have not changed</p>" +
    "<p>Canada Pension Plan contributions have not changed</p><p>Employment insurance premiums have not changed</p>";
  await refresh(db, "2027-06-01", feed(july));
  assert.equal(snapshot(db, "2027-06-30").rules.provincialBpa, 13300);
  assert.equal(snapshot(db, "2027-07-01").rules.provincialBpa, 13400);
  assert.equal(snapshot(db, "2027-07-01").warning, null);
  assert.throws(() => validateRules({ ...next, tfsa: 75000 }, next));
  assert.throws(() => validateRules({ ...next, federal: [] }, next));
  db.close();
});

test("legacy plans migrate independently, survive edits and copy only selected room", async () => {
  process.env.DATABASE_PATH = ":memory:";
  const { getDb } = await import("../lib/db.ts");
  const { loadPlanState, savePlanState, createPlanForSession } = await import("../lib/plans.ts");
  const db = getDb();
  assert.equal(db.memory, true);
  db.exec(
    "INSERT INTO users VALUES(1,'owner','unused','now'); INSERT INTO plans VALUES(1,1,'A','now','now'),(2,1,'B','now','now')",
  );
  const legacy = structuredClone(DEFAULT_STATE);
  delete legacy.rrspIncomeByYear;
  delete legacy.roomByYear;
  legacy.rrspIncome2025 = 90500;
  legacy.yearlySalary = 110000;
  legacy.investments.tfsa = 300;
  legacy.frequencies.investments.tfsa = "bi-weekly";
  legacy.expenses = [{ name: "Rent", amount: 1500, frequency: "monthly" }];
  const insert = db.prepare("INSERT INTO plan_states VALUES(?,?,'now')");
  insert.run(1, JSON.stringify(legacy));
  const untouched = JSON.stringify({ ...legacy, rrspIncome2025: 50000 });
  insert.run(2, untouched);
  const a = loadPlanState(1);
  assert.deepEqual(a.rrspIncomeByYear, { 2025: 90500 });
  assert.deepEqual(loadPlanState(2).rrspIncomeByYear, { 2025: 50000 });
  a.rrspIncomeByYear[2026] = 100000;
  a.roomByYear[2027] = { rrsp: 0, tfsa: 10000 };
  savePlanState(1, a);
  savePlanState(1, legacy);
  assert.deepEqual(loadPlanState(1), a);
  createPlanForSession(1, 1, {
    copy: { income: { planId: 1 }, investments: { planId: 1, fields: ["rrsp"] } },
  });
  assert.deepEqual(loadPlanState(3).roomByYear, { 2027: { rrsp: 0 } });
  assert.deepEqual(loadPlanState(3).rrspIncomeByYear, a.rrspIncomeByYear);
  assert.equal(
    db.prepare("SELECT state_json FROM plan_states WHERE plan_id=2").get().state_json,
    untouched,
  );
  db.close();
});
