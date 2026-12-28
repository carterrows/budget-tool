"use client";
import { useEffect, useState } from "react";

const key = "budget-theme";
function preference() {
  try {
    return localStorage.getItem(key) || "system";
  } catch {
    return "system";
  }
}
function apply(mode: string) {
  const dark =
    mode === "dark" || (mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  const theme = dark ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? "#191311" : "#fcf8f4");
}
export function useAppearance() {
  useEffect(() => {
    const query = matchMedia("(prefers-color-scheme: dark)");
    function sync() {
      apply(preference());
    }
    sync();
    query.addEventListener("change", sync);
    window.addEventListener("storage", sync);
    return () => {
      query.removeEventListener("change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
}
export default function ThemeToggle() {
  const [mode, set] = useState("system");
  useEffect(() => {
    const sync = () => set(preference());
    const id = requestAnimationFrame(sync);
    window.addEventListener("storage", sync);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return (
    <fieldset>
      <legend>Appearance</legend>
      <div className="segments">
        {["system", "light", "dark"].map((value) => (
          <button
            type="button"
            key={value}
            aria-pressed={mode === value}
            onClick={() => {
              try {
                localStorage.setItem(key, value);
              } catch {}
              set(value);
              apply(value);
            }}
          >
            {value}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
