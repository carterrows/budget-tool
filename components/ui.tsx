"use client";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import ThemeToggle from "./ThemeToggle";

const paths = {
  home: "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
  list: "M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21ZM9 8h6M9 12h4",
  plans: "m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5",
  account:
    "M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM6 18q6-8 12 0",
  down: "m6 9 6 6 6-6",
  right: "m9 6 6 6-6 6",
  plus: "M12 4v16M4 12h16",
  income: "M5 4v15h15M5 19 19 5",
  invest: "m3 17 6-6 4 4 8-9M14 6h7v7",
  chart: "M4 20v-7M12 20V4M20 20V9",
  check: "m4 12 5 5L20 6",
  more: "M5 12h.1m6.9 0h.1m6.9 0h.1",
};
export type IconName = keyof typeof paths;
export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={name === "more" ? 3 : 1.8}
    >
      <path d={paths[name]} />
    </svg>
  );
}
export const cad = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format;
export const buckets = {
  tfsa: "TFSA",
  fhsa: "FHSA",
  rrsp: "RRSP",
  emergencyFund: "Emergency fund",
};
export const fields = Object.keys(buckets) as (keyof typeof buckets)[];
export function Sheet({
  title,
  close,
  children,
  submit,
  action = "Done",
  busy = false,
  side = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  submit?: () => void;
  action?: string;
  busy?: boolean;
  side?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const view = window.visualViewport;
    function fit() {
      if (view) {
        dialog.style.setProperty("--height", view.height + "px");
        dialog.style.setProperty("--offset", view.offsetTop + "px");
      }
    }
    function resize() {
      fit();
      const field = document.activeElement;
      if (field instanceof HTMLInputElement && dialog.contains(field)) {
        field.scrollIntoView({ block: "nearest" });
      }
    }
    fit();
    view?.addEventListener("resize", resize);
    view?.addEventListener("scroll", fit);
    return () => {
      view?.removeEventListener("resize", resize);
      view?.removeEventListener("scroll", fit);
      dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="sheet-title"
      className={side ? "side" : ""}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) submit?.();
        }}
      >
        <header>
          <button type="button" disabled={busy} onClick={close}>
            {submit ? "Cancel" : "Close"}
          </button>
          <h2 id="sheet-title">{title}</h2>
          {submit ? (
            <button className="accent" disabled={busy}>
              {busy ? "…" : action}
            </button>
          ) : (
            <span />
          )}
        </header>
        <div className="sheet-body">{children}</div>
      </form>
    </dialog>
  );
}

export const routes = { home: "/budget", list: "/budget?view=expenses", plans: "/plans" };
export type Tab = keyof typeof routes;
export function Shell({
  username,
  plan,
  tab,
  go,
  children,
  flush,
}: {
  username: string;
  plan: string;
  tab: Tab;
  go: (tab: Tab) => void;
  children: ReactNode;
  flush?: () => Promise<boolean>;
}) {
  const [account, show] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function logout() {
    setBusy(true);
    try {
      if (flush && !(await flush())) {
        show(false);
        return;
      }
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw Error();
      location.replace("/");
    } catch {
      setError("Couldn’t sign out. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="shell">
      <header className="top">
        <button className="plan" disabled={tab === "plans"} onClick={() => go("plans")}>
          <span>{plan}</span>
          {tab !== "plans" && <Icon name="down" />}
        </button>
        <button aria-label="Account" className="avatar" onClick={() => show(true)}>
          <Icon name="account" />
        </button>
      </header>
      {children}
      <nav aria-label="Main">
        {(["home", "list", "plans"] as const).map((name, i) => (
          <button
            key={name}
            data-tab={name}
            aria-current={tab === name ? "page" : undefined}
            onClick={() => {
              if (tab !== name) go(name);
              else window.scrollTo(0, 0);
            }}
          >
            <Icon name={name} />
            {["Overview", "Expenses", "Plans"][i]}
          </button>
        ))}
      </nav>
      {account && (
        <Sheet title="Account" close={() => show(false)} busy={busy}>
          <h3>{username}</h3>
          <ThemeToggle />
          <details className="install">
            <summary>Add to Home Screen</summary>
            <p>
              In Safari on iPhone, tap Share, then Add to Home Screen. Enable Open as Web App if
              shown, then tap Add.
            </p>
          </details>
          {error && <p role="alert">{error}</p>}
          <button type="button" disabled={busy} className="secondary danger" onClick={logout}>
            Sign out
          </button>
        </Sheet>
      )}
    </div>
  );
}
