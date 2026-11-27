import { hasTrustedOrigin } from "@/lib/auth/origin";
import { currentUser } from "@/lib/auth";
import { ZodError } from "zod";
import { ServiceError } from "@/modules/persistence/access";
import { updateClub } from "./administration";
export function patch(resource: "settings" | "members") {
  return async (req: Request) => {
    const fail = (message: string, status: number) =>
      Response.json({ error: { message } }, { status });
    if (!hasTrustedOrigin(req)) return fail("Origen inválido.", 403);
    try {
      const user = await currentUser();
      if (!user) return fail("Inicia sesión.", 401);
      return Response.json({
        data: await updateClub(user.id, resource, await req.json()),
      });
    } catch (e) {
      if (e instanceof ServiceError) return fail(e.message, e.status);
      if (e instanceof ZodError || e instanceof SyntaxError)
        return fail("Datos inválidos.", 422);
      return fail("Servicio no disponible.", 503);
    }
  };
}
