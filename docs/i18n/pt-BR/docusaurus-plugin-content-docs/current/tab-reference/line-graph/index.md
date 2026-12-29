import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# 📉 Gráfico de linha {#line-graph}

O gráfico de linha é a visualização padrão do AdvantageScope e funciona tanto com campos contínuos (numéricos) quanto com campos discretos.

<img src="/img/tab-reference/line-graph/line-graph-1.webp" alt="Demonstração de gráfico de linhas" />

_A interface em inglês é exibida acima._

## Painel de visualização {#viewer-pane}

Para dar zoom, posicione o cursor sobre o gráfico principal e role para cima ou para baixo. Você também pode selecionar um intervalo clicando e arrastando com a tecla `Shift` pressionada. Para navegar para a esquerda e para a direita, role horizontalmente (em dispositivos compatíveis) ou clique e arraste o gráfico. Quando estiver conectado ao vivo, rolar para a esquerda destrava o acompanhamento do tempo atual, e rolar tudo para a direita trava novamente no tempo atual.

Clique no gráfico para selecionar um instante e clique com o botão direito para desmarcar. A legenda mostra o valor de cada campo naquele momento. O instante selecionado fica sincronizado em todas as guias, facilitando encontrar o mesmo ponto em outras visualizações.

:::tip
O gráfico mostra a diferença (delta) entre o instante selecionado e o ponto sob o cursor, facilitando a medição de intervalos de tempo. Os timestamps seguem o formato configurado na preferência [Timestamps](/more-features/timestamps).
:::

## Painel de controle {#control-pane}

Para começar, arraste um campo para uma das três seções (eixo esquerdo, eixo direito ou campos discretos). Para excluir um campo, clique no botão X; se quiser apenas ocultá-lo temporariamente, clique no ícone de olho ou dê um duplo clique no nome dele. Para remover todos os campos de uma vez, clique nos três pontinhos ao lado do título do eixo e selecione `Limpar tudo`. Você também pode reorganizar a lista clicando e arrastando os campos.

Personalize a cor e o estilo da linha de cada campo clicando no ícone colorido ou clicando com o botão direito no nome do campo.

Os campos numéricos oferecem três estilos de exibição:

- **Em degraus (padrão):** Mantém cada valor constante até a próxima alteração.
- **Suave:** Conecta as amostras registradas com segmentos de reta.
- **Pontos:** Exibe cada amostra registrada como um ponto individual. Note que fontes que publicam dados apenas quando os valores mudam (como o NetworkTables por padrão) exibirão pontos somente onde houve mudança de valor.

Os campos discretos oferecem três estilos de exibição:

- **Listras (padrão):** Exibe cada valor como uma barra horizontal sombreada com seu rótulo de texto.
- **Gráfico:** Desenha um contorno em degraus binário ou de estado com rótulos de texto.
- **Amostras:** Desenha um traço vertical para cada amostra registrada (traços de altura completa para mudanças de valor e traços menores para valores repetidos), facilitando identificar a cadência de publicação e falhas de envio.

:::tip
Para sobrepor o modo do robô (autônomo, teleoperado ou utilitário), clique nos três pontinhos ao lado de "Campos discretos" e selecione `Mostrar modo do robô`.

<img src="/img/tab-reference/line-graph/line-graph-2.webp" alt="Sobreposição do modo do robô" />

_A interface em inglês é exibida acima._
:::

### Ajustando eixos {#adjusting-axes}

Por padrão, cada eixo ajusta sua escala automaticamente com base nos dados visíveis. Para desativar o ajuste automático e travar a escala nos valores mínimo e máximo atuais, clique nos três pontinhos ao lado do título do eixo e selecione `Bloquear eixo`. Para definir os limites manualmente, escolha `Editar intervalo...` e digite os valores desejados.

<img src="/img/tab-reference/line-graph/line-graph-3.webp" alt="Editando o intervalo do eixo" height="250" />

_A interface em inglês é exibida acima._

### Integração e diferenciação {#integration-and-differentiation}

O AdvantageScope também calcula integrais e derivadas automaticamente, sempre medindo o delta de tempo em segundos. Clique nos três pontinhos ao lado do título do eixo e selecione `Diferenciar` ou `Integrar`.

:::info
As derivadas são calculadas pela [diferença finita](https://pt.wikipedia.org/wiki/Operador_de_diferen%C3%A7a) entre amostras adjacentes. As integrais calculam a área sob a curva exibida: campos `Em degraus` usam a [integração de Riemann à esquerda](https://pt.wikipedia.org/wiki/Soma_de_Riemann) (exata mesmo quando amostras duplicadas são omitidas), enquanto campos `Suave` e `Pontos` usam a [integração trapezoidal](https://pt.wikipedia.org/wiki/Regra_do_trap%C3%A9zio).
:::

## Alertas {#alerts}

Os dados da API de [alertas](https://docs.wpilib.org/pt/stable/docs/software/telemetry/persistent-alerts.html) da WPILib podem ser visualizados arrastando o grupo de alertas para a seção "Campos discretos". Um exemplo de visualização é exibido abaixo.

<img src="/img/tab-reference/line-graph/line-graph-4.webp" alt="Visualização de alertas" />

_A interface em inglês é exibida acima._

## Comandos {#commands}

Os dados do `Scheduler` do WPILib Commands v3 podem ser visualizados arrastando o campo `Scheduler` registrado no log para a seção "Campos discretos". Os comandos em execução são renderizados como blocos na linha do tempo, com comandos filhos aninhados agrupados dentro de seu comando pai, identificados pelo nome de cada comando e pelos requisitos de mecanismo. A legenda exibe a quantidade de comandos ativos no instante selecionado ou sob o cursor.

<img src="/img/tab-reference/line-graph/line-graph-5.webp" alt="Visualização de comandos" />

_A interface em inglês é exibida acima._

Clique no ícone colorido ou clique com o botão direito no nome do campo para personalizar a visualização:

- **Profundidade:** Filtrar comandos pela profundidade de aninhamento (`Todos`, `Apenas raízes`, `Profundidade 1`, `Profundidade 2` ou `Profundidade 3`).
- **Duração mínima:** Ocultar comandos mais curtos que o limite selecionado (`Nenhuma`, `20 ms`, `50 ms`, `100 ms`, `250 ms`, `500 ms` ou `1 s`).
- **Requisitos:** Filtrar por `Todos`, `Com requisitos` ou `Sem requisitos`.
- **Esquema de cores:** Colorir comandos `Por mecanismo` (comandos de um único mecanismo recebem uma cor consistente por mecanismo, enquanto comandos sem requisitos ou com vários requisitos usam uma cor neutra), `Por profundidade` ou `Por ordem de execução`.
- **Mostrar bordas:** Ativar ou desativar as bordas ao redor dos blocos de comando (`Sim` ou `Não`).
- **Comandos padrão:** `Mostrar` ou `Ocultar` comandos padrão (ocultá-los também exclui seus descendentes).

Para publicar os dados do `Scheduler`, registre `Scheduler.getDefault()` periodicamente como um protobuf:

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
