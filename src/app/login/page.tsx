import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { currentUser } from "@/lib/auth";
import { signedInDestination } from "@/lib/permissions/admin";
import { redirect } from "next/navigation";
import { login, recover } from "./actions";
import { LoginButton } from "./login-button";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const [q, user] = await Promise.all([searchParams, currentUser()]);
  if (user && !q.error && !q.sent) {
    redirect(await signedInDestination(user.id));
  }
  return (
    <section className="panel stack mx-auto max-w-md">
      <h1 className="text-3xl font-bold">Acceso al club</h1>
      {q.error && (
        <p role="alert">Revisa los datos de acceso y vuelve a intentarlo.</p>
      )}
      {q.sent && (
        <p role="status">
          Si el correo está registrado, recibirás las instrucciones.
        </p>
      )}
      <form action={login} className="grid gap-4 my-6">
        <label>
          Correo electrónico
          <Input
            className="block border rounded p-2 w-full"
            type="email"
            autoComplete="username"
            name="email"
            required
          />
        </label>
        <label>
          Contraseña
          <Input
            className="block border rounded p-2 w-full"
            type="password"
            autoComplete="current-password"
            name="password"
            required
          />
        </label>
        <LoginButton />
      </form>
      <Collapsible>
        <CollapsibleTrigger asChild>
          <Button variant="outline">Recuperar contraseña</Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <form action={recover}>
            <label>
              Correo electrónico
              <Input required name="email" type="email" />
            </label>
            <Button>Enviar enlace</Button>
          </form>
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
}
