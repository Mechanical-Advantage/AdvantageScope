# 📂 Archivos de registro {#log-files}

## Formatos compatibles {#supported-formats}

- **WPILOG (.wpilog)** - Generado por el [registro de datos integrado](https://docs.wpilib.org/es/stable/docs/software/telemetry/datalog.html) de WPILib, AdvantageKit y la Driver Station de *FIRST*®. Puedes usar el [registro universal](/more-features/universal-logging) para capturar registros externos (por ejemplo, de fabricantes) dentro de un archivo WPILOG.
- **Hoot (.hoot)** - Generado por el [Signal Logger](https://pro.docs.ctr-electronics.com/en/latest/docs/api-reference/api-usage/signal-logging.html) de Phoenix 6 de CTRE.
- **REVLOG (.revlog)** - Generado por [`StatusLogger`](https://codedocs.revrobotics.com/java/com/revrobotics/util/statuslogger) de REV Robotics.
- **Road Runner (.log)** - Generado por la biblioteca [Road Runner](https://github.com/acmerobotics/road-runner) para _FIRST_ Tech Challenge.
- **CSV (.csv)** - Valores separados por comas que siguen el mismo formato [exportado](/overview/log-files/export) por AdvantageScope en los modos "CSV (Tabla)" o "CSV (Lista)". Consulta [esta sección](#csv-formatting) para ver los detalles.
- **Registros de NI Driver Station (.dslog y .dsevents)** - Formato heredado generado por la [Driver Station de FRC](https://docs.wpilib.org/es/stable/docs/software/driverstation/driver-station.html) de NI (2010-2026). Al abrir cualquiera de los dos archivos, AdvantageScope busca automáticamente su archivo compañero.
- **RLOG (.rlog)** - Formato heredado generado por AdvantageKit 2022.

:::info
Para poder abrir archivos Hoot primero debes aceptar el [acuerdo de licencia de usuario final](https://raw.githubusercontent.com/CrossTheRoadElec/Phoenix-Releases/refs/heads/master/CTRE_LICENSE.txt) de CTRE. La primera vez que abras un archivo Hoot, AdvantageScope te mostrará un aviso para confirmar que aceptas los términos.
:::

## Apertura de registros {#opening-logs}

En la barra de menú, haz clic en `Archivo` > `Abrir registro(s)...` y elige uno o más archivos de registro en tu computadora. También puedes arrastrar un archivo desde el explorador de archivos directamente sobre el ícono o la ventana de AdvantageScope.

:::info
Si abres varios archivos a la vez, sus marcas de tiempo se alinearán automáticamente para que puedas comparar registros de distintas fuentes sin esfuerzo. Revisa la página de [Marcas de tiempo](/more-features/timestamps) para ver las opciones de visualización.
:::

<img src="/img/overview/log-files/open-file-1.webp" alt="Apertura de un registro guardado" />

_La imagen de arriba muestra la interfaz en inglés._

## Agregar nuevos registros {#adding-new-logs}

Una vez que ya tienes un registro abierto, puedes sumar otros archivos a la misma visualización; sus marcas de tiempo se ajustarán automáticamente para sincronizarse con los datos actuales.

Haz clic en `Archivo` > `Agregar nuevo(s) registro(s)...` en la barra de menú y selecciona los archivos que quieras incorporar. Los campos de cada archivo nuevo aparecerán agrupados en tablas llamadas `Log0`, `Log1`, etc.

:::tip
Para comparar rápidamente campos coincidentes entre registros combinados (o registros de reproducción), haz clic derecho en un campo de la [barra lateral](/overview/navigation#sidebar) o de una [lista de fuentes](/overview/navigation#control-pane) para saltar entre sus equivalentes relacionados, seleccionarlos, reemplazarlos o agregarlos.
:::

## Disposición de la Driver Station {#driver-station-layout}

AdvantageScope incluye una disposición integrada diseñada para ver registros y datos en vivo de la Driver Station de _FIRST_, con pestañas preconfiguradas para métricas de resumen, salida de consola, energía, comunicación, recursos del sistema, uso del bus CAN, joysticks y estadísticas. Consulta la página de [Driver Station de _FIRST_](/more-features/driver-station) para ver un desglose completo de cada pestaña.

Al conectarte en vivo a la Driver Station de _FIRST_ o abrir un archivo WPILOG generado por esta en la versión de escritorio, AdvantageScope te preguntará si deseas usar una ventana separada con la disposición de la Driver Station. También puedes cambiar cualquier ventana a esta disposición manualmente haciendo clic en `Archivo` > `Restablecer a la disposición de DS`. En [AdvantageScope Lite](/more-features/advantagescope-lite) para la Driver Station de _FIRST_, esta disposición se usa de forma predeterminada (y se puede restaurar haciendo clic en `Pestañas` > `Restablecer disposición predeterminada`).

## Descarga desde el robot {#downloading-from-the-robot}

<details>
<summary>Configuración</summary>

Abre la ventana de preferencias haciendo clic en `App` > `Mostrar preferencias...` (Windows/Linux) o `AdvantageScope` > `Configuración...` (macOS), y actualiza la dirección del robot y la ruta de registros del robot.

<img src="/img/prefs_es-419.webp" alt="Diagrama de preferencias" height="450" />
</details>

Haz clic en `Archivo` > `Descargar registros...` para abrir la ventana de descarga. La descarga de registros funciona tanto con Systemcore como con el roboRIO. Al conectarse al robot, verás los registros disponibles ordenados del más reciente al más antiguo, y los registros de partidos se resaltan. Pasa el cursor sobre un registro o selecciónalo para previsualizar su marca de tiempo, evento y detalles del partido en la barra inferior, o selecciona varios registros para ver el total seleccionado y el tamaño combinado.

Selecciona uno o más archivos o carpetas de registro para descargar (usa Shift + clic para elegir un rango, **cmd/ctrl + A** para seleccionarlos todos, o **cmd/ctrl + shift + A** para seleccionar todos los registros de partidos). Luego haz clic en el ícono ↓ (o presiona **Enter**) y elige dónde guardarlos.

:::tip
Cuando descargas varios archivos, AdvantageScope omite automáticamente los que ya existen en la carpeta de destino.
:::

<img src="/img/overview/log-files/open-file-2.webp" alt="Descarga de archivos de registro" height="450" />

_La imagen de arriba muestra la interfaz en inglés._

## Formato CSV {#csv-formatting}

Los encabezados de las columnas CSV deben ser "Timestamp, Key, Value" o "Timestamp, (Key), (Key), etc.", con los valores de tiempo expresados en segundos. A continuación tienes el formato esperado para los tipos de datos más comunes. Ten en cuenta que exportar y volver a importar un registro en CSV implica _pérdida de información_, ya que CSV no admite tipos de campos complejos.

- **Booleanos:** `true` o `false`
- **Cadenas de texto (Strings):** `"(valor)"`
  - Ejemplo: `"Hola mundo"`
- **Arreglos:** `[(valor); (valor); (valor)]`
  - Ejemplo: `[1; 2; 3]`
- **Bytes:** hexadecimal, separados por `-`
  - Ejemplo: `4d-41-36-33-32-38`
