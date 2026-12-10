# Tempo

Prototipo local de planificación y gestión de horas con interfaz en español. Incluye presupuestos, asignaciones, captura manual, temporizador, revisión semanal y exportación CSV.

## Abrir

Desde esta carpeta, ejecuta:

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Abre [Tempo](http://127.0.0.1:4173). La demostración incluye una hoja editable de la semana actual y una hoja anterior lista para revisar. Las modificaciones y el temporizador se guardan en el navegador. La revisión se simula con la misma sesión de demostración.

## Planificación

- En **Planificación**, crea presupuestos semanales por encargo y cargo. Consulta el resumen de la semana seleccionada o el acumulado de los encargos. El saldo por asignar es el presupuesto menos las horas asignadas.
- Asigna varios encargos al mismo funcionario el mismo día. El calendario compara el total asignado con la capacidad diaria y semanal. Las actividades internas consumen capacidad. La cargabilidad divide las horas asignadas a encargos de clientes por la capacidad semanal.
- La jornada de ejemplo suma 42 horas semanales y puede ajustarse por funcionario y fecha. Usa 0:00 para reflejar una ausencia o un festivo en un día. Para volver al horario de ejemplo, usa **Restaurar jornada**.
- Las horas ejecutadas incluyen los registros guardados en **Mi hoja**, desde el estado de borrador. Los registros de versiones anteriores se atribuyen al perfil de ejemplo, Ana Martínez (Senior). La captura de horas ejecutadas en la demo usa ese perfil; el calendario permite planificar para los tres funcionarios de ejemplo.

## NetSuite

El prototipo usa un catálogo de ejemplo y exporta CSV para conciliación. Para una conexión real mediante SuiteTalk se necesitan una cuenta de prueba, autenticación en el servidor y el mapeo de identificadores de empleados, proyectos y tareas. Consulta el [registro TimeBill de Oracle](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_164439865832.html).

## REA

[REA 7.1.0](https://github.com/morluto/rea) completó el análisis estático de Tempo. Identificó la página HTML y analizó los cuatro archivos JavaScript sin errores de sintaxis. El flujo de NetSuite se tomó de la documentación pública de Oracle.

Para repetir el análisis con Node.js y npm, ejecuta lo siguiente desde la carpeta de Tempo:

```sh
npx -y rea-agents@7.1.0 analyze-javascript-application "$PWD" --json
```
