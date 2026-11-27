import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { logout, updatePassword } from "../login/actions";
export default async function Account({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const q = await searchParams;
  return (
    <main className="mx-auto max-w-lg p-8">
      <h1 className="text-3xl">Mi cuenta</h1>
      <p>{user.email}</p>
      <Link href="/admin">Administración del club</Link>
      <form className="grid gap-4 my-6" action={updatePassword}>
        <label>
          Nueva contraseña
          <Input
            required
            minLength={12}
            type="password"
            name="password"
            autoComplete="new-password"
          />
        </label>
        <Button>Guardar contraseña</Button>
      </form>
      {q.error && <p role="alert">No se pudo actualizar la contraseña.</p>}
      {q.saved && <p>Contraseña actualizada.</p>}
      <form action={logout}>
        <Button>Cerrar sesión</Button>
      </form>
    </main>
  );
}
