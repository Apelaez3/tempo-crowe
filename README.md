# Tempo

Prototipo local de planificación y gestión de horas con interfaz en español. Incluye presupuestos, asignaciones, captura manual, temporizador, revisión semanal y exportación CSV.

## Ejecutar en local

Necesitas Python 3 y un navegador actualizado. Si [Tempo ya abre en el puerto 4173](http://127.0.0.1:4173/), puedes usar esa instancia. Para iniciar el servidor desde la raíz del repositorio (`crowe/`), ejecuta:

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory tempo
```

Si tu terminal ya está en la carpeta `tempo/`, ejecuta:

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

1. Abre [Tempo](http://127.0.0.1:4173/) o entra directamente a [Planificación](http://127.0.0.1:4173/#planificacion).
2. En **Mi hoja** puedes registrar horas en la semana actual. En **Aprobaciones** hay una hoja de ejemplo lista para revisar.
3. Para detener el servidor, pulsa `Ctrl+C` en la terminal.

El error `Address already in use` significa que otro proceso ocupa el puerto. Si es Tempo, usa la instancia abierta. Si el puerto sirve otra aplicación, sustituye `4173` por `4174` en el comando y en la URL. Cada puerto y cada perfil del navegador tienen su propio almacenamiento local.

## Arquitectura

```mermaid
flowchart LR
    Server["Servidor HTTP de Python<br/>Entrega los archivos de tempo/"]

    subgraph Browser["Navegador"]
        UI["index.html y styles.css<br/>Interfaz"]
        App["app.js<br/>Navegación, hoja de horas,<br/>aprobaciones y estado"]
        Timesheet["model.mjs<br/>Registros, estados y exportación CSV"]
        Plan["planning.mjs<br/>Presupuestos y calendario"]
        Rules["planning-model.mjs<br/>Saldos, capacidad y alertas"]
        Storage[("localStorage<br/>Registros, temporizador,<br/>presupuestos y asignaciones")]
        CSV["Archivo CSV"]

        UI --> App
        App --> Timesheet
        App -->|"Estado y horas ejecutadas"| Plan
        Plan -->|"Cambios en el plan"| App
        Plan --> Rules
        Rules -->|"Catálogo y utilidades de semanas"| Timesheet
        App <-->|"Lee y guarda"| Storage
        Timesheet --> CSV
    end

    Server --> UI
```

El servidor entrega archivos estáticos. Los cálculos, las aprobaciones de demostración y el guardado de los cambios se ejecutan en el navegador. Al guardar un registro en **Mi hoja**, la vista de **Planificación** lo suma como tiempo ejecutado del encargo y cargo correspondientes. Cuando cambias una asignación o la capacidad de un día, el calendario recalcula las alertas diarias y semanales.

## Planificación

- En **Planificación**, crea presupuestos semanales por encargo y cargo. Consulta el resumen de la semana seleccionada o el acumulado de los encargos. El saldo por asignar es el presupuesto menos las horas asignadas.
- Asigna varios encargos al mismo funcionario el mismo día. El calendario compara el total asignado con la capacidad diaria y semanal. Las actividades internas consumen capacidad. La cargabilidad divide las horas asignadas a encargos de clientes por la capacidad semanal.
- La jornada de ejemplo suma 42 horas semanales y puede ajustarse por funcionario y fecha. Usa 0:00 para reflejar una ausencia o un festivo en un día. Para volver al horario de ejemplo, usa **Restaurar jornada**.
- Las horas ejecutadas incluyen los registros guardados en **Mi hoja**, desde el estado de borrador. Los registros de versiones anteriores se atribuyen al perfil de ejemplo, Ana Martínez (Senior). La captura de horas ejecutadas en la demo usa ese perfil; el calendario permite planificar para los tres funcionarios de ejemplo.

## NetSuite

El prototipo usa un catálogo de ejemplo y exporta CSV para conciliación. Para una conexión real mediante SuiteTalk se necesitan una cuenta de prueba, autenticación en el servidor y el mapeo de identificadores de empleados, proyectos y tareas. Consulta el [registro TimeBill de Oracle](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_164439865832.html).

## REA

[REA 7.1.0](https://github.com/morluto/rea) completó el análisis estático de Tempo. Identificó la página HTML y analizó los cuatro archivos JavaScript sin errores de sintaxis. El flujo de NetSuite se tomó de la documentación pública de Oracle.

Para repetir el análisis con Node.js y npm, ejecuta lo siguiente desde la raíz del repositorio:

```sh
npx -y rea-agents@7.1.0 analyze-javascript-application "$PWD/tempo" --json
```
