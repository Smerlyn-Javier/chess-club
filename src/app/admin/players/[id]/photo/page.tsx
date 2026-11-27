import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { clubAdmin } from "@/lib/permissions/admin";
import { serverClient } from "@/lib/supabase/server";
import { db } from "@/lib/prisma";
import { redirect, notFound } from "next/navigation";
import { z } from "zod";
import { randomUUID } from "node:crypto";
async function upload(id: string, form: FormData) {
  "use server";
  const { club, user } = await clubAdmin();
  const player = await db.player.findFirst({
    where: { id: z.uuid().parse(id), clubId: club.id },
  });
  if (!player) notFound();
  const file = form.get("photo"),
    base = "/admin/players/" + id + "/photo";
  if (!(file instanceof File) || file.size > 800000)
    redirect(base + "?error=1");
  const bytes = Buffer.from(await file.arrayBuffer());
  const ext = bytes
    .subarray(0, 8)
    .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    ? "png"
    : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
      ? "jpg"
      : null;
  if (!ext) redirect(base + "?error=1");
  const storage = (await serverClient()).storage.from("player-photos");
  const path = club.id + "/" + id + "/" + randomUUID() + "." + ext;
  const { error } = await storage.upload(path, bytes, {
    contentType: ext === "png" ? "image/png" : "image/jpeg",
    upsert: false,
  });
  if (error) redirect(base + "?error=1");
  await db.$transaction([
    db.player.update({
      where: { clubId_id: { clubId: club.id, id } },
      data: { photoUrl: storage.getPublicUrl(path).data.publicUrl },
    }),
    db.audit.create({
      data: {
        clubId: club.id,
        userId: user.id,
        action: "player.photo",
        entityId: id,
        details: { path },
      },
    }),
  ]);
  redirect("/admin/players/" + id);
}
export default async function Photo({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string>>;
}) {
  const { club } = await clubAdmin(),
    { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const player = await db.player.findFirst({ where: { id, clubId: club.id } });
  if (!player) notFound();
  return (
    <section className="panel">
      <h1>Fotografía de {player.name}</h1>
      <form action={upload.bind(null, id)}>
        <label>
          Foto pública en PNG o JPEG, hasta 800 KB
          <Input
            name="photo"
            type="file"
            required
            accept="image/jpeg,image/png"
          />
        </label>
        <Button>Guardar fotografía</Button>
      </form>
      {(await searchParams).error && (
        <p role="alert">
          Comprueba el formato, el tamaño y la configuración de Storage.
        </p>
      )}
    </section>
  );
}
