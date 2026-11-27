import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { clubAdmin } from "@/lib/permissions/admin";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/supabase/env";
import { db } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { z } from "zod";
async function invite(form: FormData) {
  "use server";
  const { club, user } = await clubAdmin();
  const email = z.email().parse(form.get("email"));
  const key = z.string().min(1).parse(process.env.SUPABASE_SECRET_KEY);
  const admin = createClient(publicEnv().url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: new URL("/account", z.url().parse(process.env.APP_ORIGIN)).href,
  });
  if (error || !data.user) redirect("/admin/users/invite?failed=1");
  await db.$transaction(async (tx) => {
    await tx.clubMember.upsert({
      where: { clubId_userId: { clubId: club.id, userId: data.user.id } },
      create: { clubId: club.id, userId: data.user.id, roles: ["VIEWER"] },
      update: {},
    });
    await tx.audit.create({
      data: {
        clubId: club.id,
        userId: user.id,
        action: "member.invited",
        entityId: data.user.id,
        details: {},
      },
    });
  });
  redirect("/admin/users/invite?sent=1");
}
export default async function Invite({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  await clubAdmin();
  const q = await searchParams;
  return (
    <section className="panel">
      <h1>Invitar miembro</h1>
      <p>El nuevo miembro recibe acceso de lectura al club.</p>
      <form action={invite}>
        <label>
          Correo electrónico
          <Input required name="email" type="email" />
        </label>
        <Button disabled={!process.env.SUPABASE_SECRET_KEY}>
          Enviar invitación
        </Button>
      </form>
      <p role="status">
        {!process.env.SUPABASE_SECRET_KEY
          ? "Falta configurar la clave de administración de Supabase."
          : q.sent
            ? "Invitación enviada."
            : q.failed
              ? "No se pudo enviar la invitación."
              : ""}
      </p>
    </section>
  );
}
