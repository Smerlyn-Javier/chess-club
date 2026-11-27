# REST v1
Contrato OpenAPI en /openapi.json. Las operaciones de lectura pública se limitan al club del servidor y los torneos publicados. Los listados aceptan page (desde 1), limit (máximo 200) y filtros específicos. Las respuestas usan {data} o {error:{message}}. Para vistas administrativas envía admin=1 con una sesión SSR verificada. Las escrituras del navegador deben tener el mismo origen.
1. Crea jugadores con firstName, lastName. Crea una temporada con name, startsAt, endsAt.
2. Crea un torneo con name, format y playerIds. Cambia sus inscripciones con POST entries antes de fijar rondas.
3. Envía POST pairings con {"preview":true}. Confirma con {"preview":false}.
4. Envía POST games/{id}/results con result, reason y playedAt. Confirma con POST games/{id}/confirm. Una corrección histórica requiere revisionReason en revisions.
5. Consulta standings y llama POST playoffs para generar la fase siguiente cuando los resultados se encuentren confirmados.

Búsqueda: search admite q y category. Las categorías son player, tournament, season, match y result. Para la clasificación acumulada envía seasonId a season-standings. GET tournaments/{id}/statistics devuelve totales sin el límite de paginación de partidas.
