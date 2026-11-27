"use client";
import { useState } from "react";
import type { previewWorkbook } from "@/modules/imports/workbook";
type Report = Awaited<ReturnType<typeof previewWorkbook>>;
export function ImportForm() {
  const [file, setFile] = useState<File>(),
    [report, setReport] = useState<Report>(),
    [sheet, setSheet] = useState(""),
    [first, setFirst] = useState(""),
    [last, setLast] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function send(action: "inspect" | "preview" | "confirm") {
    if (!file) return;
    setBusy(true);
    setMessage("");
    try {
      const data = new FormData();
      data.set("file", file);
      if (action !== "inspect") {
        data.set("sheet", sheet);
        data.set("firstName", first);
        data.set("lastName", last);
      }
      if (action === "confirm" && report) {
        data.set("confirm", "true");
        data.set("fileHash", report.fileHash);
      }
      const res = await fetch("/api/v1/imports", {
          method: "POST",
          body: data,
        }),
        body = await res.json();
      if (!res.ok)
        throw Error(body.error?.message ?? "No se pudo leer el libro.");
      if (action === "confirm") {
        setMessage("Importación registrada.");
        setReport(undefined);
        return;
      }
      setReport(body.data);
      if (action === "inspect") {
        setSheet(body.data.sheets[0]?.name ?? "");
        setFirst("");
        setLast("");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Error de conexión.");
    } finally {
      setBusy(false);
    }
  }
  const headers = report?.sheets.find((s) => s.name === sheet)?.headers ?? [];
  const current =
    report?.mapping?.sheet === sheet &&
    report?.mapping?.firstName === first &&
    report?.mapping?.lastName === last;
  return (
    <fieldset disabled={busy} className="panel grid gap-4">
      <label>
        Libro Excel
        <input
          type="file"
          accept=".xlsx"
          onChange={(e) => {
            setFile(e.target.files?.[0]);
            setReport(undefined);
          }}
        />
      </label>
      <button disabled={!file} onClick={() => send("inspect")}>
        Inspeccionar hojas
      </button>
      {report && (
        <>
          <label>
            Hoja
            <select value={sheet} onChange={(e) => setSheet(e.target.value)}>
              {report.sheets.map((s) => (
                <option key={s.name}>{s.name}</option>
              ))}
            </select>
          </label>
          {(["Nombre", "Apellido"] as const).map((label, i) => (
            <label key={label}>
              {label}
              <select
                value={i ? last : first}
                onChange={(e) => (i ? setLast : setFirst)(e.target.value)}
              >
                <option value="">Selecciona una columna</option>
                {headers.map((h, j) => (
                  <option key={j}>{h}</option>
                ))}
              </select>
            </label>
          ))}
          <button
            disabled={!first || !last || first === last}
            onClick={() => send("preview")}
          >
            Validar filas
          </button>
          {current && (
            <>
              <p>
                {report.rows.length} filas revisadas ·{" "}
                {report.rows.filter((r) => r.errors.length).length} con errores
              </p>
              <ul>
                {report.rows.slice(0, 25).map((r) => (
                  <li key={r.row}>
                    {r.row}. {r.firstName} {r.lastName} {r.errors.join(" ")}
                  </li>
                ))}
              </ul>
              <button
                onClick={() => {
                  const url = URL.createObjectURL(
                    new Blob([JSON.stringify(report, null, 2)], {
                      type: "application/json",
                    }),
                  );
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "informe-importacion.json";
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
              >
                Descargar reporte completo
              </button>
              <button
                disabled={
                  !report.rows.length ||
                  report.rows.some((r) => r.errors.length > 0)
                }
                onClick={() => send("confirm")}
              >
                Confirmar importación
              </button>
            </>
          )}
        </>
      )}
      <p role="status">{busy ? "Procesando libro…" : message}</p>
    </fieldset>
  );
}
