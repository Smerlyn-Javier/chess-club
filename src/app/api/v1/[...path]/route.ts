import { hasTrustedOrigin } from "@/lib/auth/origin";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { ZodError } from "zod";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/prisma";
import {
  readResource,
  writeResource,
  ServiceError,
} from "@/modules/persistence/service";
import { DomainError } from "@/modules/competition";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ path: string[] }> };
async function handle(req: NextRequest, ctx: Context) {
  try {
    const { path } = await ctx.params;
    if (req.method === "GET") {
      if (path.join("/") === "health") {
        if (!process.env.DATABASE_URL)
          throw new ServiceError(503, "Base de datos sin configurar");
        await db.$queryRaw`SELECT 1`;
        return NextResponse.json({ data: { status: "ok" } });
      }
      const user =
        req.nextUrl.searchParams.get("admin") === "1"
          ? await currentUser()
          : null;
      return NextResponse.json({
        data: await readResource(path, req.nextUrl.searchParams, user?.id),
      });
    }
    if (!hasTrustedOrigin(req, true))
      throw new ServiceError(403, "Origen no autorizado");
    const user = await currentUser();
    if (!user) throw new ServiceError(401, "Inicia sesión");
    const text = await req.text();
    if (text.length > 150000)
      throw new ServiceError(413, "Solicitud demasiado grande");
    const data = await writeResource(
      req.method,
      path,
      text ? JSON.parse(text) : {},
      user.id,
    );
    revalidatePath("/", "layout");
    return NextResponse.json(
      { data },
      { status: req.method === "POST" && path.length === 1 ? 201 : 200 },
    );
  } catch (e) {
    let status = 500,
      message = "Error interno";
    if (e instanceof ServiceError) {
      status = e.status;
      message = e.message;
    } else if (
      e instanceof ZodError ||
      e instanceof DomainError ||
      e instanceof SyntaxError
    ) {
      status = 422;
      message =
        e instanceof ZodError
          ? e.issues.map((i) => i.message).join(", ")
          : e.message;
    } else if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === "P2025") {
        status = 404;
        message = "Registro desconocido";
      }
      if (["P2002", "P2003", "P2004", "P2034"].includes(e.code)) {
        status = 409;
        message = "Conflicto con registros existentes";
      }
    }
    if (status >= 500)
      console.error(
        JSON.stringify({
          event: "api.error",
          path: req.nextUrl.pathname,
          status,
        }),
      );
    return NextResponse.json({ error: { message } }, { status });
  }
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
