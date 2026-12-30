---
sidebar_position: 3
sidebar_label: "🎮 FIRST Driver Station"
---

# 🎮 _FIRST_ Driver Station {#first-driver-station}

O AdvantageScope integra-se diretamente à [*FIRST*® Driver Station](https://docs.wpilib.org/en/stable/docs/software/firstdriverstation) para simplificar o monitoramento ao vivo de partidas e a análise de logs pós-partida. Você pode usá-lo tanto diretamente dentro da _FIRST_ Driver Station (via [AdvantageScope Lite](/more-features/advantagescope-lite)) quanto pelo aplicativo para computador do AdvantageScope.

## Acessando o AdvantageScope pela Driver Station {#accessing-from-ds}

O [AdvantageScope Lite](/more-features/advantagescope-lite) já vem integrado à _FIRST_ Driver Station e não requer instalação separada. Para abri-lo, clique no ícone ⚙️ na _FIRST_ Driver Station e selecione **Open Log Viewer in Browser**, ou acesse diretamente `http://localhost:6768/ascope`.

<img src="/img/tutorials/taking-control-1.webp" alt="Abrindo o AdvantageScope Lite pela FIRST Driver Station" />

Ao iniciar pela _FIRST_ Driver Station:

- O AdvantageScope se conecta ao vivo à Driver Station automaticamente e abre com o [layout padrão da Driver Station](#default-layout).
- Arquivos `.wpilog` salvos pela Driver Station podem ser abertos em `Arquivo` > `Abrir log(s)...`, e arquivos de log externos da Driver Station podem ser abertos arrastando-os e soltando-os sobre a janela.
- O layout pode ser restaurado aos padrões a qualquer momento em `Guias` > `Redefinir para o layout padrão`.
- O idioma da interface pode ser alterado em `App` > `Definir idioma`, respeitando automaticamente a opção **Usar inglês (Force English)** da Driver Station quando estiver ativada.

## Usando o aplicativo para computador {#desktop-application}

O aplicativo para computador do AdvantageScope oferece suporte completo tanto para dados ao vivo da Driver Station quanto para logs salvos da Driver Station:

- Ao executar no mesmo computador da _FIRST_ Driver Station, clique em `Arquivo` > `Conectar à Driver Station` (ou pressione `Ctrl+Option+Shift+K` no macOS / `Ctrl+Alt+Shift+K` no Windows/Linux) para transmitir diagnósticos da DS ao vivo sem nenhuma configuração.
- Conectar ao vivo à _FIRST_ Driver Station ou abrir um arquivo `.wpilog` gravado por ela exibe automaticamente a opção de usar uma janela dedicada com o layout padrão da Driver Station (ou reutiliza uma janela existente com esse layout).
- Qualquer janela no computador pode ser alternada manualmente para o layout da Driver Station em `Arquivo` > `Redefinir para o layout da DS`.
- Os logs da Driver Station podem ser combinados com arquivos `.wpilog` do robô em `Arquivo` > `Adicionar novo(s) log(s)...` com alinhamento automático de timestamps, permitindo comparar a telemetria do robô diretamente com métricas de rede, tensão da bateria ou eventos do FMS. Confira o tutorial 🕹️ [Assumindo o controle](/tutorials/taking-control) para ver um passo a passo.

## Layout padrão da Driver Station {#default-layout}

O layout integrado da Driver Station inclui guias pré-configuradas voltadas para os campos registrados pela _FIRST_ Driver Station. Cada guia usa apelidos legíveis para os sinais mais comuns.

:::tip
Várias guias incluem campos de diagnóstico adicionais que ficam **ocultos por padrão** para manter a visualização inicial limpa. Clique no ícone de olho ao lado de qualquer campo oculto na lista de fontes para exibi-lo.
:::

### Visão geral {#overview}

A guia **Visão geral** é um 📉 [Gráfico de linha](/tab-reference/line-graph) que oferece um resumo amplo da saúde do robô durante a partida. A tensão da bateria (`0–20 V`) é exibida no eixo esquerdo e a utilização da CPU do robô (`0–100%`) no eixo direito. Na parte inferior, campos discretos destacam o estado do robô, quedas de tensão (_brownouts_), falhas de watchdog, paradas de emergência (E-Stop), status de conexão com o FMS e alertas ativos da Driver Station agrupados por gravidade.

<img src="/img/more-features/driver-station/pt-BR/driver-station-1.webp" alt="Guia Visão geral no layout padrão da Driver Station" />

### Console {#console}

A guia **Console** é uma visualização de 💬 [Console](/tab-reference/console) vinculada a `DS:/Dscomm/Console` que exibe a saída do console do robô e as mensagens de eventos da Driver Station. O destaque de avisos e erros vem ativado por padrão, com suporte completo a [sequências de escape ANSI](/tab-reference/console#ansi-formatting). Clicar em qualquer linha move a linha do tempo sincronizada de todas as guias para aquele timestamp.

<img src="/img/more-features/driver-station/pt-BR/driver-station-2.webp" alt="Guia Console no layout padrão da Driver Station" />

### Energia {#power}

A guia **Energia** é um 📉 [Gráfico de linha](/tab-reference/line-graph) focado no consumo elétrico e na estabilidade da tensão. A tensão da bateria (`0–20 V`) aparece no eixo esquerdo junto às correntes individuais de todos os 24 canais de distribuição de energia (`0–80 A`) no eixo direito, com indicadores discretos na parte inferior para quedas de tensão e avisos de bateria de alta tensão.

<img src="/img/more-features/driver-station/pt-BR/driver-station-3.webp" alt="Guia Energia no layout padrão da Driver Station" />

### Comunicação {#communication}

A guia **Comunicação** é um 📉 [Gráfico de linha](/tab-reference/line-graph) para diagnosticar a saúde da rede entre a Driver Station, o robô, o rádio e o FMS. O tempo de ida e volta dos pacotes (`ms`) é plotado no eixo esquerdo e os pacotes perdidos no eixo direito, com faixas discretas acompanhando a conexão TCP com o robô, a prontidão do código do robô e a conexão com o FMS. O tempo de ida e volta do FMS, os pacotes perdidos do FMS e a acessibilidade por ping do robô, do rádio e do FMS também vêm pré-carregados e ocultos por padrão.

<img src="/img/more-features/driver-station/pt-BR/driver-station-4.webp" alt="Guia Comunicação no layout padrão da Driver Station" />

### Sistema {#system}

A guia **Sistema** é um 📉 [Gráfico de linha](/tab-reference/line-graph) que monitora recursos de processamento e memória tanto no controlador do robô quanto no computador da Driver Station. A utilização de CPU do robô, CPU da DS e memória da DS (`0–100%`) aparece no eixo esquerdo, ao lado da memória RAM livre do robô (`GB`) no eixo direito. O nível da bateria da DS e o armazenamento livre do robô vêm pré-carregados e ocultos por padrão.

<img src="/img/more-features/driver-station/pt-BR/driver-station-5.webp" alt="Guia Sistema no layout padrão da Driver Station" />

### CAN {#can}

A guia **CAN** é um 📉 [Gráfico de linha](/tab-reference/line-graph) que exibe a utilização (`0–100%`) no eixo esquerdo para **Barramento CAN 0** até **Barramento CAN 4**, facilitando identificar saturação do barramento ou picos de tráfego durante intensa atividade dos mecanismos.

<img src="/img/more-features/driver-station/pt-BR/driver-station-6.webp" alt="Guia CAN no layout padrão da Driver Station" />

### Joysticks {#joysticks}

A guia **Joysticks** é uma visualização de 🎮 [Joysticks](/tab-reference/joysticks) para reproduzir entradas de controles ao vivo ou gravadas. Os slots 0 e 1 usam **Joystick genérico** por padrão (com os slots 2–5 definidos como **Nenhum**), e qualquer slot pode ser alterado para um layout específico, como um controle de Xbox ou PlayStation.

<img src="/img/more-features/driver-station/pt-BR/driver-station-7.webp" alt="Guia Joysticks no layout padrão da Driver Station" />

### Estatísticas da bateria {#battery-stats}

A guia **Estatísticas da bateria** é uma visualização de 📊 [Estatísticas](/tab-reference/statistics) que mostra o histograma de distribuição (`0–20 V`, passo de `0,5 V`) e métricas resumidas da tensão da bateria em todos os períodos **habilitados** do log.

<img src="/img/more-features/driver-station/pt-BR/driver-station-8.webp" alt="Guia Estatísticas da bateria no layout padrão da Driver Station" />

### Estatísticas de utilização {#utilization-stats}

A guia **Estatísticas de utilização** é uma visualização de 📊 [Estatísticas](/tab-reference/statistics) que mostra o histograma de distribuição (`0–100%`, passo de `5%`) e métricas resumidas durante períodos **habilitados** para a utilização de CPU do robô e CPU da DS, com **Barramento CAN 0** até **Barramento CAN 4** pré-carregados e ocultos por padrão.

<img src="/img/more-features/driver-station/pt-BR/driver-station-9.webp" alt="Guia Estatísticas de utilização no layout padrão da Driver Station" />
