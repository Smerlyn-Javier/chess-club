import { Button } from "@/components/ui/button";
import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { adminMembership } from "@/lib/permissions/admin";
import { redirect } from "next/navigation";
import { logout } from "../login/actions";

export default async function Account({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const [q, member] = await Promise.all([searchParams, adminMembership(user.id)]);

  return (
    <section className="panel stack mx-auto max-w-lg">
      <h1 className="text-3xl font-bold">Mi cuenta</h1>
      <p>{user.email}</p>
      {q.saved && <p role="status">Contraseña actualizada.</p>}
      {member && (
        <Link className="text-link" href="/admin">
          Administración del club
        </Link>
      )}
      <Link className="text-link" href="/account/password">
        Cambiar contraseña
      </Link>
      <form action={logout}>
        <Button variant="outline">Cerrar sesión</Button>
      </form>
    </section>
  );
}
