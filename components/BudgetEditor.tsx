import type { FinancialSnapshot } from "@/lib/financial";
import { useState } from "react";
import {
  calculateTotals,
  MAX_BONUS_AMOUNT,
  MAX_BONUS_PERCENT,
  MAX_EXPENSE,
  MAX_INVESTMENT,
  MAX_ROOM,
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
  optional = false,
}: {
  label: string;
  value: number | undefined;
  max: number;
  change: (n: number, cleared: boolean) => void;
  percent?: boolean;
  optional?: boolean;
}) {
  const [raw, set] = useState(value || (optional && value === 0) ? value.toFixed(2) : "");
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
          placeholder={optional ? "Use estimate" : "0.00"}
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
            if (valid) change(Number(text), !text);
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

function Source({ financial }: { financial: FinancialSnapshot }) {
  const { rules, checked, warning } = financial;
  return (
    <small>
      <a href={rules.source} target="_blank" rel="noreferrer">
        CRA payroll rules
      </a>
      {" · Effective "}
      {rules.effective}
      {" · "}
      {checked ? "Checked " + checked : "Bundled data"}
      {warning && <span className="danger"> {warning}</span>}
    </small>
  );
}

function Tax({ state, financial }: { state: BudgetState; financial: FinancialSnapshot }) {
  const t = calculateOntarioNetIncomeFromInput(state, financial.rules);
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
      <summary>Ontario tax estimate · {financial.rules.effective.slice(0, 4)}</summary>
      <Source financial={financial} />
      {Object.entries(rows).map(([name, value]) => (
        <Stat key={name} name={name} value={cad(value)} />
      ))}
    </details>
  );
}

export default function BudgetEditor({
  financial,
  state,
  editor,
  close,
  save,
}: {
  state: BudgetState;
  financial: FinancialSnapshot;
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
  const { year, rules } = financial;
  const priorYear = year - 1;
  const rooms = draft.roomByYear[year] ?? {};
  const totals = calculateTotals(draft, rules);
  const limits = {
    tfsa: rules.tfsa,
    fhsa: rules.fhsa,
    rrsp: Math.min(rules.rrsp, (draft.rrspIncomeByYear[priorYear] ?? 0) * rules.rrspRate),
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
            <Tax financial={financial} state={draft} />
          </>
        )}
        {editor === "investments" && (
          <>
            <small>
              <a
                href="https://www.canada.ca/en/revenue-agency/services/tax/registered-plans-administrators/pspa/mp-rrsp-dpsp-tfsa-limits-ympe.html"
                target="_blank"
                rel="noreferrer"
              >
                CRA annual limits
              </a>
              {" · "}
              {financial.checked ? "Checked " + financial.checked : "Bundled data"}
              {financial.warning && <span className="danger"> {financial.warning}</span>}
            </small>
            {fields.map((key) => {
              const amount = draft.investments[key],
                frequency = draft.frequencies.investments[key],
                monthly = toMonthlyAmount(amount, frequency),
                personal = key === "emergencyFund" ? undefined : rooms[key],
                limit = personal ?? limits[key];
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
                      {year} {personal === undefined ? "estimate" : "personal room"} {cad(limit)}
                      {limit > 0 ? " · " + ((monthly * 1200) / limit).toFixed(1) + "% used" : ""}
                      {monthly * 12 > limit
                        ? personal === undefined
                          ? " · Above estimate"
                          : " · Above personal room"
                        : ""}
                    </small>
                  )}
                </div>
              );
            })}
            <Amount
              label={priorYear + " earned income for RRSP estimate"}
              max={MAX_YEARLY_SALARY}
              value={draft.rrspIncomeByYear[priorYear]}
              change={(income) =>
                update({ rrspIncomeByYear: { ...draft.rrspIncomeByYear, [priorYear]: income } })
              }
            />
            <small>
              RRSP estimate uses {Number((rules.rrspRate * 100).toFixed(2))}% of {priorYear} earned
              income up to {cad(rules.rrsp)}. Estimates exclude carryover, pension adjustments and
              prior contributions.
            </small>
            <details>
              <summary>Personal contribution room · {year}</summary>
              <small>
                Enter your total available room for the year before these planned contributions.
                Leave blank for estimates. Zero means no room.
              </small>
              {(["tfsa", "fhsa", "rrsp"] as const).map((key) => (
                <Amount
                  key={key}
                  label={buckets[key] + " personal room"}
                  optional
                  max={MAX_ROOM}
                  value={rooms[key]}
                  change={(value, cleared) =>
                    update({
                      roomByYear: {
                        ...draft.roomByYear,
                        [year]: { ...rooms, [key]: cleared ? undefined : value },
                      },
                    })
                  }
                />
              ))}
            </details>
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
