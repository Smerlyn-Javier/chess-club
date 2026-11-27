import ExcelJS from "exceljs";
import { createHash } from "node:crypto";
export const maxBytes = 4 * 1024 * 1024;
export const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
export type Mapping = { sheet: string; firstName: string; lastName: string };
export type Row = {
  sheet: string;
  row: number;
  original: Record<string, string>;
  firstName: string;
  lastName: string;
  errors: string[];
};
function checkArchive(bytes: Buffer) {
  if (
    bytes.length < 22 ||
    bytes.length > maxBytes ||
    bytes.readUInt32LE() !== 0x04034b50
  )
    throw Error("Se requiere un XLSX de hasta 4 MiB.");
  const end = bytes.lastIndexOf(Buffer.from([80, 75, 5, 6]));
  if (end < 0 || end + 22 > bytes.length)
    throw Error("Archivo ZIP incompleto.");
  const count = bytes.readUInt16LE(end + 10);
  let offset = bytes.readUInt32LE(end + 16),
    total = 0;
  if (count > 256) throw Error("Demasiados componentes en el libro.");
  for (let i = 0; i < count; i++) {
    if (offset + 46 > end || bytes.readUInt32LE(offset) !== 0x02014b50)
      throw Error("Índice ZIP inválido.");
    total += bytes.readUInt32LE(offset + 24);
    if (total > 24 * 1024 * 1024)
      throw Error("El contenido descomprimido supera 24 MiB.");
    offset +=
      46 +
      bytes.readUInt16LE(offset + 28) +
      bytes.readUInt16LE(offset + 30) +
      bytes.readUInt16LE(offset + 32);
  }
}
export async function previewWorkbook(bytes: Buffer, mapping?: Mapping) {
  checkArchive(bytes);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(
    bytes as unknown as Parameters<typeof workbook.xlsx.load>[0],
  );
  const fileHash = createHash("sha256").update(bytes).digest("hex");
  const sheets = workbook.worksheets.map((sheet) => ({
    name: sheet.name,
    rows: sheet.actualRowCount,
    headers: Array.from({ length: Math.min(sheet.columnCount, 100) }, (_, i) =>
      sheet
        .getRow(1)
        .getCell(i + 1)
        .text.trim(),
    ),
  }));
  const rows: Row[] = [];
  if (mapping) {
    const sheet = workbook.getWorksheet(mapping.sheet);
    const headers = sheets.find((s) => s.name === mapping.sheet)?.headers;
    if (
      !sheet ||
      !headers ||
      new Set(headers).size !== headers.length ||
      headers.includes("") ||
      sheet.columnCount > 100 ||
      !headers.includes(mapping.firstName) ||
      !headers.includes(mapping.lastName) ||
      mapping.firstName === mapping.lastName
    )
      throw Error("Selecciona columnas únicas de nombre y apellido.");
    if (sheet.rowCount > 5001) throw Error("El máximo es 5000 filas.");
    const seen = new Set<string>();
    sheet.eachRow((r, row) => {
      if (row === 1) return;
      const original = Object.fromEntries(
        headers.map((h, i) => [h, r.getCell(i + 1).text]),
      );
      const firstName = original[mapping.firstName].trim(),
        lastName = original[mapping.lastName].trim();
      const key = normalize(firstName + " " + lastName),
        errors: string[] = [];
      if (
        !firstName ||
        !lastName ||
        Math.max(firstName.length, lastName.length) > 100
      )
        errors.push("Nombre o apellido inválido.");
      if (seen.has(key)) errors.push("Nombre repetido. Requiere revisión.");
      seen.add(key);
      rows.push({
        sheet: sheet.name,
        row,
        original,
        firstName,
        lastName,
        errors,
      });
    });
  }
  return { fileHash, sheets, mapping, rows };
}
