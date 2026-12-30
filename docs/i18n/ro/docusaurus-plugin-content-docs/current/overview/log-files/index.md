# 📂 Fișiere de log {#log-files}

## Formate suportate {#supported-formats}

- **WPILOG (.wpilog)** - Produs de [înregistrarea de date integrată](https://docs.wpilib.org/en/stable/docs/software/telemetry/datalog.html) din WPILib, AdvantageKit și *FIRST*® Driver Station. [Jurnalizarea universală](/more-features/universal-logging) poate fi folosită pentru a captura loguri externe (de ex. loguri ale producătorilor) într-un fișier WPILOG.
- **Hoot (.hoot)** - Produs de [Signal Logger](https://pro.docs.ctr-electronics.com/en/latest/docs/api-reference/api-usage/signal-logging.html) Phoenix 6 de la CTRE.
- **REVLOG (.revlog)** - Produs de [`StatusLogger`](https://codedocs.revrobotics.com/java/com/revrobotics/util/statuslogger) de la REV Robotics.
- **Road Runner (.log)** - Produs de biblioteca [Road Runner](https://github.com/acmerobotics/road-runner) pentru _FIRST_ Tech Challenge.
- **CSV (.csv)** - Valori separate prin virgulă, care corespund formatului [exportat](/overview/log-files/export) de AdvantageScope în modurile „CSV (tabel)” sau „CSV (listă)”. Consultă [secțiunea de mai jos](#csv-formatting) pentru detalii.
- **Loguri NI Driver Station (.dslog și .dsevents)** - Format vechi (legacy), produs de [FRC Driver Station](https://docs.wpilib.org/en/2026/docs/software/driverstation/driver-station.html) de la NI (2010-2026). AdvantageScope caută automat fișierul log corespunzător la deschiderea oricărui tip de log.
- **RLOG (.rlog)** - Format vechi (legacy), produs de AdvantageKit 2022.

:::info
Fișierele log Hoot pot fi deschise numai după ce ești de acord cu [acordul de licență pentru utilizatorul final](https://raw.githubusercontent.com/CrossTheRoadElec/Phoenix-Releases/refs/heads/master/CTRE_LICENSE.txt) de la CTRE. AdvantageScope afișează o fereastră de confirmare pentru acești termeni când deschizi un fișier log Hoot pentru prima dată.
:::

## Deschiderea logurilor {#opening-logs}

În bara de meniu, dă clic pe `Fișier` > `Deschide log(uri)...`, apoi alege unul sau mai multe fișiere log de pe discul local. De asemenea, poți trage un fișier log din managerul de fișiere pe pictograma sau fereastra AdvantageScope pentru a-l deschide.

:::info
Dacă sunt deschise mai multe fișiere simultan, marcajele de timp vor fi aliniate automat. Acest lucru permite compararea ușoară a fișierelor log din mai multe surse. Consultă pagina despre [Marcaje de timp](/more-features/timestamps) pentru detalii despre opțiunile de afișare a marcajelor de timp.
:::

<img src="/img/overview/log-files/open-file-1.webp" alt="Deschiderea unui log salvat" />

_Mai sus este prezentată interfața în limba engleză._

## Adăugarea de loguri noi {#adding-new-logs}

După deschiderea unui fișier log, poți adăuga cu ușurință loguri suplimentare în vizualizare. Marcajele de timp vor fi realiniate automat pentru a se sincroniza cu datele existente.

În bara de meniu, dă clic pe `Fișier` > `Adaugă log(uri) noi...`, apoi alege unul sau mai multe fișiere log pentru a le adăuga la vizualizarea curentă. Câmpurile din fiecare log vor fi înregistrate în tabele denumite `Log0`, `Log1` etc.

:::tip
Pentru a compara rapid câmpurile corespondente între loguri combinate (sau loguri de replay), dă clic dreapta pe un câmp din [bara laterală](/overview/navigation#sidebar) sau dintr-o [listă de surse](/overview/navigation#control-pane) pentru a sări între echivalentele sale asociate, a le selecta, a le înlocui sau a le adăuga.
:::

## Aranjamentul Driver Station {#driver-station-layout}

AdvantageScope include un aranjament integrat conceput pentru vizualizarea logurilor și a datelor în timp real de la _FIRST_ Driver Station, cu file preconfigurate pentru metrici de prezentare generală, ieșirea din consolă, alimentare, comunicare, resurse de sistem, utilizarea magistralei CAN, joystick-uri și statistici. Consultă pagina [_FIRST_ Driver Station](/more-features/driver-station) pentru o prezentare completă a fiecărei file.

Când te conectezi în timp real la _FIRST_ Driver Station sau deschizi un fișier WPILOG generat de acesta pe desktop, AdvantageScope te întreabă dacă vrei să folosești o fereastră separată cu aranjamentul Driver Station. Orice fereastră poate fi comutată manual la acest aranjament dând clic pe `Fișier` > `Resetează la aranjamentul DS`. În [AdvantageScope Lite](/more-features/advantagescope-lite) pentru _FIRST_ Driver Station, acest aranjament este folosit implicit (și poate fi restaurat dând clic pe `Fișier` > `Resetează la aranjamentul implicit`).

## Descărcarea de pe robot {#downloading-from-the-robot}

<details>
<summary>Configurare</summary>

Deschide fereastra de preferințe dând clic pe `Aplicație` > `Afișează preferințele...` (Windows/Linux) sau `AdvantageScope` > `Setări...` (macOS). Actualizează adresa robotului și folderul de loguri.

<img src="/img/prefs_ro.webp" alt="Diagramă de preferințe" height="450" />
</details>

Dă clic pe `Fișier` > `Descarcă loguri...` pentru a deschide fereastra de descărcare. Descărcarea logurilor este suportată pe Systemcore și roboRIO. Odată conectat la robot, logurile disponibile sunt afișate cu cele mai noi în partea de sus, iar logurile de meci sunt evidențiate. Treci cu mouse-ul peste un log sau selectează-l pentru a previzualiza marcajul de timp, evenimentul și detaliile meciului în bara de jos, sau selectează mai multe loguri pentru a vedea numărul total și dimensiunea combinată.

Selectează unul sau mai multe fișiere sau foldere de log de descărcat (shift-clic pentru a selecta un interval, **cmd/ctrl + A** pentru a selecta tot sau **cmd/ctrl + shift + A** pentru a selecta toate logurile de meci). Apoi dă clic pe simbolul ↓ (sau apasă **Enter**) și selectează o locație de salvare.

:::tip
La descărcarea mai multor fișiere, AdvantageScope omite fișierele care există deja în folderul de destinație.
:::

<img src="/img/overview/log-files/open-file-2.webp" alt="Descărcarea fișierelor log" height="450" />

_Mai sus este prezentată interfața în limba engleză._

## Formatarea CSV {#csv-formatting}

Numele coloanelor CSV trebuie să fie fie „Timestamp, Key, Value”, fie „Timestamp, (Key), (Key), etc”. Valorile marcajelor de timp sunt în secunde. Lista de mai jos arată formatul așteptat al tipurilor comune de valori. Reține că exportul și reimportul datelor de log ca CSV este _cu pierderi_, deoarece CSV nu suportă tipuri complexe de câmpuri.

- **Booleene:** `true` sau `false`
- **Șiruri de caractere (Strings):** `"(valoare)"`
  - Exemplu: `"Salutare lume"`
- **Tablouri (Arrays):** `[(valoare); (valoare); (valoare)]`
  - Exemplu: `[1; 2; 3]`
- **Octeți (Bytes):** hexazecimal, separați prin `-`
  - Exemplu: `4d-41-36-33-32-38`
