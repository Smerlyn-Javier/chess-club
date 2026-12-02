"use client";

import { useEffect } from "react";
import { Moon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ThemeToggle() {
  useEffect(() => {
    document.documentElement.dataset.theme =
      localStorage.getItem("club-theme") ?? "light";
  }, []);

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Cambiar tema"
      onClick={() => {
        const theme =
          document.documentElement.dataset.theme === "dark" ? "light" : "dark";
        document.documentElement.dataset.theme = theme;
        localStorage.setItem("club-theme", theme);
      }}
    >
      <Moon size={18} />
    </Button>
  );
}
