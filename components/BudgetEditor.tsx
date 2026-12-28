import { useState } from "react";
import {
  calculateTotals,
  MAX_BONUS_AMOUNT,
  MAX_BONUS_PERCENT,
  MAX_EXPENSE,
  MAX_INVESTMENT,
  MAX_YEARLY_SALARY,
  sanitizeBudgetState,
  toMonthlyAmount,
} from "@/lib/budget-state";
import { calculateOntarioNetIncomeFromInput } from "@/lib/tax";
import type { BudgetFrequency, BudgetState } from "@/lib/types";
import { buckets, fields, cad, Sheet } from "./ui";
import { expenseRows } from "@/lib/editor";

export type Editor = "income" | "investments" | "new" | number;

function Amount({
  label,
  value,
  max,
  change,
  percent = false,
}: {
  label: string;
  value: number;
  max: number;
  change: (n: number) => void;
  percent?: boolean;
}) {
  const [raw, set] = useState(value ? value.toFixed(2) : "");
  const validAmount = (text: string) =>
    /^\d*\.?\d{0,2}$/.test(text) && text !== "." && Number(text) <= max;
  const invalid = !validAmount(raw);
  return (
    <label>
      {label}
      <span className="input">
        {percent ? "%" : "$"}
        <input
          inputMode="decimal"
          aria-label={label}
          placeholder="0.00"
          aria-invalid={invalid}
          value={raw}
          onFocus={(e) => e.target.select()}
          onBlur={() => {
            if (raw && !invalid) set(Number(raw).toFixed(2));
          }}
          onChange={(e) => {
            const text = e.target.value
              .trim()
              .replace(/^\$\s*/, "")
              .replace(/,(?=\d{3}(?:,|\.|$))/g, "")
              .replace(",", ".");
            set(text);
            const valid = validAmount(text);
            e.target.setCustomValidity(valid ? "" : "Enter a valid amount within the limit.");
            if (valid) change(Number(text));
          }}
        />
      </span>
      {invalid && (
        <small role="alert">
          Enter 0 to {percent ? max + "%" : cad(max)} with up to two decimals.
        </small>
      )}
    </label>
  );
}
function Frequency({
  label,
  value,
  change,
}: {
  label: string;
  value: BudgetFrequency;
  change: (v: BudgetFrequency) => void;
}) {
  return (
    <label>
      Frequency
      <select
        aria-label={label + " frequency"}
        value={value}
        onChange={(e) => change(e.target.value as BudgetFrequency)}
      >
        <option value="monthly">Monthly</option>
        <option value="bi-weekly">Bi-weekly</option>
      </select>
    </label>
  );
}

export function Stat({ name, value, hint }: { name: string; value: string; hint?: string }) {
  return (
    <div className="stat">
      <span>
        {name}
        {hint && <small>{hint}</small>}
      </span>
      <strong>{value}</strong>
    </div>
  );
}

function Tax({ state }: { state: BudgetState }) {
  const t = calculateOntarioNetIncomeFromInput(state);
  const rows = {
    "Annual salary": t.annualSalary,
    Bonus: t.annualBonus,
    "Gross income": t.annualGrossIncome,
    "Taxable income": t.taxableIncome,
    "Federal tax": t.federalTax,
    "Ontario tax": t.provincialTax,
    CPP: t.cppContribution,
    EI: t.eiPremium,
    "Total deductions": t.totalDeductions,
    "Annual take-home": t.annualNetIncome,
    "Monthly take-home": t.monthlyNetIncome,
  };
  return (
    <details>
      <summary>Ontario tax estimate · 2026</summary>
      {Object.entries(rows).map(([name, value]) => (
        <Stat key={name} name={name} value={cad(value)} />
      ))}
    </details>
  );
}

