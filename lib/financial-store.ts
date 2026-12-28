import type Database from "better-sqlite3";
import baseline from "./financial-baseline.json";
import { ontarioDate, type Rules, type FinancialSnapshot } from "./financial";
import { payroll, publications } from "./cra";
import { calculateOntarioNetIncomeFromGross } from "./tax";

type DB = Database.Database;
type Row = { effective: string; payload: string; checked: string };
type Attempt = { attempted: string; failed: number };

export function setupRules(db: DB) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS financial_rules (
      id INTEGER PRIMARY KEY, effective TEXT NOT NULL,
      payload TEXT NOT NULL, checked TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS rules_date ON financial_rules(effective, id);
    CREATE TABLE IF NOT EXISTS financial_refresh (
      singleton INTEGER PRIMARY KEY CHECK(singleton = 1),
      attempted TEXT NOT NULL, failed INTEGER NOT NULL
    );
  `);
}

// Reject structural changes and unexpectedly large jumps for manual review.
export function validateRules(candidate: Rules, previous: Rules, stored = false) {
  function check(value: unknown, prior: unknown) {
    if (Array.isArray(prior)) {
      if (!Array.isArray(value) || value.length !== prior.length)
        throw Error("Unexpected table shape");
      prior.forEach((n, i) => check(value[i], n));
    } else if (
      typeof prior === "number" &&
      (typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < 0 ||
        (prior === 0 && value !== 0) ||
        (prior > 0 && value === 0) ||
        (!stored && Math.abs(value - prior) > prior * 0.25))
    ) {
      throw Error("Unexpected CRA value");
    }
  }
  for (const key of Object.keys(previous) as (keyof Rules)[]) check(candidate[key], previous[key]);
  if (
    !/^20\d\d-(01|07)-01$/.test(candidate.effective) ||
    !candidate.source.startsWith("https://www.canada.ca/en/revenue-agency/") ||
    candidate.bpaMin > candidate.bpaMax ||
    candidate.ympe >= candidate.yampe ||
    candidate.base <= candidate.first
  )
    throw Error("Invalid financial rules");
  for (const table of [candidate.federal, candidate.ontario, candidate.surtax, candidate.health]) {
    table.forEach(([start, rate, cap], i) => {
      if (
        rate <= 0 ||
        rate >= 1 ||
        (i &&
          (start <= table[i - 1][0] ||
            (cap !== undefined && cap <= table[i - 1][2]) ||
            (table !== candidate.health && rate <= table[i - 1][1])))
      )
        throw Error("Invalid tax band");
    });
  }
  if (stored) return;
  for (const gross of [0, 30000, 100000, 300000]) {
    const net = calculateOntarioNetIncomeFromGross(gross, candidate).annualNetIncome;
    const before = calculateOntarioNetIncomeFromGross(gross, previous).annualNetIncome;
    if (!Number.isFinite(net) || net > gross || Math.abs(net - before) > gross * 0.05)
      throw Error("Unexpected take-home pay");
  }
}

function select(db: DB, date: string) {
  const fallback = baseline.filter((r) => r.effective <= date).at(-1) ?? baseline[0];
  const rows = db
    .prepare(
      `SELECT effective, payload, checked FROM financial_rules
    WHERE effective BETWEEN ? AND ? ORDER BY effective DESC, id DESC`,
    )
    .iterate(fallback.effective, date) as Iterable<Row>;
  for (const row of rows) {
    try {
      const rules: Rules = JSON.parse(row.payload);
      if (rules.effective !== row.effective) continue;
      validateRules(rules, fallback, true);
      return { rules, checked: row.checked };
    } catch {
      /* A damaged revision must not hide a previous one. */
    }
  }
  return { rules: fallback, checked: null };
}

function lastAttempt(db: DB) {
  return db.prepare("SELECT * FROM financial_refresh").get() as Attempt | undefined;
}

export function snapshot(db: DB, today = ontarioDate()): FinancialSnapshot {
  const year = Number(today.slice(0, 4));
  const result = select(db, today);
  const active = result.rules.effective.slice(0, 4);
  const warning =
    Number(active) !== year
      ? year + " rules unavailable. Using " + active + " estimates. Retrying daily."
      : lastAttempt(db)?.failed
        ? "CRA update failed. Using saved estimates and retrying daily."
        : null;
  return { ...result, year, warning };
}

export function due(today: string, last?: Attempt) {
  if (!last || last.attempted.slice(0, 7) !== today.slice(0, 7)) return true;
  const month = today.slice(5, 7);
  if (last.failed || month === "12") return today !== last.attempted;
  return month === "11" && Date.parse(today) - Date.parse(last.attempted) >= 7 * 86400000;
}

export async function refresh(db: DB, today = ontarioDate(), fetchData = publications) {
  if (!due(today, lastAttempt(db))) return;
  const year = Number(today.slice(0, 4));
  let failed = true;
  try {
    const { documents, limits } = await fetchData();
    const pending = new Map<string, Rules>();
    // Parse January first so a new installation can also use a July supplement.
    for (const { source, html } of documents.sort((a, b) => a.source.localeCompare(b.source))) {
      const jan = year + "-01-01";
      const rules = payroll(html, source, limits, pending.get(jan) ?? select(db, jan).rules);
      const target = Number(rules.effective.slice(0, 4));
      if (target < year || target > year + 1 || pending.has(rules.effective))
        throw Error("Unexpected publication year or duplicate edition");
      const previous = pending.get(target + "-01-01") ?? select(db, rules.effective).rules;
      validateRules(rules, previous);
      pending.set(rules.effective, rules);
    }
    if (!pending.size) throw Error("No CRA editions");
    db.transaction(() => {
      for (const [effective, rules] of pending) {
        const payload = JSON.stringify(rules);
        const row = db
          .prepare(
            "SELECT id, payload FROM financial_rules WHERE effective=? ORDER BY id DESC LIMIT 1",
          )
          .get(effective) as { id: number; payload: string } | undefined;
        if (row?.payload === payload)
          db.prepare("UPDATE financial_rules SET checked=? WHERE id=?").run(today, row.id);
        else
          db.prepare("INSERT INTO financial_rules(effective,payload,checked) VALUES(?,?,?)").run(
            effective,
            payload,
            today,
          );
      }
    })();
    failed = !select(db, today).rules.effective.startsWith(String(year));
  } catch (error) {
    console.warn("CRA update deferred", error instanceof Error ? error.message : "unknown error");
  }
  db.prepare("INSERT OR REPLACE INTO financial_refresh VALUES(1,?,?)").run(today, Number(failed));
}
