import { ontarioDate, type FinancialSnapshot } from "@/lib/financial";
import { useEffect, useRef, useState } from "react";
import { saveQueue } from "@/lib/editor";
import type { BudgetState } from "@/lib/types";

type Data = { financial: FinancialSnapshot; activePlan: { id: number; name: string }; state: BudgetState };
type Status = "idle" | "saving" | "saved" | "error" | "conflict" | "expired";
async function save({ activePlan, state }: Data) {
  const response = await fetch("/api/state", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ planId: activePlan.id, state }),
  });
  if (!response.ok) throw response.status;
}
export function useBudget() {
  const [data, setData] = useState<Data>();
  const [loadError, setLoadError] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [queue] = useState(() => saveQueue(save));
  const version = useRef(0);
  const editingRef = useRef(false);
  useEffect(() => {
    let live = true;
    async function refresh() {
      if (queue.dirty() || editingRef.current) return;
      const request = ++version.current;
      try {
        const response = await fetch("/api/state", { cache: "no-store" });
        if (response.status === 401) {
          location.replace("/");
          return;
        }
        if (!response.ok) throw Error();
        const payload = await response.json();
        if (live && request === version.current && !editingRef.current && !queue.dirty()) {
          setData(payload);
          setLoadError("");
          setStatus("idle");
        }
      } catch {
        if (live && request === version.current) setLoadError("Couldn’t refresh your budget.");
      }
    }
    function resume() {
      if (!document.hidden) void refresh();
    }
    function restore(e: PageTransitionEvent) {
      if (e.persisted) resume();
    }
    function leaving(e: BeforeUnloadEvent) {
      if (queue.dirty() || editingRef.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    void refresh();
    // Keep an open dashboard current across Toronto midnight without discarding edits.
    let day = ontarioDate();
    const timer = setInterval(() => {
      if (!document.hidden && day !== ontarioDate() && !editingRef.current && !queue.dirty()) {
        day = ontarioDate();
        void refresh();
      }
    }, 60000);
    window.addEventListener("pageshow", restore);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("beforeunload", leaving);
    return () => {
      clearInterval(timer);
      live = false;
      window.removeEventListener("pageshow", restore);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("beforeunload", leaving);
    };
  }, [queue]);
  async function flush() {
    if (!queue.dirty()) return true;
    setStatus("saving");
    try {
      await queue.flush();
      if (!queue.dirty()) setStatus("saved");
      return !queue.dirty();
    } catch (error) {
      setStatus(error === 409 ? "conflict" : error === 401 ? "expired" : "error");
      return false;
    }
  }
  function commit(state: BudgetState) {
    if (!data) return;
    version.current++;
    const next = { ...data, state };
    setData(next);
    setLoadError("");
    queue.enqueue(next);
    void flush();
  }
  return { data, loadError, status, commit, flush, editingRef };
}
