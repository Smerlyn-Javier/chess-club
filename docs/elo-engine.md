# Rating interno del club

El motor ELO usa una escala de 400. Calcula la expectativa de puntuación como `1/(1+10^((rival-propio)/400))`. Una victoria aporta 1, las tablas 0,5 y la derrota 0. La expectativa incluye las tablas.

Se calcula la variación de blancas con los dos ratings previos a la partida. Se redondea al entero más cercano y los medios se alejan de cero. Las negras reciben la variación opuesta. La suma de ratings se conserva incluso cuando el redondeo cae exactamente en medio de dos enteros.

`replayRatings` acepta el historial confirmado, el rating inicial y el factor K de cada partida. Excluye resultados administrativos y partidas fuera de rating. Ordena por fecha real y, en caso de igualdad, por ID. Cada partida computa una vez para GENERAL y una para la modalidad, con deduplicación si la modalidad ya es GENERAL.

El historial devuelto conserva la expectativa, puntuación real, variación, oponente, factor, pool, fecha y versión del algoritmo. El servicio de persistencia debe guardar los registros y la revisión de forma atómica. Un cambio histórico requiere reproducir los dos pools afectados desde sus condiciones iniciales, incluyendo las partidas posteriores de los rivales.

Las pruebas de dominio comprueban redondeo, simetría, deduplicación de pools, exclusión de incomparecencias y cambios retrospectivos.
