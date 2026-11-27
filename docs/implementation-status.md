# Estado de implementación

La aplicación arranca con Next.js y Prisma 7 en un monolito modular. La base de datos determina la información publicada. El portal muestra estados vacíos hasta que existan datos del club. El seed crea el club Caribe Media y catálogos, sin resultados históricos.

| Área | Estado |
|---|---|
| Persistencia | PostgreSQL con ámbitos por club, claves compuestas, migraciones y RLS. Un slug de entorno selecciona el club activo. |
| Gestión | Jugadores, temporadas, torneos, miembros, roles, fotos y configuración. El mantenimiento de temporadas y la administración especializada de árbitros tienen cobertura parcial. |
| Competición | Round Robin, liga y eliminación directa. Vista previa y generación persistente. Eliminación directa admite cuadros de 2, 4, 8 y 16 participantes. |
| Resultados | Envío, confirmación, revisión registrada, validación PGN/FEN y actualización ELO. Las revisiones de torneos con un cuadro ya generado requieren tratamiento adicional. |
| Playoffs | Series, seeding, desempate adicional por API, campeón y tercer lugar configurable. Los cuadros se avanzan desde administración. La resolución manual y la configuración de siembra alternativa tienen cobertura parcial en la interfaz. |
| Portal | Inicio, jugadores, rankings, torneos, partidas, calendario e iCalendar, estadísticas, comparador y campeones. La cobertura de BI y reconocimientos es parcial. |
| Historial Excel | Importación del libro real mediante CLI, con validación e inserción idempotente de jugadores, liga, semifinales y series pendientes. La discrepancia de rating histórico está registrada para resolución. |
| Integraciones | Autenticación SSR con Supabase. SQL de configuración para fotos públicas y señales Realtime. Invitaciones requieren una clave de servidor. |
| Despliegue | Lockfile, automatización CI, health check y configuración Vercel. Producción requiere credenciales, aprovisionamiento y autorización. |

## Rutas

Portal público: /, /players, /players/[slug], /rankings, /tournaments, /tournaments/[slug] y pestañas /entries, /standings, /schedule, /results, /bracket, /statistics y /rules. También /matches, /matches/[id], /calendar, /statistics, /compare y /hall-of-fame.

Administración: /admin, /admin/players, /admin/players/new, /admin/players/[id], /admin/seasons, /admin/tournaments, /admin/tournaments/new, /admin/tournaments/[id] con /entries, /rounds, /pairings, /standings y /playoffs, más /admin/matches, /admin/matches/[id], /admin/games, /admin/results, /admin/calendar, /admin/arbiters, /admin/ratings, /admin/achievements, /admin/users, /admin/roles, /admin/settings y /admin/audit.

El contrato REST v1 está en public/openapi.json. Las cuatro migraciones versionadas contienen entidades de club, miembros, jugadores, temporadas, torneos, rondas, inscripciones, encuentros, partidas, ratings, revisiones, auditoría, lotes de importación, catálogos, cuota y búsqueda.

## Bloqueos

- Faltan DATABASE_URL y DIRECT_URL del Supabase suministrado, una cuenta administrativa vinculada y autorización para aplicar migraciones o desplegar. La clave pública sirve para las operaciones públicas de Supabase.
- El libro histórico se importó en PostgreSQL local y Supabase. Los registros del calendario que no coinciden con el historial y las diferencias de rating permanecen pendientes de conciliación.
- Storage, Realtime, correo y permisos específicos del proyecto Supabase remoto requieren verificación en un entorno autorizado.
- Quedan pendientes notificaciones, perfiles de cuenta más detallados, disponibilidad, reserva de mesas y ajustes completos de reglamento y cobertura ampliada de despliegue y accesibilidad.

## Verificación local

- Lint, TypeScript estricto y build de producción pasaron.
- PostgreSQL desechable recibió las cuatro migraciones y el seed.
- Vitest ejecutó 27 unitarias y 2 de integración. La primera integración cubrió 63 partidas, 21 rondas, 18 partidas por jugador, confirmación concurrente, corrección histórica y aislamiento entre clubes. La primera también verificó la asignación de árbitro, su ámbito de actuación y el rechazo de horarios solapados. La segunda cubrió eliminación directa, desempate adicional, tercer lugar, campeón y búsqueda por nombre con acento.
- El flujo de navegador usa Chromium en Docker y Supabase Auth en GoTrue local. Las operaciones de correo, Storage y Realtime del entorno remoto siguen pendientes.
- Playwright superó tres casos con PostgreSQL y Supabase Auth locales. Verificó la navegación pública, la liga de siete jugadores y tres vueltas hasta la final y la publicación del campeón, y la importación confirmada e idempotente de un XLSX sintético. Inicio, ranking, calendario y acceso se comprobaron a 390 px.
