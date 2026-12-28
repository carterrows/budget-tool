"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { calculateTotals, toMonthlyAmount } from "@/lib/budget-state";
import { expenseRows } from "@/lib/editor";
import type { BudgetState } from "@/lib/types";
import BudgetEditor, { Stat, type Editor } from "./BudgetEditor";
import { Shell, Sheet, Icon, buckets, cad, fields, routes, type IconName, type Tab } from "./ui";
import { useBudget } from "./useBudget";

type Totals = ReturnType<typeof calculateTotals>;
const percent = (n: number, total: number) => (total ? ((n * 100) / total).toFixed(1) + "%" : "—");

function Allocation({ totals }: { totals: Totals }) {
  const {
    monthlyIncome: income,
    totalExpenses: expenses,
    totalInvestments: investments,
    leftover,
  } = totals;
  const amounts = [expenses, investments, Math.max(0, leftover)];
  const names = ["Expenses", "Investments", "Left over"];
  const total = Math.max(income, expenses + investments);
  return (
    <div className="allocation">
      <div className="strip" aria-hidden="true">
        {amounts.map((value, i) =>
          value > 0 ? <span className={"tone" + i} key={i} style={{ flex: value }} /> : null,
        )}
        {leftover < 0 && <i style={{ left: percent(income, total) }} />}
      </div>
      <div className="legend">
        {names.map((name, i) =>
          leftover < 0 && i === 2 ? null : (
            <div key={i}>
              <span>
                <i className={"tone" + i} />
                {name}
              </span>
              <b>{percent(amounts[i], income)}</b>
              <span className="sr-only">{cad(amounts[i])} per month</span>
            </div>
          ),
        )}
      </div>
      {leftover < 0 && (
        <small>Expenses and investments exceed take-home pay. The line marks your income.</small>
      )}
    </div>
  );
}

function Breakdown({
  totals: t,
  state,
  chart,
  close,
}: {
  state: BudgetState;
  totals: Totals;
  chart: boolean;
  close: () => void;
}) {
  const outflow = t.totalExpenses + t.totalInvestments;
  const items = expenseRows(state.expenses)
    .map((row) => ({ ...row, monthly: toMonthlyAmount(row.amount, row.frequency) }))
    .sort((a, b) => b.monthly - a.monthly);
  const rows = {
    "Take-home pay": t.monthlyIncome,
    Expenses: t.totalExpenses,
    Investments: t.totalInvestments,
    "Total outflow": outflow,
    "Left over": t.leftover,
  };
  return (
    <Sheet title={chart ? "Expense breakdown" : "Annual breakdown"} close={close}>
      {chart ? (
        <>
          <Stat name="Monthly total" value={cad(t.totalExpenses)} />
          {t.totalExpenses ? (
            items.map((row) => (
              <div key={row.index}>
                <Stat
                  name={row.name || "Expense"}
                  value={cad(row.monthly)}
                  hint={percent(row.monthly, t.totalExpenses)}
                />
                <div className="track">
                  <span style={{ width: percent(row.monthly, t.totalExpenses) }} />
                </div>
              </div>
            ))
          ) : (
            <p>Add an expense amount to see its share.</p>
          )}
        </>
      ) : (
        <>
          <section>
            <h3>12-month projection</h3>
            {Object.entries(rows).map(([name, value]) => (
              <Stat
                key={name}
                name={name}
                value={cad(value * 12)}
                hint={t.monthlyIncome ? percent(value, t.monthlyIncome) + " of pay" : undefined}
              />
            ))}
            <Stat
              name="Income coverage"
              hint="Take-home pay divided by outflow"
              value={
                outflow ? (t.monthlyIncome / outflow).toFixed(2) + "×" : t.monthlyIncome ? "∞" : "—"
              }
            />
          </section>
          <section>
            <h3>Annual investments</h3>
            {fields.map((key) => {
              const n = toMonthlyAmount(state.investments[key], state.frequencies.investments[key]);
              return (
                <Stat
                  key={key}
                  name={buckets[key]}
                  value={cad(n * 12)}
                  hint={
                    cad(n) +
                    "/mo" +
                    (t.monthlyIncome ? " · " + percent(n, t.monthlyIncome) + " of pay" : "")
                  }
                />
              );
            })}
          </section>
        </>
      )}
    </Sheet>
  );
}
function Row({
  icon,
  label,
  value,
  hint,
  onClick,
}: {
  icon?: IconName;
  label: string;
  value: number;
  hint?: string;
  onClick: () => void;
}) {
  return (
    <button className="row" onClick={onClick}>
      {icon && (
        <span className="badge">
          <Icon name={icon} />
        </span>
      )}
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <strong>{cad(value)}</strong>
      <Icon name="right" />
    </button>
  );
}

