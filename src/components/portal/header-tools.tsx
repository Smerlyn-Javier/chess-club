"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Moon, Search, UserRound, X } from "lucide-react";
const categories: Record<string, string> = {
  player: "Jugadores",
  tournament: "Torneos",
  season: "Temporadas",
  match: "Enfrentamientos",
  result: "Resultados",
};
type Hit = { name: string; url: string; type: string };
export function HeaderTools() {
  const dialog = useRef<HTMLDialogElement>(null);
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
        dialog.current?.showModal();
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
      <button
        aria-label="Buscar en el club"
        title="Buscar (Ctrl+K)"
        onClick={() => dialog.current?.showModal()}
      >
        <Search size={19} />
      </button>
      <button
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
      </button>
      <Link className="access" href="/admin">
        <UserRound size={15} /> Acceder
      </Link>
      <dialog ref={dialog}>
        <div className="between">
          <h2>Buscar en el club</h2>
          <button aria-label="Cerrar" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <input
          aria-label="Consulta"
          placeholder="Buscar jugadores y competiciones…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label="Categoría"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="">Todas las categorías</option>
          {Object.entries(categories).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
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
                          onClick={() => dialog.current?.close()}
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
      </dialog>
    </div>
  );
}
