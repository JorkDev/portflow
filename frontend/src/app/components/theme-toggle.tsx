"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";

export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    const current =
      document.documentElement.getAttribute("data-theme") === "dark"
        ? "dark"
        : "light";

    setTheme(current);
  }, []);

  function toggleTheme() {
    const root = document.documentElement;

    const next: Theme =
      root.getAttribute("data-theme") === "dark"
        ? "light"
        : "dark";

    root.setAttribute("data-theme", next);

    try {
      localStorage.setItem("portflow-theme", next);
    } catch {
      // Theme remains active for the current session.
    }

    setTheme(next);
  }

  return (
    <button
      type="button"
      className="icon-button theme-toggle"
      onClick={toggleTheme}
      aria-label={
        theme === "light"
          ? "Activar modo oscuro"
          : "Activar modo claro"
      }
      title={
        theme === "light"
          ? "Modo oscuro"
          : "Modo claro"
      }
    >
      {theme === "light"
        ? <Moon size={19} />
        : <Sun size={19} />}
    </button>
  );
}
