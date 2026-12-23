import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# 📉 Gráfico de líneas {#line-graph}

El gráfico de líneas es la vista predeterminada de AdvantageScope y funciona tanto con campos continuos (numéricos) como discretos.

<img src="/img/tab-reference/line-graph/line-graph-1.webp" alt="Demostración de gráfico de líneas" />

_En la imagen de arriba se muestra la interfaz en inglés._

## Panel del visor {#viewer-pane}

Para hacer zoom, coloca el cursor sobre el gráfico principal y gira la rueda del mouse hacia arriba o hacia abajo. También puedes seleccionar un rango haciendo clic y arrastrando mientras mantienes presionada la tecla `Shift`. Para moverte hacia la izquierda o hacia la derecha, desplázate horizontalmente (si tu dispositivo lo permite) o haz clic y arrastra sobre el gráfico. Cuando estés conectado en vivo, desplazarte hacia la izquierda desbloquea la vista del tiempo actual, y desplazarte hasta el extremo derecho la vuelve a bloquear al tiempo actual.

Haz clic en el gráfico para seleccionar un instante de tiempo, y haz clic derecho para quitar la selección. La leyenda mostrará el valor de cada campo en ese momento. El tiempo seleccionado se sincroniza en todas las pestañas, así que podrás ubicar ese mismo instante rápidamente en otras vistas.

:::tip
Al pasar el cursor sobre el gráfico, verás superpuesta la diferencia de tiempo entre el instante seleccionado y la posición del cursor, lo que facilita medir intervalos. Las marcas de tiempo siguen el formato configurado en la preferencia [Marcas de tiempo](/more-features/timestamps).
:::

## Panel de control {#control-pane}

Para empezar, arrastra un campo hacia una de las tres secciones (izquierda, derecha o discretos). Puedes quitar un campo con el botón X, u ocultarlo temporalmente haciendo clic en el ícono del ojo o doble clic en su nombre. Si quieres quitar todos los campos de un eje, haz clic en los tres puntos junto al título del eje y elige `Borrar todo`.

Puedes reordenar los campos en la lista arrastrándolos. Para personalizar el color y el estilo de línea de cada campo, haz clic en su ícono de color o haz clic derecho sobre su nombre.

Los campos numéricos admiten tres estilos de visualización:

- **Escalonado (predeterminado):** Mantiene cada valor constante hasta el siguiente cambio.
- **Suave:** Conecta las muestras registradas con segmentos rectos.
- **Puntos:** Traza cada muestra registrada como un punto individual. Ten en cuenta que las fuentes que solo publican datos cuando cambian los valores (como NetworkTables de forma predeterminada) solo mostrarán puntos donde hubo un cambio.

Los campos discretos admiten tres estilos de visualización:

- **Franjas (predeterminado):** Muestra cada valor como una barra horizontal sombreada con su etiqueta de texto.
- **Gráfico:** Dibuja un contorno escalonado binario o de estado con etiquetas de texto.
- **Muestras:** Dibuja una marca vertical por cada muestra registrada (marcas de altura completa para cambios de valor y marcas más cortas para valores repetidos), lo que facilita detectar la frecuencia de publicación y las pérdidas de datos.

:::tip
Para superponer el modo del robot (autónomo, teleoperado o utilidad), haz clic en los tres puntos junto a "Campos discretos" y selecciona "Mostrar modo del robot".

<img src="/img/tab-reference/line-graph/line-graph-2.webp" alt="Superposición del modo del robot" />

_En la imagen de arriba se muestra la interfaz en inglés._
:::

### Ajuste de ejes {#adjusting-axes}

Por defecto, cada eje ajusta su escala automáticamente según los datos visibles. Si quieres desactivar el ajuste automático y fijar el rango mínimo y máximo actual, haz clic en los tres puntos junto al título del eje y elige `Bloquear eje`. Para definir el rango manualmente, selecciona `Editar rango...` e ingresa los valores que necesites.

