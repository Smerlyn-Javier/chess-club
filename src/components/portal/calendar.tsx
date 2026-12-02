"use client";
import { useState } from "react";
import { FormSelect } from "@/components/ui/form-select";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import Link from "next/link";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
} from "lucide-react";
export interface Event {
  id: string;
  match: string;
  white: string;
  black: string;
  tournament: string;
  status: string;
  mode: string;
  at: string;
}
const localDay = (d: Date) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Santo_Domingo",
  }).format(d);
function shifted(day: string, n: number) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function download(rows: Event[]) {
  const esc = (s: string) =>
    s
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/[,;]/g, (m) => "\\" + m);
  const stamp = (s: string) =>
    new Date(s)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d+Z/, "Z");
  const content =
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Caribe Media//Chess Club//ES",
      ...rows.flatMap((e) => [
        "BEGIN:VEVENT",
        "UID:" + e.id + "@chess-club",
        "DTSTAMP:" + stamp(new Date().toISOString()),
        "DTSTART:" + stamp(e.at),
        "SUMMARY:" + esc(e.white + " vs " + e.black),
        "DESCRIPTION:" + esc(e.tournament),
        "END:VEVENT",
      ]),
      "END:VCALENDAR",
    ].join("\r\n") + "\r\n";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: "text/calendar" }));
  a.download = "calendario.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function Calendar({ events }: { events: Event[] }) {
  const [view, setView] = useState("Agenda"),
    [day, setDay] = useState(() => localDay(new Date())),
    [player, setPlayer] = useState(""),
    [tournament, setTournament] = useState(""),
    [status, setStatus] = useState(""),
    [mode, setMode] = useState("");
  const rows = events
    .filter(
      (e) =>
        e.at &&
        (!player || e.white === player || e.black === player) &&
        (!tournament || e.tournament === tournament) &&
        (!status || e.status === status) &&
        (!mode || e.mode === mode),
    )
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const select = (
    title: string,
    values: string[],
    set: (v: string) => void,
  ) => (
    <label>
      {title}
      <FormSelect
        label={title}
        onValueChange={set}
        choices={[
          { value: "", label: "Todos" },
          ...[...new Set(values.filter(Boolean))].map((value) => ({
            value,
            label: value,
          })),
        ]}
      />
    </label>
  );
  const base = new Date(day + "T12:00:00Z");
  const monthStart = day.slice(0, 8) + "01";
  const start =
    view === "Mes" ? monthStart : shifted(day, -((base.getUTCDay() + 6) % 7));
  const days =
    view === "Mes"
      ? new Date(
          Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0),
        ).getUTCDate()
      : 7;
  const visible =
    view === "Agenda"
      ? rows
      : rows.filter(
          (e) =>
            localDay(new Date(e.at)) >= start &&
            localDay(new Date(e.at)) < shifted(start, days),
        );
  function move(step: number) {
    if (view === "Mes") {
      base.setUTCDate(1);
      base.setUTCMonth(base.getUTCMonth() + step);
      setDay(base.toISOString().slice(0, 10));
    } else setDay(shifted(day, 7 * step));
  }
  const eventLink = (e: Event) => (
    <Link className="row" key={e.id} href={"/matches/" + e.match}>
      <span>
        {e.white} · {e.black}
        <small style={{ display: "block" }}>{e.tournament}</small>
      </span>
      <time>
        {new Intl.DateTimeFormat("es-DO", {
          timeZone: "America/Santo_Domingo",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date(e.at))}
      </time>
    </Link>
  );
  return (
    <section className="panel stack">
      <div className="auto-grid">
        {select(
          "Jugador",
          events.flatMap((e) => [e.white, e.black]),
          setPlayer,
        )}
        {select(
          "Torneo",
          events.map((e) => e.tournament),
          setTournament,
        )}
        {select(
          "Estado",
          events.map((e) => e.status),
          setStatus,
        )}
        {select(
          "Modalidad",
          events.map((e) => e.mode),
          setMode,
        )}
      </div>
      <div className="between">
        <div className="tabs">
          {["Agenda", "Semana", "Mes"].map((v) => (
            <Button
              key={v}
              className={"btn " + (v === view ? "" : "outline")}
              onClick={() => setView(v)}
            >
              {v}
            </Button>
          ))}
        </div>
        <Button className="btn outline" onClick={() => download(visible)}>
          <Download size={15} /> iCalendar
        </Button>
      </div>
      {view !== "Agenda" && (
        <>
          <div className="between">
            <Button
              className="btn outline"
              aria-label="Anterior"
              onClick={() => move(-1)}
            >
              <ChevronLeft />
            </Button>
            <DateField
              label="Fecha de referencia"
              value={day}
              onValueChange={(value) => {
                if (
                  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
                  Number.isFinite(+new Date(value))
                )
                  setDay(value);
              }}
            />
            <Button
              className="btn outline"
              aria-label="Siguiente"
              onClick={() => move(1)}
            >
              <ChevronRight />
            </Button>
          </div>
          <div className="calendar-grid">
            {Array.from({ length: days }, (_, i) => {
              const d = shifted(start, i);
              return (
                <div key={d}>
                  <b>
                    {new Intl.DateTimeFormat("es-DO", {
                      weekday: "short",
                      day: "numeric",
                    }).format(new Date(d + "T12:00:00Z"))}
                  </b>
                  {visible
                    .filter((e) => localDay(new Date(e.at)) === d)
                    .map(eventLink)}
                </div>
              );
            })}
          </div>
        </>
      )}
      {view === "Agenda" &&
        (visible.length ? (
          visible.map(eventLink)
        ) : (
          <p className="empty">
            <CalendarDays />
            Sin partidas programadas.
          </p>
        ))}
    </section>
  );
}
