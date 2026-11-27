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
          <input
            className="block border rounded p-2 w-full"
            type="email"
            autoComplete="username"
            name="email"
            required
          />
        </label>
        <label>
          Contraseña
          <input
            className="block border rounded p-2 w-full"
            type="password"
            autoComplete="current-password"
            name="password"
            required
          />
        </label>
        <button className="rounded bg-emerald-900 text-white p-2">
          Iniciar sesión
        </button>
      </form>
      <details>
        <summary>Recuperar contraseña</summary>
        <form action={recover}>
          <label>
            Correo electrónico
            <input required name="email" type="email" />
          </label>
          <button>Enviar enlace</button>
        </form>
      </details>
    </main>
  );
}
