import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { previewWorkbook } from "../../src/modules/imports/workbook";
describe("importación", () => {
  it("conserva originales y detecta colisiones de nombres", async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("Miembros").addRows([
      ["Nombre", "Apellido"],
      [" José ", "Pérez"],
      ["JOSE", "Perez"],
    ]);
    const bytes = Buffer.from(await workbook.xlsx.writeBuffer());
    const mapping = {
      sheet: "Miembros",
      firstName: "Nombre",
      lastName: "Apellido",
    };
    const report = await previewWorkbook(bytes, mapping);
    expect(report.rows[0].original.Nombre).toBe(" José ");
    expect(report.rows[1].errors).toHaveLength(1);
    expect(await previewWorkbook(bytes, mapping)).toEqual(report);
  });
  it("rechaza archivos inválidos", async () => {
    await expect(previewWorkbook(Buffer.from("csv"))).rejects.toThrow();
  });
});
