# Motor de competición

El orden de siembra forma parte de la entrada del algoritmo. Mantener ese orden permite reproducir la vista previa. En la liga todos contra todos se rota la lista alrededor de un pivote. Con un número impar de participantes el pivote es la plaza de descanso. La segunda vuelta invierte los colores y las vueltas sucesivas alternan el patrón. Siete participantes y tres vueltas generan 21 rondas y 63 enfrentamientos. Cada participante juega nueve veces con cada color y descansa tres veces.

La clasificación acepta partidas confirmadas y parámetros de puntuación con precisión de centésimas. Ordena primero por puntos y aplica cada criterio únicamente dentro del grupo que sigue empatado. El duelo directo exige la misma cantidad positiva de partidas entre cada pareja del grupo. Sonneborn-Berger suma la puntuación final de cada rival multiplicada por el resultado deportivo contra ese rival. Buchholz y rating requieren autorización explícita. Un empate sin resolver comparte posición. La clasificación a playoffs exige que la siembra de las plazas seleccionadas esté resuelta.

La eliminación admite hasta dieciséis jugadores. El cuadro pliega las cabezas de serie para situar a las dos primeras en mitades distintas. Las reglas pueden proporcionar una permutación completa de la siembra. Un descanso avanza al participante sin otorgar un resultado deportivo. En la liga con playoffs se utiliza la clasificación de la fase regular como siembra.

Una serie distingue las partidas disputadas del enfrentamiento. Mientras exista un resultado presentado pendiente de confirmación, la serie permanece pendiente. Con cierre anticipado, gana quien supera la puntuación máxima alcanzable por el rival. Con calendario completo se exige disputar todas las partidas previstas. Un empate admite partidas adicionales de desempate.

Los cálculos de clasificación y playoffs son funciones puras. La transacción que los invoca debe seleccionar la fase, el club y los resultados confirmados antes de avanzar la competición.
