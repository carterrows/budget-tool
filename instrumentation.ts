declare global {
  var __financialTimer: NodeJS.Timeout | undefined;
}

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || global.__financialTimer) return;
  const { getDb } = await import("./lib/db");
  const { refresh } = await import("./lib/financial-store");
  const run = () =>
    void refresh(getDb()).catch((error) => console.warn("Financial refresh failed", error));
  global.__financialTimer = setInterval(run, 60 * 60 * 1000);
  global.__financialTimer.unref();
  run();
}
