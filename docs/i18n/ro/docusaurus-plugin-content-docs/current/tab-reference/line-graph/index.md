import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# 📉 Grafic liniar {#line-graph}

Graficul liniar este vizualizarea implicită în AdvantageScope și suportă atât câmpuri continue (numerice), cât și câmpuri discrete.

<img src="/img/tab-reference/line-graph/line-graph-1.webp" alt="Demonstrație grafic liniar" />

_Mai sus este prezentată interfața în limba engleză._

## Panoul de vizualizare {#viewer-pane}

Pentru a mări, plasează cursorul peste graficul principal și derulează în sus sau în jos. Poți selecta un interval și prin clic și tragere în timp ce ții apăsată tasta `Shift`. Mută-te la stânga și la dreapta prin derulare orizontală (pe dispozitivele suportate) sau prin clic și tragere pe grafic. Când ești conectat live, derularea spre stânga deblochează redarea de la timpul curent, iar derularea până la capăt în dreapta o blochează din nou la timpul curent.

Dacă dai clic pe grafic, selectezi un moment de timp, iar cu clic dreapta îl deselectezi. Valoarea fiecărui câmp la acel moment este afișată în legendă. Timpul selectat este sincronizat în toate filele, astfel încât să poți găsi rapid același moment și în alte vizualizări.

:::tip
Diferența (delta) dintre timpul selectat și cel peste care ții cursorul este afișată direct pe grafic, ca să poți măsura ușor intervalele de timp. Marcajele de timp sunt formatate conform preferinței [Marcaje de timp](/more-features/timestamps).
:::

## Panoul de control {#control-pane}

Pentru a începe, trage un câmp într-una dintre cele trei secțiuni (axa stângă, axa dreaptă sau câmpuri discrete). Șterge un câmp folosind butonul X sau ascunde-l temporar dând clic pe pictograma ochi ori dublu clic pe numele câmpului. Pentru a elimina toate câmpurile, dă clic pe cele trei puncte de lângă titlul axei și apoi pe `Elimină tot`. Poți reorganiza câmpurile în listă prin clic și tragere.

Poți personaliza culoarea și stilul liniei fiecărui câmp dând clic pe pictograma colorată sau clic dreapta pe numele câmpului.

Câmpurile numerice suportă trei stiluri de afișare:

- **În trepte (implicit):** Menține fiecare valoare constantă până la următoarea modificare.
- **Netezit:** Conectează eșantioanele înregistrate prin segmente liniare.
- **Puncte:** Afișează fiecare eșantion înregistrat ca un punct individual. Reține că sursele care publică date doar atunci când valorile se modifică (cum ar fi NetworkTables în mod implicit) vor afișa puncte numai acolo unde o valoare s-a modificat.

Câmpurile discrete suportă trei stiluri de afișare:

- **Dungi (implicit):** Afișează fiecare valoare ca o bară orizontală umbrită cu eticheta sa de text.
- **Grafic:** Desenează un contur binar sau de stare în trepte cu etichete de text.
- **Eșantioane:** Desenează o liniuță verticală pentru fiecare eșantion înregistrat (liniuțe pe toată înălțimea pentru modificări de valoare, liniuțe mai scurte pentru valori repetate), făcând ușor de observat cadența de publicare și pierderile de date.

:::tip
Pentru a suprapune modul robotului (autonom, teleoperat sau utilitar), dă clic pe cele trei puncte de lângă „Câmpuri discrete” și selectează `Afișează modul robotului`.

<img src="/img/tab-reference/line-graph/line-graph-2.webp" alt="Suprapunere mod robot" />

_Mai sus este prezentată interfața în limba engleză._
:::

### Ajustarea axelor {#adjusting-axes}

În mod implicit, fiecare axă își ajustează intervalul în funcție de datele vizibile. Pentru a dezactiva ajustarea automată și a bloca intervalul la valorile curente minimă și maximă, dă clic pe cele trei puncte de lângă titlul axei și apoi pe `Blochează axa`. Pentru a ajusta manual intervalul, alege `Editează intervalul` și introdu valorile dorite.

<img src="/img/tab-reference/line-graph/line-graph-3.webp" alt="Editarea intervalului axei" height="250" />

_Mai sus este prezentată interfața în limba engleză._

### Integrare și derivare {#integration-and-differentiation}

AdvantageScope poate integra sau deriva automat valorile. Timpul delta este măsurat întotdeauna în secunde. Dă clic pe cele trei puncte de lângă titlul axei și selectează `Derivează` sau `Integrează`.

:::info
Derivatele sunt calculate folosind [diferența finită](https://ro.wikipedia.org/wiki/Diferen%C8%9B%C4%83_finit%C4%83) a eșantioanelor adiacente. Integralele calculează aria de sub curba afișată: câmpurile `În trepte` folosesc [integrarea Riemann la stânga](https://en.wikipedia.org/wiki/Riemann_sum#Left_rule) (exactă chiar și atunci când eșantioanele duplicate sunt omise), în timp ce câmpurile `Netezit` și `Puncte` folosesc [integrarea trapezoidală](https://en.wikipedia.org/wiki/Trapezoidal_rule).
:::

## Alerte {#alerts}

Poți vizualiza datele din API-ul WPILib pentru [alerte](https://docs.wpilib.org/en/stable/docs/software/telemetry/persistent-alerts.html) trăgând grupul de alerte în secțiunea „Câmpuri discrete”. Mai jos este prezentat un exemplu de vizualizare.

<img src="/img/tab-reference/line-graph/line-graph-4.webp" alt="Vizualizare alerte" />

_Mai sus este prezentată interfața în limba engleză._

## Comenzi {#commands}

Poți vizualiza datele din `Scheduler`-ul WPILib Commands v3 trăgând câmpul `Scheduler` înregistrat în secțiunea „Câmpuri discrete”. Comenzile care rulează sunt redate ca blocuri pe axa timpului, cu comenzile copil imbricate grupate în interiorul comenzii părinte, etichetate cu numele fiecărei comenzi și cerințele de mecanisme. Legenda afișează numărul de comenzi active la momentul selectat sau peste care ții cursorul.

<img src="/img/tab-reference/line-graph/line-graph-5.webp" alt="Vizualizare comenzi" />

_Mai sus este prezentată interfața în limba engleză._

Dă clic pe pictograma colorată sau clic dreapta pe numele câmpului pentru a personaliza vizualizarea:

- **Adâncime:** Filtrează comenzile după adâncimea de imbricare (`Toate`, `Doar rădăcini`, `Adâncime 1`, `Adâncime 2` sau `Adâncime 3`).
- **Durată minimă:** Ascunde comenzile mai scurte decât pragul selectat (`Fără`, `20 ms`, `50 ms`, `100 ms`, `250 ms`, `500 ms` sau `1 s`).
- **Cerințe:** Filtrează după `Toate`, `Cu cerințe` sau `Fără cerințe`.
- **Schemă de culori:** Colorează comenzile `După mecanism` (comenzile cu un singur mecanism primesc o culoare consecventă per mecanism, iar comenzile fără cerințe sau cu mai multe cerințe folosesc o culoare neutră), `După adâncime` sau `După ordinea rulării`.
- **Afișează chenare:** Comută chenarele din jurul blocurilor de comenzi (`Da` sau `Nu`).
- **Comenzi implicite:** `Afișează` sau `Ascunde` comenzile implicite (ascunderea exclude și descendenții comenzilor implicite).

Pentru a publica datele din scheduler, înregistrează periodic `Scheduler.getDefault()` ca protobuf:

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
