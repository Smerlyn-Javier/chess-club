# Chess Club
Trabaja en español. Conserva los datos originales de importación. Usa pnpm y TypeScript strict. Mantén los motores puros en src/modules y accede a PostgreSQL a través de servicios con el club derivado en servidor. Las conexiones Prisma de servidor pueden omitir RLS.
Antes de modificar una regla, reproduce el caso en Vitest. Para migraciones, crea una versión nueva y pruébala sobre PostgreSQL desechable. Usa DATABASE_URL y DIRECT_URL distintas en Vercel. Solicita autorización para cambios de infraestructura remota, operaciones destructivas o despliegues.
Consulta docs/implementation-status.md antes de declarar terminado un módulo. Nunca publiques secretos, archivos históricos ni datos personales de pruebas.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
