---
sidebar_position: 3
sidebar_label: "🎮 FIRST Driver Station"
---

# 🎮 _FIRST_ Driver Station {#first-driver-station}

AdvantageScope integreert nauw met het [*FIRST*® Driver Station](https://docs.wpilib.org/en/stable/docs/software/firstdriverstation) om live wedstrijdmonitoring en loganalyse na de wedstrijd te vereenvoudigen. Je kunt AdvantageScope zowel rechtstreeks in het _FIRST_ Driver Station gebruiken (via [AdvantageScope Lite](/more-features/advantagescope-lite)) als via de desktopapplicatie van AdvantageScope.

## AdvantageScope openen vanuit het Driver Station {#accessing-from-ds}

[AdvantageScope Lite](/more-features/advantagescope-lite) wordt standaard meegeleverd met het _FIRST_ Driver Station en vereist geen aparte installatie. Klik om te openen op het ⚙️-icoon in het _FIRST_ Driver Station en kies **Open Log Viewer in Browser**, of ga rechtstreeks naar `http://localhost:6768/ascope`.

<img src="/img/tutorials/taking-control-1.webp" alt="AdvantageScope Lite openen vanuit het FIRST Driver Station" />

Wanneer je AdvantageScope start vanuit het _FIRST_ Driver Station:

- Maakt AdvantageScope automatisch live verbinding met het Driver Station en opent met de [standaard Driver Station-indeling](#default-layout).
- Kun je opgeslagen `.wpilog`-bestanden van het Driver Station openen via `Bestand` > `Logbestand(en) openen...`, en externe Driver Station-logbestanden openen door ze naar het venster te slepen.
- Kun je de indeling op elk moment terugzetten naar de standaardinstellingen via `Tabbladen` > `Standaardindeling herstellen`.
- Kun je de interfacetaal wijzigen onder `App` > `Taal instellen`, waarbij de instelling **Engels forceren** van het Driver Station automatisch wordt gerespecteerd wanneer deze is ingeschakeld.

## De desktopapplicatie gebruiken {#desktop-application}

De desktopapplicatie van AdvantageScope biedt volledige ondersteuning voor zowel live Driver Station-gegevens als opgeslagen Driver Station-logbestanden:

- Wanneer je op dezelfde computer werkt als het _FIRST_ Driver Station, klik je op `Bestand` > `Verbinden met Driver Station` (of druk je op `Ctrl+Option+Shift+K` op macOS / `Ctrl+Alt+Shift+K` op Windows/Linux) om zonder configuratie live DS-diagnostiek te streamen.
- Wanneer je live verbindt met het _FIRST_ Driver Station of een `.wpilog`-bestand opent dat het heeft opgenomen, wordt automatisch gevraagd of je een apart venster met de standaard Driver Station-indeling wilt gebruiken (of een bestaand venster met DS-indeling wilt hergebruiken).
- Je kunt elk desktopvenster handmatig overschakelen naar de Driver Station-indeling via `Bestand` > `Resetten naar DS-indeling`.
- Driver Station-logbestanden kunnen worden samengevoegd met `.wpilog`-bestanden van de robot via `Bestand` > `Nieuw(e) logbestand(en) toevoegen...` met automatische tijdstempeluitlijning, zodat je robottelemetrie rechtstreeks kunt vergelijken met netwerkmetingen, batterijspanning of FMS-gebeurtenissen. Bekijk de tutorial 🕹️ [De controle nemen](/tutorials/taking-control) voor een stap-voor-stapuitleg.

## Standaard Driver Station-indeling {#default-layout}

De ingebouwde Driver Station-indeling bevat vooraf geconfigureerde tabbladen die zijn afgestemd op de velden die het _FIRST_ Driver Station vastlegt. Elk tabblad gebruikt duidelijke aliassen voor veelvoorkomende signalen.

:::tip
Verschillende tabbladen bevatten extra diagnostische velden die **standaard verborgen** zijn om de beginweergave overzichtelijk te houden. Klik op het oogicoon naast een verborgen veld in de bronlijst om het zichtbaar te maken.
:::

### Overzicht {#overview}

Het tabblad **Overzicht** is een 📉 [Lijngrafiek](/tab-reference/line-graph) met een globaal overzicht van de robotstatus gedurende een wedstrijd. De batterijspanning (`0–20 V`) wordt op de linkeras weergegeven en het CPU-gebruik van de robot (`0–100%`) op de rechteras. Onderaan markeren discrete velden de robotstatus, brownouts (spanningsdips), watchdog-fouten, noodstops, FMS-verbindingsstatus en actieve Driver Station-meldingen gegroepeerd op ernst.

<img src="/img/more-features/driver-station/nl/driver-station-1.webp" alt="Tabblad Overzicht in de standaard Driver Station-indeling" />

### Console {#console}

Het tabblad **Console** is een 💬 [Console](/tab-reference/console)-weergave gekoppeld aan `DS:/Dscomm/Console` die console-uitvoer van de robot en gebeurtenismeldingen van het Driver Station toont. Markering van waarschuwingen en fouten is standaard ingeschakeld, met volledige ondersteuning voor [ANSI-escapereeksen](/tab-reference/console#ansi-formatting). Als je op een regel klikt, springt de gesynchroniseerde tijdlijn in alle tabbladen naar dat tijdstempel.

<img src="/img/more-features/driver-station/nl/driver-station-2.webp" alt="Tabblad Console in de standaard Driver Station-indeling" />

### Voeding {#power}

Het tabblad **Voeding** is een 📉 [Lijngrafiek](/tab-reference/line-graph) gericht op stroomverbruik en spanningsstabiliteit. De batterijspanning (`0–20 V`) staat op de linkeras naast alle 24 afzonderlijke stroomverdelingskanalen (`0–80 A`) op de rechteras, met discrete indicatoren onderaan voor brownouts en waarschuwingen voor een hoogspanningsbatterij.

<img src="/img/more-features/driver-station/nl/driver-station-3.webp" alt="Tabblad Voeding in de standaard Driver Station-indeling" />

### Communicatie {#communication}

Het tabblad **Communicatie** is een 📉 [Lijngrafiek](/tab-reference/line-graph) voor het diagnosticeren van de netwerkstatus tussen het Driver Station, de robot, de radio en het FMS. De roundtriptijd van pakketten (`ms`) staat op de linkeras en verloren pakketten op de rechteras, met discrete banen voor de TCP-verbinding met de robot, gereedheid van de robotcode en de FMS-verbinding. FMS-roundtriptijd, verloren FMS-pakketten en ping-bereikbaarheid van robot, radio en FMS zijn ook vooraf geladen en standaard verborgen.

<img src="/img/more-features/driver-station/nl/driver-station-4.webp" alt="Tabblad Communicatie in de standaard Driver Station-indeling" />

### Systeem {#system}

Het tabblad **Systeem** is een 📉 [Lijngrafiek](/tab-reference/line-graph) voor het monitoren van reken- en geheugenbronnen op zowel de robotcontroller als de Driver Station-computer. Robot-CPU, DS-CPU en DS-geheugengebruik (`0–100%`) worden getoond op de linkeras naast het beschikbare RAM-geheugen van de robot (`GB`) op de rechteras. DS-batterijniveau en vrije opslag van de robot zijn vooraf geladen en standaard verborgen.

<img src="/img/more-features/driver-station/nl/driver-station-5.webp" alt="Tabblad Systeem in de standaard Driver Station-indeling" />

### CAN {#can}

Het tabblad **CAN** is een 📉 [Lijngrafiek](/tab-reference/line-graph) met het gebruik (`0–100%`) op de linkeras voor **CAN-bus 0** tot en met **CAN-bus 4**, zodat je eenvoudig busverzadiging of verkeerspieken tijdens intensief gebruik van mechanismen kunt herkennen.

<img src="/img/more-features/driver-station/nl/driver-station-6.webp" alt="Tabblad CAN in de standaard Driver Station-indeling" />

### Joysticks {#joysticks}

Het tabblad **Joysticks** is een 🎮 [Joysticks](/tab-reference/joysticks)-weergave voor het afspelen van live of gelogde controllerinvoer. Slots 0 en 1 staan standaard op **Generieke joystick** (en slots 2–5 op **Geen**), en elk slot kan worden omgezet naar een specifieke controllerindeling zoals een Xbox- of PlayStation-controller.

<img src="/img/more-features/driver-station/nl/driver-station-7.webp" alt="Tabblad Joysticks in de standaard Driver Station-indeling" />

### Batterijstatistieken {#battery-stats}

Het tabblad **Batterijstatistieken** is een 📊 [Statistieken](/tab-reference/statistics)-weergave met het verdelingshistogram (`0–20 V`, stapgrootte `0,5 V`) en samenvattende statistieken voor de batterijspanning tijdens alle **ingeschakelde** perioden in het logbestand.

<img src="/img/more-features/driver-station/nl/driver-station-8.webp" alt="Tabblad Batterijstatistieken in de standaard Driver Station-indeling" />

### Gebruiksstatistieken {#utilization-stats}

Het tabblad **Gebruiksstatistieken** is een 📊 [Statistieken](/tab-reference/statistics)-weergave met het verdelingshistogram (`0–100%`, stapgrootte `5%`) en samenvattende statistieken tijdens **ingeschakelde** perioden voor het gebruik van robot-CPU en DS-CPU, met **CAN-bus 0** tot en met **CAN-bus 4** vooraf geladen en standaard verborgen.

<img src="/img/more-features/driver-station/nl/driver-station-9.webp" alt="Tabblad Gebruiksstatistieken in de standaard Driver Station-indeling" />
