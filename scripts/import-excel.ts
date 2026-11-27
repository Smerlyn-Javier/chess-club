import { readFile, writeFile } from "node:fs/promises";
import { previewWorkbook } from "../src/modules/imports/workbook";
async function main() {
  const [
    file = "data/imports/Ajedrez Liga.xlsx",
    sheet,
    firstName,
    lastName,
    output,
  ] = process.argv.slice(2);
  const report = await previewWorkbook(
    await readFile(file),
    sheet && firstName && lastName ? { sheet, firstName, lastName } : undefined,
  );
  const json = JSON.stringify(report, null, 2);
  if (output) await writeFile(output, json, { flag: "wx" });
  else console.log(json);
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