<img src="/img/tab-reference/line-graph/line-graph-3.webp" alt="Edición del rango del eje" height="250" />

_En la imagen de arriba se muestra la interfaz en inglés._

### Integración y diferenciación {#integration-and-differentiation}

AdvantageScope puede integrar o diferenciar valores automáticamente (el delta de tiempo siempre se mide en segundos). Para hacerlo, haz clic en los tres puntos junto al título del eje y selecciona `Diferenciar` o `Integrar`.

:::info
Las derivadas se calculan mediante la [diferencia finita](https://es.wikipedia.org/wiki/Diferencia_finita) entre muestras adyacentes. Las integrales calculan el área bajo la curva mostrada: los campos `Escalonado` usan la [integración de Riemann por la izquierda](https://es.wikipedia.org/wiki/Suma_de_Riemann) (exacta incluso cuando se omiten muestras duplicadas), mientras que los campos `Suave` y `Puntos` usan la [integración trapezoidal](https://es.wikipedia.org/wiki/Regla_del_trapecio).
:::

## Alertas {#alerts}

Puedes visualizar los datos de la API de [alertas](https://docs.wpilib.org/es/stable/docs/software/telemetry/persistent-alerts.html) de WPILib arrastrando el grupo de alertas a la sección "Campos discretos". Abajo se muestra un ejemplo de visualización.

<img src="/img/tab-reference/line-graph/line-graph-4.webp" alt="Visualización de alertas" />

_En la imagen de arriba se muestra la interfaz en inglés._

## Comandos {#commands}

Puedes visualizar los datos del `Scheduler` de WPILib Commands v3 arrastrando el campo `Scheduler` registrado a la sección "Campos discretos". Los comandos en ejecución se muestran como bloques en la línea de tiempo, con los comandos secundarios anidados dentro de su comando principal y etiquetados con el nombre de cada comando y los mecanismos que requiere. La leyenda muestra la cantidad de comandos activos en el instante seleccionado o bajo el cursor.

<img src="/img/tab-reference/line-graph/line-graph-5.webp" alt="Visualización de comandos" />

_En la imagen de arriba se muestra la interfaz en inglés._

Haz clic en el ícono de color o haz clic derecho sobre el nombre del campo para personalizar la visualización:

- **Profundidad:** Filtra los comandos según su nivel de anidamiento (`Todos`, `Solo raíces`, `Profundidad 1`, `Profundidad 2` o `Profundidad 3`).
- **Duración mínima:** Oculta los comandos más cortos que el umbral seleccionado (`Ninguna`, `20 ms`, `50 ms`, `100 ms`, `250 ms`, `500 ms` o `1 s`).
- **Requisitos:** Filtra por `Todos`, `Con requisitos` o `Sin requisitos`.
- **Esquema de colores:** Colorea los comandos `Por mecanismo` (los comandos de un solo mecanismo reciben un color uniforme por mecanismo, mientras que los que no tienen requisitos o tienen varios usan un color neutro), `Por profundidad` o `Por orden de ejecución`.
- **Mostrar bordes:** Activa o desactiva los bordes alrededor de los bloques de comandos (`Sí` o `No`).
- **Comandos predeterminados:** `Mostrar` u `Ocultar` los comandos predeterminados (ocultarlos también excluye a los comandos derivados de ellos).

Para publicar los datos del `Scheduler`, registra `Scheduler.getDefault()` periódicamente como protobuf:

<Tabs groupId="library">
<TabItem value="wpilib-java" label="WPILib (Java)" default>

```java
periodic() {
  Telemetry.log("Scheduler", Scheduler.getDefault());
}
```

</TabItem>
<TabItem value="advantagekit" label="AdvantageKit">

```java
periodic() {
  Logger.recordOutput("Scheduler", Scheduler.getDefault());
}
```

</TabItem>
</Tabs>
