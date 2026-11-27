"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Moon, Search, UserRound } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormSelect } from "@/components/ui/form-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
const categories: Record<string, string> = {
  player: "Jugadores",
  tournament: "Torneos",
  season: "Temporadas",
  match: "Enfrentamientos",
  result: "Resultados",
};
type Hit = { name: string; url: string; type: string };
export function HeaderTools() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Hit[]>([]);
  const [category, setCategory] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    document.documentElement.dataset.theme =
      localStorage.getItem("club-theme") ?? "light";
    const shortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      if (!query.trim()) {
        setResults([]);
        setMessage("");
        return;
      }
      try {
        const r = await fetch(
          "/api/v1/search?q=" +
            encodeURIComponent(query) +
            (category ? "&category=" + category : ""),
          {
            signal: controller.signal,
          },
        );
        if (!r.ok) throw Error();
        const { data } = await r.json();
        const items = Array.isArray(data) ? data : Object.values(data).flat();
        setResults(
          items.filter(
            (v): v is Hit =>
              !!v &&
              typeof v === "object" &&
              "url" in v &&
              "name" in v &&
              "type" in v,
          ),
        );
        setMessage("Sin coincidencias.");
      } catch {
        if (!controller.signal.aborted) {
          setResults([]);
          setMessage("Búsqueda no disponible.");
        }
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, category]);
  return (
    <div className="tools">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Buscar en el club"
        title="Buscar (Ctrl+K)"
        onClick={() => setOpen(true)}
      >
        <Search size={19} />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Cambiar tema"
        onClick={() => {
          const t =
            document.documentElement.dataset.theme === "dark"
              ? "light"
              : "dark";
          document.documentElement.dataset.theme = t;
          localStorage.setItem("club-theme", t);
        }}
      >
        <Moon size={18} />
      </Button>
      <Link className="access" href="/admin">
        <UserRound size={15} /> Acceder
      </Link>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Buscar en el club</DialogTitle>
            <DialogDescription>
              Busca jugadores, torneos y resultados.
            </DialogDescription>
          </DialogHeader>
          <Input
            aria-label="Consulta"
            placeholder="Buscar jugadores y competiciones…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <FormSelect
            label="Categoría"
            value={category}
            onValueChange={setCategory}
            choices={[
              { value: "", label: "Todas las categorías" },
              ...Object.entries(categories).map(([value, label]) => ({
                value,
                label,
              })),
            ]}
          />
          <div aria-live="polite">
            {results.length
              ? Object.entries(categories).map(([key, label]) => {
                  const group = results.filter((item) => item.type === key);
                  return (
                    group.length > 0 && (
                      <section key={key}>
                        <h3>{label}</h3>
                        {group.map((r, index) => (
                          <Link
                            className="row"
                            key={r.url + index}
                            href={r.url}
                            onClick={() => setOpen(false)}
                          >
                            {r.name}
                          </Link>
                        ))}
                      </section>
                    )
                  );
                })
              : message}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
