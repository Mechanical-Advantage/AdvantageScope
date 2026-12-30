---
sidebar_position: 3
sidebar_label: "🎮 Driver Station de FIRST"
---

# 🎮 Driver Station de _FIRST_ {#first-driver-station}

AdvantageScope se integra estrechamente con la [Driver Station de *FIRST*®](https://docs.wpilib.org/en/stable/docs/software/firstdriverstation) para simplificar el monitoreo en vivo de partidos y el análisis posterior de registros. Puedes usarla tanto directamente dentro de la Driver Station de _FIRST_ (mediante [AdvantageScope Lite](/more-features/advantagescope-lite)) como a través de la aplicación de escritorio de AdvantageScope.

## Acceso a AdvantageScope desde la Driver Station {#accessing-from-ds}

[AdvantageScope Lite](/more-features/advantagescope-lite) viene incluido con la Driver Station de _FIRST_ y no requiere ninguna instalación adicional. Para abrirlo, haz clic en el ícono ⚙️ en la Driver Station de _FIRST_ y selecciona **Open Log Viewer in Browser**, o abre directamente `http://localhost:6768/ascope` en tu navegador.

<img src="/img/tutorials/taking-control-1.webp" alt="Apertura de AdvantageScope Lite desde la Driver Station de FIRST" />

Al iniciar AdvantageScope desde la Driver Station de _FIRST_:

- AdvantageScope se conecta en vivo a la Driver Station automáticamente y se abre con la [disposición predeterminada de la Driver Station](#default-layout).
- Puedes abrir archivos `.wpilog` guardados de la Driver Station desde `Archivo` > `Abrir registro(s)...`, y también puedes abrir archivos de registro externos de la Driver Station arrastrándolos y soltándolos sobre la ventana.
- Puedes restaurar la disposición predeterminada en cualquier momento desde `Pestañas` > `Restablecer disposición predeterminada`.
- Puedes cambiar el idioma de la interfaz en `App` > `Establecer idioma`, y esta respeta automáticamente la configuración **Forzar inglés** de la Driver Station cuando está activada.

## Uso de la aplicación de escritorio {#desktop-application}

La aplicación de escritorio de AdvantageScope ofrece soporte completo tanto para datos en vivo de la Driver Station como para registros guardados de la Driver Station:

- Si ejecutas AdvantageScope en la misma computadora que la Driver Station de _FIRST_, haz clic en `Archivo` > `Conectar a la Driver Station` (o presiona `Ctrl+Option+Shift+K` en macOS / `Ctrl+Alt+Shift+K` en Windows/Linux) para recibir diagnósticos de la DS en vivo sin ninguna configuración adicional.
- Al conectarte en vivo a la Driver Station de _FIRST_ o abrir un archivo `.wpilog` que esta haya grabado, AdvantageScope te preguntará automáticamente si deseas usar una ventana dedicada con la disposición predeterminada de la Driver Station (o reutilizará una ventana existente con dicha disposición).
- Puedes cambiar manualmente cualquier ventana de escritorio a la disposición de la Driver Station desde `Archivo` > `Restablecer a la disposición de DS`.
- Los registros de la Driver Station se pueden combinar con archivos `.wpilog` del robot mediante `Archivo` > `Agregar nuevo(s) registro(s)...` con alineación automática de marcas de tiempo, lo que te permite comparar la telemetría del robot directamente con las métricas de red, el voltaje de la batería o los eventos del FMS. Consulta el tutorial 🕹️ [Tomando el control](/tutorials/taking-control) para ver una guía paso a paso.

## Disposición predeterminada de la Driver Station {#default-layout}

La disposición integrada de la Driver Station incluye pestañas preconfiguradas adaptadas a los campos registrados por la Driver Station de _FIRST_. Cada pestaña utiliza alias legibles para las señales más comunes.

:::tip
Varias pestañas incluyen campos de diagnóstico adicionales que están **ocultos de forma predeterminada** para mantener limpia la vista inicial. Haz clic en el ícono de ojo junto a cualquier campo oculto en la lista de fuentes para mostrarlo.
:::

### Resumen {#overview}

La pestaña **Resumen** es un 📉 [Gráfico de líneas](/tab-reference/line-graph) que ofrece una vista general del estado del robot a lo largo del partido. El voltaje de la batería (`0–20 V`) se grafica en el eje izquierdo y el uso de CPU del robot (`0–100%`) en el eje derecho. En la parte inferior, los campos discretos resaltan el estado del robot, las caídas de voltaje (brownouts), las fallas de watchdog, las paradas de emergencia, el estado de conexión con el FMS y las alertas activas de la Driver Station agrupadas por gravedad.

<img src="/img/more-features/driver-station/es-419/driver-station-1.webp" alt="Pestaña Resumen en la disposición predeterminada de la Driver Station" />

### Consola {#console}

La pestaña **Consola** es una vista de 💬 [Consola](/tab-reference/console) vinculada a `DS:/Dscomm/Console` que muestra la salida de consola del robot y los mensajes de eventos de la Driver Station. El resaltado de advertencias y errores viene activado de forma predeterminada junto con soporte completo para [secuencias de escape ANSI](/tab-reference/console#ansi-formatting). Al hacer clic en cualquier línea, la línea de tiempo sincronizada de todas las pestañas salta a esa marca de tiempo.

<img src="/img/more-features/driver-station/es-419/driver-station-2.webp" alt="Pestaña Consola en la disposición predeterminada de la Driver Station" />

### Energía {#power}

La pestaña **Energía** es un 📉 [Gráfico de líneas](/tab-reference/line-graph) enfocado en el consumo eléctrico y la estabilidad del voltaje. Muestra el voltaje de la batería (`0–20 V`) en el eje izquierdo junto con las corrientes de los 24 canales individuales de distribución de energía (`0–80 A`) en el eje derecho, además de indicadores discretos en la parte inferior para caídas de voltaje y advertencias de batería de alto voltaje.

<img src="/img/more-features/driver-station/es-419/driver-station-3.webp" alt="Pestaña Energía en la disposición predeterminada de la Driver Station" />

### Comunicación {#communication}

La pestaña **Comunicación** es un 📉 [Gráfico de líneas](/tab-reference/line-graph) para diagnosticar el estado de la red entre la Driver Station, el robot, la radio y el FMS. El tiempo de ida y vuelta de los paquetes (`ms`) se grafica en el eje izquierdo y los paquetes perdidos en el eje derecho, con carriles discretos que registran la conexión TCP con el robot, si el código de usuario está listo y la conexión con el FMS. El tiempo de ida y vuelta de FMS, los paquetes perdidos de FMS y el alcance de ping al robot, la radio y el FMS también vienen precargados y ocultos de forma predeterminada.

<img src="/img/more-features/driver-station/es-419/driver-station-4.webp" alt="Pestaña Comunicación en la disposición predeterminada de la Driver Station" />

### Sistema {#system}

La pestaña **Sistema** es un 📉 [Gráfico de líneas](/tab-reference/line-graph) que monitorea los recursos de cómputo y memoria tanto en el controlador del robot como en la computadora de la Driver Station. El uso de CPU del robot, CPU de la DS y memoria de la DS (`0–100%`) se muestran en el eje izquierdo, junto con la memoria RAM libre del robot (`GB`) en el eje derecho. El nivel de batería de la DS y el almacenamiento libre del robot vienen precargados y ocultos de forma predeterminada.

<img src="/img/more-features/driver-station/es-419/driver-station-5.webp" alt="Pestaña Sistema en la disposición predeterminada de la Driver Station" />

### CAN {#can}

La pestaña **CAN** es un 📉 [Gráfico de líneas](/tab-reference/line-graph) que muestra el porcentaje de utilización (`0–100%`) en el eje izquierdo para **Bus CAN 0** hasta **Bus CAN 4**, lo que facilita detectar saturación del bus o picos de tráfico durante momentos de alta actividad de los mecanismos.

<img src="/img/more-features/driver-station/es-419/driver-station-6.webp" alt="Pestaña CAN en la disposición predeterminada de la Driver Station" />

### Joysticks {#joysticks}

La pestaña **Joysticks** es una vista de 🎮 [Joysticks](/tab-reference/joysticks) para reproducir entradas de controladores en vivo o registradas. Las ranuras 0 y 1 usan **Joystick genérico** de forma predeterminada (mientras que las ranuras 2 a 5 están configuradas en **Ninguno**), y puedes cambiar cualquier ranura a un diseño específico, como un control de Xbox o PlayStation.

<img src="/img/more-features/driver-station/es-419/driver-station-7.webp" alt="Pestaña Joysticks en la disposición predeterminada de la Driver Station" />

### Estadísticas de batería {#battery-stats}

La pestaña **Estadísticas de batería** es una vista de 📊 [Estadísticas](/tab-reference/statistics) que muestra el histograma de distribución (`0–20 V`, tamaño de paso de `0.5 V`) y métricas resumidas del voltaje de la batería durante todos los períodos **habilitados** del registro.

<img src="/img/more-features/driver-station/es-419/driver-station-8.webp" alt="Pestaña Estadísticas de batería en la disposición predeterminada de la Driver Station" />

### Estadísticas de utilización {#utilization-stats}

La pestaña **Estadísticas de utilización** es una vista de 📊 [Estadísticas](/tab-reference/statistics) que muestra el histograma de distribución (`0–100%`, tamaño de paso de `5%`) y métricas resumidas durante los períodos **habilitados** para el uso de CPU del robot y CPU de la DS, con **Bus CAN 0** hasta **Bus CAN 4** precargados y ocultos de forma predeterminada.

<img src="/img/more-features/driver-station/es-419/driver-station-9.webp" alt="Pestaña Estadísticas de utilización en la disposición predeterminada de la Driver Station" />
