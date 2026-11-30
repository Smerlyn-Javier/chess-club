import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormSelect } from "@/components/ui/form-select";
import { currentUser } from "@/lib/auth";
import { clubAdmin } from "@/lib/permissions/admin";
import { inviteClubMember } from "@/modules/clubs/administration";
import { ServiceError } from "@/modules/persistence/access";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import Link from "next/link";
async function invite(form: FormData) {
  "use server";
  const user = await currentUser();
  if (!user) redirect("/login");
  try {
    await inviteClubMember(user.id, {
      email: form.get("email"),
      role: form.get("role") ?? "VIEWER",
    });
  } catch (error) {
    if (error instanceof ServiceError || error instanceof ZodError)
      redirect("/admin/users/invite?failed=1");
    throw error;
  }
  redirect("/admin/users/invite?sent=1");
}
export default async function Invite({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const { member } = await clubAdmin();
  const isSuperAdmin = member.roles.includes("SUPER_ADMIN");
  const ready = Boolean(process.env.SUPABASE_SECRET_KEY && process.env.APP_ORIGIN);
  const q = await searchParams;
  return (
    <section className="panel stack">
      <Link className="text-link" href="/admin/users">Volver a miembros</Link>
      <h1>Crear cuenta por invitación</h1>
      <p>La persona recibirá un enlace para activar su cuenta y elegir su contraseña.</p>
      <form className="fields" action={invite}>
        <label>
          Correo electrónico
          <Input required name="email" type="email" />
        </label>
        {isSuperAdmin && (
          <label>
            Rol en el club
            <FormSelect
              name="role"
              label="Rol en el club"
              defaultValue="TOURNAMENT_MANAGER"
              choices={[
                { value: "TOURNAMENT_MANAGER", label: "Director de torneo" },
                { value: "VIEWER", label: "Espectador" },
              ]}
            />
          </label>
        )}
        {isSuperAdmin && <p>El director puede crear torneos, generar enfrentamientos y registrar, confirmar o corregir resultados.</p>}
        <Button disabled={!ready}>
          Enviar invitación
        </Button>
      </form>
      <p role="status">
        {!ready
          ? "Falta configurar Supabase o el origen de la aplicación."
          : q.sent
            ? "Invitación enviada."
            : q.failed
              ? "No se pudo enviar la invitación."
              : ""}
      </p>
    </section>
  );
}
