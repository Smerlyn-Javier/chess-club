import { hasTrustedOrigin } from "@/lib/auth/origin";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/prisma";
import {
  maxBytes,
  normalize,
  previewWorkbook,
} from "@/modules/imports/workbook";
const response = (data: unknown, status = 200) =>
  Response.json({ data }, { status });
const fail = (message: string, status: number) =>
  Response.json({ error: { message } }, { status });
async function access() {
  const user = await currentUser();
  if (!user) return;
  const club = await db.club.findUnique({
    where: { slug: process.env.CLUB_SLUG ?? "caribe-media" },
  });
  if (!club) return;
  const member = await db.clubMember.findFirst({
    where: {
      clubId: club.id,
      userId: user.id,
      active: true,
      roles: { hasSome: ["CLUB_ADMIN", "SUPER_ADMIN"] },
    },
  });
  if (member) return { club, user };
}
export async function GET() {
  const ctx = await access();
  if (!ctx) return fail("Se requiere administración del club.", 403);
  return response(
    await db.importJob.findMany({
      where: { clubId: ctx.club.id },
      take: 50,
      orderBy: { createdAt: "desc" },
      select: { id: true, fileHash: true, status: true, createdAt: true },
    }),
  );
}
export async function POST(req: Request) {
  if (!hasTrustedOrigin(req)) return fail("Origen inválido.", 403);
  const ctx = await access();
  if (!ctx) return fail("Se requiere administración del club.", 403);
  const length = Number(req.headers.get("content-length"));
  if (!length || length > maxBytes + 16384)
    return fail("Archivo demasiado grande o tamaño desconocido.", 413);
  const form = await req.formData(),
    file = form.get("file");
  if (!(file instanceof File) || file.size > maxBytes)
    return fail("Archivo inválido.", 422);
  const mapping = form.get("sheet")
    ? z
        .object({
          sheet: z.string(),
          firstName: z.string(),
          lastName: z.string(),
        })
        .safeParse(Object.fromEntries(form))
    : undefined;
  if (mapping && !mapping.success) return fail("Mapping incompleto.", 422);
  let report;
  try {
    report = await previewWorkbook(
      Buffer.from(await file.arrayBuffer()),
      mapping?.data,
    );
  } catch {
    return fail(
      "Libro inválido. Revisa el tamaño, las columnas y el formato XLSX.",
      422,
    );
  }
  if (form.get("confirm") !== "true") return response(report);
  if (
    form.get("fileHash") !== report.fileHash ||
    !report.rows.length ||
    report.rows.some((row) => row.errors.length)
  )
    return fail("Revisa la vista previa y corrige los errores.", 422);
  try {
    const job = await db.$transaction(
      async (tx) => {
        const clubId = ctx.club.id;
        const prior = await tx.importJob.findUnique({
          where: { clubId_fileHash: { clubId, fileHash: report.fileHash } },
        });
        if (prior) return prior;
        for (const row of report.rows) {
          const name = row.firstName + " " + row.lastName,
            slug = normalize(name)
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-|-$/g, "");
          if (!slug) throw Error("Nombre sin slug");
          await tx.player.create({
            data: {
              clubId,
              firstName: row.firstName,
              lastName: row.lastName,
              name,
              slug,
              initialRating: ctx.club.initialRating,
            },
          });
        }
        return tx.importJob.create({
          data: {
            clubId,
            fileHash: report.fileHash,
            report: JSON.parse(JSON.stringify(report)),
            createdBy: ctx.user.id,
            status: "IMPORTED",
          },
        });
      },
      { isolationLevel: "Serializable", timeout: 30000 },
    );
    return response(job);
  } catch {
    return fail(
      "La importación no se aplicó. Comprueba nombres existentes o reintenta.",
      409,
    );
  }
}
