# PostgreSQL
La primera migración crea los esquemas core, players, competitions, games y system. Las claves de ámbito compuesto vinculan entidades del mismo club. Las reglas configurables se guardan en JSON y los roles por miembro en text[]. Las tablas de rating e historial son proyecciones reproducibles. La segunda migración añade contadores de escritura por cuenta. Los esquemas analytics, awards y scheduling independientes siguen pendientes.

```mermaid
erDiagram
 CLUBS ||--o{ CLUB_MEMBERS : autoriza
 CLUBS ||--o{ PLAYERS : registra
 CLUBS ||--o{ SEASONS : organiza
 SEASONS o|--o{ TOURNAMENTS : agrupa
 TOURNAMENTS ||--o{ TOURNAMENT_ENTRIES : inscribe
 PLAYERS ||--o{ TOURNAMENT_ENTRIES : participa
 TOURNAMENTS ||--o{ TOURNAMENT_ROUNDS : divide
 TOURNAMENT_ROUNDS ||--o{ MATCHES : programa
 MATCHES ||--|{ GAMES : contiene
 GAMES ||--o{ GAME_RESULT_REVISIONS : corrige
 GAMES ||--o{ RATING_HISTORY : origina
 PLAYERS ||--o{ PLAYER_RATINGS : mantiene
 CLUBS ||--o{ IMPORT_JOBS : importa
 CLUBS ||--o{ AUDIT_LOGS : audita
```

La migración de catálogos agrega roles, permisos, asociaciones y valores de referencia. La migración de búsqueda agrega normalización de texto para nombres y tres índices de prefijo. La búsqueda por coincidencia parcial combina candidatos del club y ordena por posición de la coincidencia.
