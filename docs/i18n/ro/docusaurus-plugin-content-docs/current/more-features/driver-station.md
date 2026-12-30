---
sidebar_position: 3
sidebar_label: "🎮 FIRST Driver Station"
---

# 🎮 _FIRST_ Driver Station {#first-driver-station}

AdvantageScope se integrează strâns cu [*FIRST*® Driver Station](https://docs.wpilib.org/en/stable/docs/software/firstdriverstation) pentru a simplifica monitorizarea live a meciurilor și analiza logurilor după meci. Îl poți folosi atât direct în _FIRST_ Driver Station (prin [AdvantageScope Lite](/more-features/advantagescope-lite)), cât și prin aplicația desktop AdvantageScope.

## Accesarea AdvantageScope din Driver Station {#accessing-from-ds}

[AdvantageScope Lite](/more-features/advantagescope-lite) este inclus în _FIRST_ Driver Station și nu necesită nicio instalare separată. Ca să îl deschizi, dă clic pe pictograma ⚙️ din _FIRST_ Driver Station și selectează **Open Log Viewer in Browser**, sau accesează direct `http://localhost:6768/ascope`.

<img src="/img/tutorials/taking-control-1.webp" alt="Deschiderea AdvantageScope Lite din FIRST Driver Station" />

Când îl lansezi din _FIRST_ Driver Station:

- AdvantageScope se conectează automat live la Driver Station și se deschide cu [aranjamentul implicit Driver Station](#default-layout).
- Fișierele `.wpilog` salvate de Driver Station pot fi deschise din `Fișier` > `Deschide log(uri)...`, iar fișierele log externe de Driver Station pot fi deschise trăgându-le și plasându-le în fereastră.
- Aranjamentul poate fi restaurat oricând la valorile implicite prin `File` > `Resetează la aranjamentul implicit`.
- Limba interfeței poate fi schimbată din `Aplicație` > `Setare limbă` și respectă automat opțiunea **Forțare engleză** din Driver Station atunci când este activată.

## Utilizarea aplicației desktop {#desktop-application}

Aplicația desktop AdvantageScope oferă suport complet atât pentru date live de la Driver Station, cât și pentru loguri salvate de Driver Station:

- Când rulezi pe același computer ca _FIRST_ Driver Station, dă clic pe `Fișier` > `Conectează-te la Driver Station` (sau apasă `Ctrl+Option+Shift+K` pe macOS / `Ctrl+Alt+Shift+K` pe Windows/Linux) pentru a primi diagnostice DS live fără nicio configurare.
- Conectarea în timp real la _FIRST_ Driver Station sau deschiderea unui fișier `.wpilog` înregistrat de acesta te întreabă automat dacă vrei să folosești o fereastră dedicată cu aranjamentul implicit Driver Station (sau să reutilizezi o fereastră existentă cu aranjament DS).
- Orice fereastră desktop poate fi comutată manual la aranjamentul Driver Station din `Fișier` > `Resetează la aranjamentul DS`.
- Logurile Driver Station pot fi combinate cu fișiere `.wpilog` de pe robot prin `Fișier` > `Adaugă log(uri) noi...` cu aliniere automată a marcajelor de timp, permițându-ți să compari telemetria de pe robot direct cu metricile de rețea, tensiunea bateriei sau evenimentele FMS. Consultă tutorialul 🕹️ [Preluarea controlului](/tutorials/taking-control) pentru un ghid pas cu pas.

## Aranjamentul implicit Driver Station {#default-layout}

Aranjamentul integrat Driver Station include file preconfigurate adaptate câmpurilor înregistrate de _FIRST_ Driver Station. Fiecare filă folosește aliasuri ușor de citit pentru semnalele comune.

:::tip
Mai multe file includ câmpuri de diagnosticare suplimentare care sunt **ascunse implicit** pentru a păstra vizualizarea inițială aerisită. Dă clic pe pictograma ochi de lângă orice câmp ascuns din lista de surse pentru a-l afișa.
:::

### Prezentare generală {#overview}

Fila **Prezentare generală** este un 📉 [Grafic liniar](/tab-reference/line-graph) care oferă un rezumat de ansamblu al stării robotului pe parcursul unui meci. Tensiunea bateriei (`0–20 V`) este reprezentată pe axa din stânga, iar utilizarea CPU a robotului (`0–100%`) pe axa din dreapta. În partea de jos, câmpurile discrete evidențiază starea robotului, căderile de tensiune (brownout), erorile watchdog, opririle de urgență (E-Stop), starea conexiunii FMS și alertele active Driver Station grupate după severitate.

<img src="/img/more-features/driver-station/ro/driver-station-1.webp" alt="Fila Prezentare generală din aranjamentul implicit Driver Station" />

### Consolă {#console}

Fila **Consolă** este o vizualizare 💬 [Consolă](/tab-reference/console) legată la `DS:/Dscomm/Console` care afișează ieșirea din consolă a robotului și mesajele de evenimente Driver Station. Evidențierea avertismentelor și erorilor este activată implicit, alături de suport complet pentru [secvențe de escape ANSI](/tab-reference/console#ansi-formatting). Dacă dai clic pe orice linie, axa timpului sincronizată din toate filele sare la acel marcaj de timp.

<img src="/img/more-features/driver-station/ro/driver-station-2.webp" alt="Fila Consolă din aranjamentul implicit Driver Station" />

### Alimentare {#power}

Fila **Alimentare** este un 📉 [Grafic liniar](/tab-reference/line-graph) axat pe consumul de energie și stabilitatea tensiunii. Tensiunea bateriei (`0–20 V`) este afișată pe axa din stânga împreună cu curenții tuturor celor 24 de canale individuale de distribuție a energiei (`0–80 A`) pe axa din dreapta, cu indicatori discreți în partea de jos pentru căderi de tensiune și avertismente privind bateria cu tensiune ridicată.

<img src="/img/more-features/driver-station/ro/driver-station-3.webp" alt="Fila Alimentare din aranjamentul implicit Driver Station" />

### Comunicare {#communication}

Fila **Comunicare** este un 📉 [Grafic liniar](/tab-reference/line-graph) pentru diagnosticarea stării rețelei dintre Driver Station, robot, radio și FMS. Timpul dus-întors al pachetelor (`ms`) este reprezentat pe axa din stânga, iar pachetele pierdute pe axa din dreapta, cu benzi discrete care urmăresc conexiunea TCP cu robotul, starea de pregătire a codului robotului și conexiunea FMS. Timpul dus-întors FMS, pachetele pierdute FMS și disponibilitatea ping pentru robot, radio și FMS sunt, de asemenea, preîncărcate și ascunse implicit.

<img src="/img/more-features/driver-station/ro/driver-station-4.webp" alt="Fila Comunicare din aranjamentul implicit Driver Station" />

### Sistem {#system}

Fila **Sistem** este un 📉 [Grafic liniar](/tab-reference/line-graph) care monitorizează resursele de calcul și memorie atât pe controllerul robotului, cât și pe computerul Driver Station. Utilizarea CPU robot, CPU DS și memorie DS (`0–100%`) este afișată pe axa din stânga, alături de memoria RAM liberă a robotului (`GB`) pe axa din dreapta. Nivelul bateriei DS și stocarea liberă a robotului sunt preîncărcate și ascunse implicit.

<img src="/img/more-features/driver-station/ro/driver-station-5.webp" alt="Fila Sistem din aranjamentul implicit Driver Station" />

### CAN {#can}

Fila **CAN** este un 📉 [Grafic liniar](/tab-reference/line-graph) care afișează utilizarea (`0–100%`) pe axa din stânga pentru **Magistrală CAN 0** până la **Magistrală CAN 4**, ușurând identificarea saturării magistralei sau a vârfurilor de trafic în timpul activității intense a mecanismelor.

<img src="/img/more-features/driver-station/ro/driver-station-6.webp" alt="Fila CAN din aranjamentul implicit Driver Station" />

### Joystick-uri {#joysticks}

Fila **Joystick-uri** este o vizualizare 🎮 [Joystick-uri](/tab-reference/joysticks) pentru redarea intrărilor de controller live sau înregistrate. Sloturile 0 și 1 sunt setate implicit la **Joystick generic** (iar sloturile 2–5 la **Niciunul**), iar orice slot poate fi schimbat la o configurație specifică, cum ar fi un controller Xbox sau PlayStation.

<img src="/img/more-features/driver-station/ro/driver-station-7.webp" alt="Fila Joystick-uri din aranjamentul implicit Driver Station" />

### Statistici baterie {#battery-stats}

Fila **Statistici baterie** este o vizualizare 📊 [Statistici](/tab-reference/statistics) care afișează histograma de distribuție (`0–20 V`, pas de `0,5 V`) și metricile rezumative pentru tensiunea bateriei pe toate perioadele **activate** din log.

<img src="/img/more-features/driver-station/ro/driver-station-8.webp" alt="Fila Statistici baterie din aranjamentul implicit Driver Station" />

### Statistici utilizare {#utilization-stats}

Fila **Statistici utilizare** este o vizualizare 📊 [Statistici](/tab-reference/statistics) care afișează histograma de distribuție (`0–100%`, pas de `5%`) și metricile rezumative în perioadele **activate** pentru utilizarea CPU robot și CPU DS, cu **Magistrală CAN 0** până la **Magistrală CAN 4** preîncărcate și ascunse implicit.

<img src="/img/more-features/driver-station/ro/driver-station-9.webp" alt="Fila Statistici utilizare din aranjamentul implicit Driver Station" />
