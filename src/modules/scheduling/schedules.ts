import { ensure } from "../competition/types";
export interface Appointment {
  id: string;
  start: Date;
  end: Date;
  participants: readonly string[];
  arbiterId?: string | null;
  venueId?: string | null;
  cancelled?: boolean;
}
export function validateAppointment(
  proposed: Appointment,
  existing: readonly Appointment[],
) {
  ensure(
    Number.isFinite(+proposed.start) &&
      Number.isFinite(+proposed.end) &&
      proposed.start < proposed.end,
    "Horario de partida inválido",
  );
  ensure(
    !proposed.arbiterId || !proposed.participants.includes(proposed.arbiterId),
    "Un jugador no puede arbitrar su partida",
  );
  const occupied = new Set(
    [...proposed.participants, proposed.arbiterId].filter(Boolean),
  );
  for (const event of existing) {
    if (
      event.id === proposed.id ||
      event.cancelled ||
      event.end <= proposed.start ||
      proposed.end <= event.start
    )
      continue;
    ensure(
      !event.venueId || proposed.venueId !== event.venueId,
      "La mesa está ocupada",
    );
    ensure(
      ![...event.participants, event.arbiterId].some(
        (id) => id && occupied.has(id),
      ),
      "Conflicto de horario de jugador o árbitro",
    );
  }
}
export interface CalendarEvent {
  id: string;
  title: string;
  start: Date;
  end?: Date | null;
  location?: string;
}
function escapeText(value: string) {
  return value
    .replaceAll("\\", "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/[;,]/g, (char) => "\\" + char);
}
function fold(line: string) {
  // RFC 5545 limits each physical line to 75 octets, including continuation space.
  const lines: string[] = [];
  let current = "",
    bytes = 0;
  for (const c of line) {
    const size = Buffer.byteLength(c);
    if (bytes + size > 75) {
      lines.push(current);
      current = " ";
      bytes = 1;
    }
    current += c;
    bytes += size;
  }
  lines.push(current);
  return lines.join("\r\n");
}
export function iCalendar(events: readonly CalendarEvent[], stamp: Date) {
  const utc = (date: Date) =>
    date
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Chess Club//Calendario//ES",
    "CALSCALE:GREGORIAN",
  ];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + escapeText(e.id) + "@chess-club",
      "DTSTAMP:" + utc(stamp),
      "DTSTART:" + utc(e.start),
    );
    if (e.end) lines.push("DTEND:" + utc(e.end));
    if (e.location) lines.push("LOCATION:" + escapeText(e.location));
    lines.push("SUMMARY:" + escapeText(e.title), "END:VEVENT");
  }
  return [...lines, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
