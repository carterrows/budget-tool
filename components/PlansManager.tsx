"use client";
import { useEffect, useState } from "react";
import { buckets, cad, fields, Icon, routes, Sheet, Shell } from "./ui";
import type { BudgetState } from "@/lib/types";

type Plan = { id: number; name: string; updatedAt: string };
type Plans = { plans: Plan[]; activePlanId: number; maxPlans: number };
type Section = "income" | "expenses" | "investments";
const sections: Section[] = ["income", "expenses", "investments"];
async function request<T>(path = "", method = "GET", body?: unknown): Promise<T> {
  const response = await fetch("/api/plans" + path, {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.status === 401) location.replace("/");
  const payload = await response.json();
  if (!response.ok) throw Error(payload.error || "Please try again.");
  return payload;
}
function message(e: unknown) {
  return e instanceof Error ? e.message : "Check your connection.";
}

function Create({ plans, close }: { plans: Plan[]; close: () => void }) {
  const [source, setSource] = useState({ income: 0, expenses: 0, investments: 0 });
  const [data, setData] = useState<Record<number, BudgetState>>({});
  const [expenses, setExpenses] = useState<number[]>([]);
  const [investments, setInvestments] = useState<typeof fields>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(false);
  async function choose(key: Section, id: number) {
    setBusy(true);
    setError("");
    try {
      let state = data[id];
      if (id && !state) {
        state = (await request<{ state: BudgetState }>("/" + id + "/state")).state;
        setData({ ...data, [id]: state });
      }
      if (key === "expenses") setExpenses(id ? state.expenses.map((_, i) => i) : []);
      if (key === "investments") setInvestments(id ? fields : []);
      setSource({ ...source, [key]: id });
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    if (!review) {
      setReview(true);
      return;
    }
    setBusy(true);
    try {
      const copy = {
        income: source.income ? { planId: source.income } : undefined,
        expenses: source.expenses
          ? { planId: source.expenses, expenseIndexes: expenses }
          : undefined,
        investments: source.investments
          ? { planId: source.investments, fields: investments }
          : undefined,
      };
      await request("", "POST", { copy });
      location.assign(routes.home);
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }
  return (
    <Sheet
      title={review ? "Review plan" : "New plan"}
      action={review ? "Create" : "Review"}
      close={() => {
        if (!Object.values(source).some(Boolean) || confirm("Discard this setup?")) close();
      }}
      submit={submit}
      busy={busy}
    >
      {error && <p role="alert">{error}</p>}
      <p>
        {review
          ? "Creating this plan will make it active."
          : "Start fresh or choose what to copy for each section."}
      </p>
      {sections.map((key) => {
        const id = source[key],
          state = data[id];
        return (
          <section key={key}>
            {review ? (
              <h3>
                {key[0].toUpperCase() + key.slice(1)} ·{" "}
                {plans.find((p) => p.id === id)?.name || "Start fresh"}
              </h3>
            ) : (
              <label className="source">
                {key}
                <select
                  value={id}
                  disabled={busy}
                  onChange={(e) => choose(key, Number(e.target.value))}
                >
                  <option value={0}>Start fresh</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {state && key === "income" && <small>{cad(state.yearlySalary)} annual salary</small>}
            {state &&
              key === "expenses" &&
              state.expenses.map((row, i) =>
                review && !expenses.includes(i) ? null : (
                  <label key={i} className="choice">
                    {!review && (
                      <input
                        type="checkbox"
                        checked={expenses.includes(i)}
                        onChange={(e) =>
                          setExpenses(
                            e.target.checked ? [...expenses, i] : expenses.filter((n) => n !== i),
                          )
                        }
                      />
                    )}
                    <span>
                      {row.name || "Expense"}
                      <small>
                        {cad(row.amount)} · {row.frequency}
                      </small>
                    </span>
                  </label>
                ),
              )}
            {state &&
              key === "investments" &&
              fields.map((field) =>
                review && !investments.includes(field) ? null : (
                  <label key={field} className="choice">
                    {!review && (
                      <input
                        type="checkbox"
                        checked={investments.includes(field)}
                        onChange={(e) =>
                          setInvestments(
                            e.target.checked
                              ? [...investments, field]
                              : investments.filter((n) => n !== field),
                          )
                        }
                      />
                    )}
                    <span>
                      {buckets[field]}
                      <small>
                        {cad(state.investments[field])} · {state.frequencies.investments[field]}
                      </small>
                    </span>
                  </label>
                ),
              )}
          </section>
        );
      })}
      {review && (
        <button
          type="button"
          disabled={busy}
          className="secondary"
          onClick={() => setReview(false)}
        >
          Edit selection
        </button>
      )}
    </Sheet>
  );
}

export default function PlansManager({ username }: { username: string }) {
  const [data, set] = useState<Plans>();
  const [error, fail] = useState("");
  const [selected, select] = useState<Plan>();
  const [create, show] = useState(false);
  const [busy, wait] = useState(false);
  const [name, rename] = useState("");
  useEffect(() => {
    let live = true;
    function load() {
      request<Plans>()
        .then((value) => {
          if (live) set(value);
        })
        .catch((e) => {
          if (live) fail(message(e));
        });
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) location.reload();
    }
    load();
    window.addEventListener("pageshow", restore);
    return () => {
      live = false;
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  async function change(path: string, method: string, body?: unknown) {
    wait(true);
    fail("");
    try {
      const payload = await request<Plans>(path, method, body);
      if (method === "POST") {
        location.assign(routes.home);
        return;
      }
      set(payload);
      select(undefined);
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  if (!data)
    return (
      <div className="loading" role="status">
        {error ? (
          <>
            {error}
            <button className="primary" onClick={() => location.reload()}>
              Retry
            </button>
          </>
        ) : (
          "Loading plans…"
        )}
      </div>
    );
  const { plans, activePlanId, maxPlans } = data;
  return (
    <Shell username={username} plan="Budget" tab="plans" go={(tab) => location.assign(routes[tab])}>
      <h1 className="page-title">Plans</h1>
      <p>
        {plans.length} of {maxPlans} plans
      </p>
      {error && !selected && <p role="alert">{error}</p>}
      {plans.map((p) => (
        <div key={p.id} className="plan-row">
          <button disabled={busy} onClick={() => change("/switch", "POST", { planId: p.id })}>
            <span className="badge">
              <Icon name="plans" />
            </span>
            <span>
              {p.name}
              <small>
                Updated{" "}
                {new Date(p.updatedAt).toLocaleDateString("en-CA", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </small>
            </span>
            {p.id === activePlanId ? (
              <span className="active">
                <Icon name="check" />
                Active
              </span>
            ) : (
              <span className="accent">Switch</span>
            )}
          </button>
          <button
            aria-label={"Manage " + p.name}
            disabled={busy}
            onClick={() => {
              select(p);
              rename(p.name);
              fail("");
            }}
          >
            <Icon name="more" />
          </button>
        </div>
      ))}
      {plans.length < maxPlans ? (
        <button disabled={busy} className="primary" onClick={() => show(true)}>
          <Icon name="plus" />
          New plan
        </button>
      ) : (
        <p>Delete a plan to make space for a new one.</p>
      )}
      {create && <Create plans={plans} close={() => show(false)} />}
      {selected && (
        <Sheet
          title="Manage plan"
          close={() => {
            select(undefined);
            fail("");
          }}
          busy={busy}
          submit={() => change("/" + selected.id, "PATCH", { name })}
        >
          <label>
            Plan name
            <input maxLength={40} required value={name} onChange={(e) => rename(e.target.value)} />
          </label>
          {error && <p role="alert">{error}</p>}
          {plans.length > 1 ? (
            <button
              type="button"
              disabled={busy}
              className="secondary danger"
              onClick={() => {
                if (confirm("Permanently delete " + selected.name + " and its budget?"))
                  void change("/" + selected.id, "DELETE");
              }}
            >
              Delete plan
            </button>
          ) : (
            <small>You need at least one plan.</small>
          )}
        </Sheet>
      )}
    </Shell>
  );
}