export default function BudgetEditor({
  state,
  editor,
  close,
  save,
}: {
  state: BudgetState;
  editor: Editor;
  close: () => void;
  save: (state: BudgetState) => void;
}) {
  const adding = editor === "new";
  const index = typeof editor === "number" ? editor : expenseRows(state.expenses).length;
  const expense = adding || typeof editor === "number";
  const [draft, set] = useState(() => {
    const copy = structuredClone(state);
    if (adding) copy.expenses[index] = { name: "", amount: 0, frequency: "monthly" };
    return copy;
  });
  const [dirty, mark] = useState(false);
  const item = draft.expenses[index];
  const totals = calculateTotals(draft);
  const limits = {
    tfsa: 7000,
    fhsa: 8000,
    rrsp: Math.min(33810, draft.rrspIncome2025 * 0.18),
    emergencyFund: null,
  };
  function update(change: Partial<BudgetState>) {
    mark(true);
    set({ ...draft, ...change });
  }
  function editItem(change: Partial<typeof item>) {
    update({
      expenses: draft.expenses.map((row, i) => (i === index ? { ...row, ...change } : row)),
    });
  }
  return (
    <Sheet
      title={
        adding
          ? "Add expense"
          : expense
            ? "Edit expense"
            : editor === "income"
              ? "Income"
              : "Investments"
      }
      side={expense}
      close={() => {
        if (!dirty || confirm("Discard your changes?")) close();
      }}
      submit={() => save(sanitizeBudgetState(draft))}
    >
      <div onChange={() => mark(true)} className="stack">
        {expense && (
          <>
            <label>
              Name
              <input
                required
                pattern=".*\S.*"
                maxLength={64}
                value={item.name}
                placeholder="e.g. Rent"
                onChange={(e) => editItem({ name: e.target.value })}
              />
            </label>
            <div className="pair">
              <Amount
                label="Amount"
                value={item.amount}
                max={MAX_EXPENSE}
                change={(amount) => editItem({ amount })}
              />
              <Frequency
                label="Expense"
                value={item.frequency}
                change={(frequency) => editItem({ frequency })}
              />
            </div>
            {item.frequency === "bi-weekly" && (
              <Stat
                name="Monthly equivalent"
                value={cad(toMonthlyAmount(item.amount, item.frequency))}
              />
            )}
          </>
        )}
        {editor === "income" && (
          <>
            <Amount
              label="Annual salary"
              max={MAX_YEARLY_SALARY}
              value={draft.yearlySalary}
              change={(yearlySalary) => update({ yearlySalary })}
            />
            <label>
              Bonus
              <select
                value={draft.bonusType}
                onChange={(e) =>
                  update({ bonusType: e.target.value as BudgetState["bonusType"], bonusValue: 0 })
                }
              >
                <option value="none">No bonus</option>
                <option value="amount">Fixed amount</option>
                <option value="percentage">Percentage of salary</option>
              </select>
            </label>
            {draft.bonusType !== "none" && (
              <Amount
                key={draft.bonusType}
                label="Annual bonus"
                percent={draft.bonusType === "percentage"}
                max={draft.bonusType === "percentage" ? MAX_BONUS_PERCENT : MAX_BONUS_AMOUNT}
                value={draft.bonusValue}
                change={(bonusValue) => update({ bonusValue })}
              />
            )}
            <Stat name="Monthly take-home" value={cad(totals.monthlyIncome)} />
            <Tax state={draft} />
          </>
        )}
        {editor === "investments" && (
          <>
            {fields.map((key) => {
              const amount = draft.investments[key],
                frequency = draft.frequencies.investments[key],
                monthly = toMonthlyAmount(amount, frequency),
                limit = limits[key];
              return (
                <div key={key}>
                  <div className="pair">
                    <Amount
                      label={buckets[key]}
                      max={MAX_INVESTMENT}
                      value={amount}
                      change={(n) => update({ investments: { ...draft.investments, [key]: n } })}
                    />
                    <Frequency
                      label={buckets[key]}
                      value={frequency}
                      change={(v) =>
                        update({
                          frequencies: {
                            investments: { ...draft.frequencies.investments, [key]: v },
                          },
                        })
                      }
                    />
                  </div>
                  <small>
                    {cad(monthly)}/mo · {cad(monthly * 12)}/yr
                  </small>
                  {limit !== null && (
                    <small className={monthly * 12 > limit ? "danger" : ""}>
                      2026 estimate {cad(limit)}
                      {limit > 0 ? " · " + ((monthly * 1200) / limit).toFixed(1) + "% used" : ""}
                      {monthly * 12 > limit ? " · Above estimate" : ""}
                    </small>
                  )}
                </div>
              );
            })}
            <Amount
              label="2025 income for RRSP estimate"
              max={MAX_YEARLY_SALARY}
              value={draft.rrspIncome2025}
              change={(rrspIncome2025) => update({ rrspIncome2025 })}
            />
            <small>
              RRSP estimate uses 18% of 2025 income up to {cad(33810)}. Check actual contribution
              room separately. Estimates exclude carryover and personal adjustments.
            </small>
            <Stat name="Monthly investments" value={cad(totals.totalInvestments)} />
          </>
        )}
        <Stat name="Left over each month" value={cad(totals.leftover)} />
        {typeof editor === "number" && (
          <button
            className="secondary danger"
            type="button"
            onClick={() => {
              if (confirm("Delete this expense?"))
                save(
                  sanitizeBudgetState({
                    ...state,
                    expenses: state.expenses.filter((_, i) => i !== editor),
                  }),
                );
            }}
          >
            Delete expense
          </button>
        )}
      </div>
    </Sheet>
  );
}
