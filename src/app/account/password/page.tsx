import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { currentUser } from "@/lib/auth";
import Link from "next/link";
import { redirect } from "next/navigation";
import { updatePassword } from "../../login/actions";

export default async function Password({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const q = await searchParams;

  return (
    <section className="panel stack mx-auto max-w-lg">
      <Link className="text-link" href="/account">Volver a mi cuenta</Link>
      <h1 className="text-3xl font-bold">Cambiar contraseña</h1>
      {q.error && <p role="alert">No se pudo actualizar la contraseña.</p>}
      <form className="grid gap-4" action={updatePassword}>
        <label>
          Nueva contraseña (mínimo 12 caracteres)
          <Input
            required
            minLength={12}
            maxLength={128}
            type="password"
            name="password"
            autoComplete="new-password"
          />
        </label>
        <Button>Guardar contraseña</Button>
      </form>
    </section>
  );
}
