"use client";
import { useEffect } from "react";
import { useAppearance } from "./ThemeToggle";
export default function RegisterWorker() {
  useAppearance();
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .catch((error) => console.warn("Offline page unavailable", error));
    }
  }, []);
  return null;
}