export default function BudgetApp({ username }: { username: string }) {
  const { data, status, loadError, flush, commit, editingRef } = useBudget();
  const list = useSearchParams().get("view") === "expenses";
  const [editor, setEditor] = useState<Editor | null>(null);
  const [details, setDetails] = useState(false);
  function edit(value: Editor | null) {
    editingRef.current = value !== null;
    setEditor(value);
  }
  async function go(tab: Tab) {
    if (tab === "plans") {
      if (await flush()) location.assign(routes.plans);
      return;
    }
    history.pushState(null, "", routes[tab]);
    window.scrollTo(0, 0);
  }
  if (!data)
    return (
      <div className="loading" role="status">
        {loadError ? (
          <>
            {loadError}
            <button className="primary" onClick={() => location.reload()}>
              Retry
            </button>
          </>
        ) : (
          "Loading budget…"
        )}
      </div>
    );
  const { state, activePlan, financial } = data;
  const t = calculateTotals(state, financial.rules);
  const items = expenseRows(state.expenses);
  const failed = ["error", "expired", "conflict"].includes(status);
  const balance = cad(list ? t.totalExpenses : Math.abs(t.leftover));
  const title = list
    ? "Monthly expenses"
    : t.leftover < 0
      ? "Over budget each month"
      : t.monthlyIncome && !t.leftover
        ? "Fully allocated"
        : "Left over each month";
  return (
    <Shell
      username={username}
      tab={list ? "list" : "home"}
      plan={activePlan.name}
      go={go}
      flush={flush}
    >
      {financial.warning && <div className="warning" role="status">{financial.warning}</div>}
      {failed ? (
        <div className="warning" role="alert">
          Unsaved.{" "}
          {status === "conflict"
            ? "The active plan changed."
            : status === "expired"
              ? "Your session expired."
              : "Check your connection."}{" "}
          Closing will lose your edits.
          <div>
            <button onClick={flush}>Retry</button>
            <button onClick={() => location.reload()}>Discard &amp; reload</button>
          </div>
        </div>
      ) : loadError ? (
        <p role="alert">
          {loadError} <button onClick={() => location.reload()}>Reload</button>
        </p>
      ) : (
        <span className="save" role="status">
          {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : ""}
        </span>
      )}
      <section className="hero">
        <h1>{title}</h1>
        <div
          className={`balance ${balance.length > 10 ? "long" : ""} ${!list && t.leftover < 0 ? "danger" : ""}`}
        >
          {balance}
        </div>
        {!list &&
          (t.monthlyIncome ? (
            <Allocation totals={t} />
          ) : (
            <button className="primary" onClick={() => edit("income")}>
              <Icon name="plus" />
              Set income
            </button>
          ))}
      </section>
      {list ? (
        <>
          <div className="tools">
            <button className="primary" onClick={() => edit("new")}>
              <Icon name="plus" />
              Add expense
            </button>
            <button className="secondary" onClick={() => setDetails(true)}>
              <Icon name="chart" />
              Breakdown
            </button>
          </div>
          <h2>
            Expenses <span className="count">{items.length}</span>
          </h2>
          {items.length ? (
            items.map((item) => (
              <Row
                key={item.index}
                label={item.name || "Expense"}
                value={item.amount}
                hint={
                  item.frequency === "monthly"
                    ? "Monthly"
                    : "Bi-weekly · " + cad(toMonthlyAmount(item.amount, item.frequency)) + "/mo"
                }
                onClick={() => edit(item.index)}
              />
            ))
          ) : (
            <p>No expenses yet. Add a recurring cost like rent or groceries.</p>
          )}
        </>
      ) : (
        <>
          <h2>Monthly budget</h2>
          <Row
            icon="income"
            label="Take-home pay"
            value={t.monthlyIncome}
            onClick={() => edit("income")}
          />
          <Row icon="list" label="Expenses" value={t.totalExpenses} onClick={() => go("list")} />
          <Row
            icon="invest"
            label="Investments"
            value={t.totalInvestments}
            onClick={() => edit("investments")}
          />
          <button className="annual" onClick={() => setDetails(true)}>
            <Icon name="chart" />
            View annual breakdown
            <Icon name="right" />
          </button>
        </>
      )}
      {editor !== null && (
        <BudgetEditor
          financial={financial}
          editor={editor}
          state={state}
          close={() => edit(null)}
          save={(next) => {
            edit(null);
            commit(next);
          }}
        />
      )}
      {details && <Breakdown totals={t} chart={list} state={state} close={() => setDetails(false)} />}
    </Shell>
  );
}
