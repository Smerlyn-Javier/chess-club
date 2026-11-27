import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { login, recover } from "./actions";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const q = await searchParams;
  return (
    <main className="mx-auto max-w-md p-8">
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
        <Button className="rounded bg-emerald-900 text-white p-2">
          Iniciar sesión
        </Button>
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
    </main>
  );
}
