import { clubAdmin } from "@/lib/permissions/admin";
import { ImportForm } from "./upload";
export default async function Imports() {
  await clubAdmin();
  return (
    <section>
      <h1>Importación histórica</h1>
      <p>
        Selecciona una hoja y sus columnas para importar jugadores. Las demás
        hojas se conservan en el archivo original.
      </p>
      <ImportForm />
    </section>
  );
}
