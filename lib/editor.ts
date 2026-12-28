import type { ExpenseItem } from "./types";

export function matchesPlan(payload: unknown, id: number): payload is { planId: number } {
  return !!payload && typeof payload === "object" && "planId" in payload && payload.planId === id;
}

export function expenseRows(items: ExpenseItem[]) {
  if (
    items.length === 1 &&
    items[0].name === "Expense" &&
    !items[0].amount &&
    items[0].frequency === "monthly"
  )
    return [];
  return items
    .map((item, index) => ({ ...item, index }))
    .sort((a, b) => b.amount - a.amount || a.index - b.index);
}

// Only one full snapshot may be in flight. A failed write leaves the newest snapshot pending.
export function saveQueue<T>(write: (snapshot: T) => Promise<void>) {
  let pending: { value: T } | undefined;
  let running: Promise<void> | undefined;
  async function drain() {
    try {
      while (pending) {
        const current = pending;
        await write(current.value);
        if (pending === current) pending = undefined;
      }
    } finally {
      running = undefined;
    }
  }
  return {
    dirty: () => !!pending,
    enqueue(value: T) {
      pending = { value };
    },
    flush() {
      return pending ? (running ??= drain()) : Promise.resolve();
    },
  };
}
