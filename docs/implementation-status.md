# Estado de implementación

La aplicación arranca con Next.js y Prisma 7 en un monolito modular. La base de datos determina la información publicada. El portal muestra estados vacíos hasta que existan datos del club. El seed crea el club Caribe Media y catálogos, sin resultados históricos.

| Área | Estado |
|---|---|
| Persistencia | PostgreSQL con ámbitos por club, claves compuestas, migraciones y RLS. Un slug de entorno selecciona el club activo. |
| Gestión | Jugadores, temporadas, torneos, miembros, roles, fotos y configuración. Los directores pueden editar torneos y asignar a un jugador activo como árbitro de otra partida. Los administradores pueden archivar torneos conservando sus resultados. El superadministrador puede invitar a un director de torneo. El mantenimiento de temporadas tiene cobertura parcial. |
| Competición | Round Robin, liga y eliminación directa. Vista previa y generación persistente. Eliminación directa admite cuadros de 2, 4, 8 y 16 participantes. |
| Resultados | Registro desde el enfrentamiento, confirmación, revisión registrada, validación PGN/FEN y actualización ELO. El director puede corregir resultados confirmados. Se rechazan las correcciones que invalidan un cuadro ya generado. |
| Playoffs | Series, seeding, desempate adicional por API, campeón y tercer lugar configurable. Los cuadros se avanzan desde administración. La resolución manual y la configuración de siembra alternativa tienen cobertura parcial en la interfaz. |
| Portal | Inicio, jugadores, rankings, torneos, partidas, calendario e iCalendar, estadísticas, comparador y campeones. La lista de próximos enfrentamientos incluye cruces con fecha por definir. La cobertura de BI y reconocimientos es parcial. |
| Historial Excel | Importación del libro real mediante CLI, con validación e inserción idempotente de jugadores, liga, semifinales y series pendientes. La discrepancia de rating histórico está registrada para resolución. |
| Integraciones | Autenticación SSR con Supabase. SQL de configuración para fotos públicas y señales Realtime. Las invitaciones y la consulta del correo de otros miembros usan SUPABASE_SECRET_KEY en el servidor. |
| Despliegue | Lockfile, automatización CI, health check y configuración Vercel. Producción requiere credenciales, aprovisionamiento y autorización. |

## Rutas

La portada del portal reúne la presentación del club y sus métricas en /. El portal incluye /players, /players/[slug], /rankings, /tournaments, /tournaments/[slug] y pestañas /entries, /standings, /schedule, /results, /bracket, /statistics y /rules. También /matches, /matches/[id], /calendar, /statistics, /compare y /hall-of-fame.

El botón Admin de la navegación pública lleva a /login si la sesión está cerrada. Tras autenticarse, las cuentas con permisos de gestión o arbitraje aterrizan en el Resumen (/admin) y las demás vuelven a /. El menú Mi cuenta permite cambiar la contraseña y cerrar sesión. Los enlaces de recuperación e invitación verificados abren /account/password, y la antigua ruta /account redirige al inicio con una sesión activa.

Administración: /admin, /admin/players, /admin/players/new, /admin/players/[id], /admin/seasons, /admin/tournaments, /admin/tournaments/new, /admin/tournaments/[id] con /entries, /rounds, /pairings, /standings y /playoffs, más /admin/matches, /admin/matches/[id], /admin/games, /admin/results, /admin/calendar, /admin/arbiters, /admin/ratings, /admin/achievements, /admin/users, /admin/roles, /admin/settings y /admin/audit.

Enfrentamientos, Partidas, Resultados, Calendario y el detalle de cada enfrentamiento usan tablas con acciones por fila: el resultado se registra o corrige en un panel lateral, la programación y el árbitro en un diálogo, y retirar un resultado o cancelar una partida exige confirmación con motivo. Las partidas se filtran por estado mediante pestañas y la paginación es común a todos los listados.

El contrato REST v1 está en public/openapi.json. Las migraciones versionadas contienen entidades de club, miembros, jugadores, temporadas, torneos, rondas, inscripciones, encuentros, partidas, ratings, revisiones, auditoría, lotes de importación, catálogos, cuota y búsqueda.

## Bloqueos

- Faltan DATABASE_URL y DIRECT_URL del Supabase suministrado, una cuenta administrativa vinculada y autorización para aplicar migraciones o desplegar. La clave pública sirve para las operaciones públicas de Supabase.
- El libro histórico se importó en PostgreSQL local y Supabase. Los registros del calendario que no coinciden con el historial y las diferencias de rating permanecen pendientes de conciliación.
- Storage, Realtime, correo y permisos específicos del proyecto Supabase remoto requieren verificación en un entorno autorizado.
- Quedan pendientes notificaciones, perfiles de cuenta más detallados, disponibilidad, reserva de mesas y ajustes completos de reglamento y cobertura ampliada de despliegue y accesibilidad.

## Verificación local

- La asignación de árbitros sin cuenta, la reprogramación, los próximos enfrentamientos y los permisos del director se probaron con PostgreSQL desechable. Chromium verificó el portal, la agenda, la invitación y la corrección de resultados con Supabase Auth simulado.

- Lint, TypeScript estricto y build de producción pasaron.
- PostgreSQL desechable recibió las cuatro migraciones y el seed.
- Vitest ejecutó 27 unitarias y 2 de integración. La primera integración cubrió 63 partidas, 21 rondas, 18 partidas por jugador, confirmación concurrente, corrección histórica y aislamiento entre clubes. La primera también verificó la asignación de árbitro, su ámbito de actuación y el rechazo de horarios solapados. La segunda cubrió eliminación directa, desempate adicional, tercer lugar, campeón y búsqueda por nombre con acento.
- El flujo de navegador usa Chromium en Docker y Supabase Auth en GoTrue local. Las operaciones de correo, Storage y Realtime del entorno remoto siguen pendientes.
- Playwright superó tres casos con PostgreSQL y Supabase Auth locales. Verificó la navegación pública, la liga de siete jugadores y tres vueltas hasta la final y la publicación del campeón, y la importación confirmada e idempotente de un XLSX sintético. Inicio, ranking, calendario y acceso se comprobaron a 390 px.
