# Caribe Media Chess Club
Portal en español para gestionar competiciones y consultar resultados y rating interno del club. Monolito Next.js con PostgreSQL, Prisma y autenticación SSR de Supabase.

## Desarrollo local
Requisitos: Node 24, pnpm 10.34.9, PostgreSQL 16 o superior y un proyecto Supabase Auth autorizado.

1. Ejecuta `pnpm install --frozen-lockfile`.
2. Copia `.env.example` a `.env.local`. Define `DATABASE_URL` y `DIRECT_URL` para tu base local. Configura `APP_ORIGIN` y conserva la clave pública y URL del proyecto que corresponda a ese entorno.
3. Ejecuta `pnpm db:generate`, `pnpm db:migrate:deploy` y `pnpm db:seed`.
4. Registra una cuenta en Supabase Auth. Un operador de confianza debe asociar el UUID a core.club_members con CLUB_ADMIN para el club inicial. Para inicializarlo localmente ejecuta `pnpm exec tsx --env-file=.env.local scripts/bootstrap-admin.ts UUID_VERIFICADO`.
5. Ejecuta `pnpm dev` y abre http://localhost:3000. La administración se encuentra en /admin.

## Verificación
Ejecuta lint, typecheck, test:unit, test:integration, test:e2e y build con pnpm. Usa una base desechable para integración. Consulta docs/deployment.md para Vercel y docs/implementation-status.md para el alcance verificado y sus limitaciones.

Para Playwright inicia la aplicación con PostgreSQL y Supabase de pruebas. Ejecuta `pnpm exec playwright install chromium`, define `E2E_BASE_URL` para la instancia iniciada, `E2E_ADMIN_EMAIL` y `E2E_ADMIN_PASSWORD` para un miembro administrador desechable y ejecuta `pnpm test:e2e`. El recorrido crea un torneo y confirma sus resultados en la base del entorno configurado.
