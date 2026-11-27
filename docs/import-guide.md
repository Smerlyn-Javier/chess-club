# Importación de Excel

## Liga histórica de octubre a diciembre de 2026

El comando histórico lee `data/imports/Ajedrez Liga.xlsx` en streaming. La hoja de historial tiene más de un millón de filas físicas, casi todas vacías, y supera el límite descomprimido de la carga web. Usa la CLI para este libro.

```bash
pnpm import:historical
pnpm import:historical --report data/imports/liga-preview.report.json
pnpm import:historical --apply
```

La vista previa valida los 7 participantes, las 63 partidas de liga y las 12 de semifinales. Para guardar, revisa que `DATABASE_URL` apunte al club correcto y que las migraciones y el seed estén aplicados. La carga inicial es privada y conserva la final y el tercer lugar como series abiertas sin resultados. El hash del archivo identifica el lote dentro del club y repetirlo devuelve el lote ya existente.

El informe conserva las cinco hojas como filas con coordenadas y vincula las partidas con su origen. La hora programada solo se toma del calendario cuando coinciden la fecha y los colores. El historial aporta la fecha de juego y el árbitro, y el informe registra discrepancias con el calendario. Las rondas de liga agrupan fechas, ya que el libro no identifica la ronda oficial. Las partidas de semifinales se guardan sin fecha y se excluyen de las métricas que dependen de una secuencia cronológica.

La conciliación presenta el rating del Excel junto a un recálculo de la liga con K=32 y el orden de filas del historial. El lote queda fuera del rating interno hasta que se resuelva la divergencia. Tanto el libro como los informes con datos del club quedan fuera de Git.

## Mantenimiento

La importación quedó fuera del menú administrativo. La CLI y el endpoint existente conservan el acceso a los lotes y a las herramientas de diagnóstico.
