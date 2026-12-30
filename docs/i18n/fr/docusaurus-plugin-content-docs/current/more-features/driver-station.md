---
sidebar_position: 3
sidebar_label: "🎮 Console de pilotage FIRST"
---

# 🎮 Console de pilotage _FIRST_ {#first-driver-station}

AdvantageScope s'intègre étroitement à la [console de pilotage *FIRST*®](https://docs.wpilib.org/en/stable/docs/software/firstdriverstation) afin de simplifier la surveillance en direct des matchs et l'analyse des journaux après match. Vous pouvez l'utiliser aussi bien directement dans la console de pilotage _FIRST_ (via [AdvantageScope Lite](/more-features/advantagescope-lite)) que dans l'application de bureau d'AdvantageScope.

## Accéder à AdvantageScope depuis la console de pilotage {#accessing-from-ds}

[AdvantageScope Lite](/more-features/advantagescope-lite) est intégré à la console de pilotage _FIRST_ et ne nécessite aucune installation séparée. Pour l'ouvrir, cliquez sur l'icône ⚙️ dans la console de pilotage _FIRST_ et sélectionnez **Open Log Viewer in Browser**, ou accédez directement à `http://localhost:6768/ascope`.

<img src="/img/tutorials/taking-control-1.webp" alt="Ouverture d'AdvantageScope Lite depuis la console de pilotage FIRST" />

Lorsque vous lancez AdvantageScope depuis la console de pilotage _FIRST_ :

- AdvantageScope se connecte automatiquement en direct à la console de pilotage et s'ouvre avec la [disposition par défaut de la console de pilotage](#default-layout).
- Les fichiers `.wpilog` enregistrés par la console de pilotage peuvent être ouverts depuis `Fichier` > `Ouvrir un ou plusieurs journaux...`, et les fichiers journaux externes de la console de pilotage peuvent être ouverts par glisser-déposer dans la fenêtre.
- La disposition peut être réinitialisée à tout moment via `Onglets` > `Rétablir la disposition par défaut`.
- La langue de l'interface peut être modifiée dans `App` > `Définir la langue`, et elle respecte automatiquement le paramètre **Forcer l'anglais** de la console de pilotage lorsqu'il est activé.

## Utiliser l'application de bureau {#desktop-application}

L'application de bureau d'AdvantageScope prend entièrement en charge les données en direct ainsi que les journaux enregistrés de la console de pilotage :

- Lorsque vous utilisez AdvantageScope sur le même ordinateur que la console de pilotage _FIRST_, cliquez sur `Fichier` > `Se connecter à la console de pilotage` (ou appuyez sur `Ctrl+Option+Maj+K` sur macOS / `Ctrl+Alt+Maj+K` sur Windows/Linux) pour recevoir en direct les diagnostics de la DS sans aucune configuration.
- La connexion en direct à la console de pilotage _FIRST_ ou l'ouverture d'un fichier `.wpilog` qu'elle a enregistré vous propose automatiquement d'utiliser une fenêtre dédiée dotée de la disposition par défaut de la console de pilotage (ou de réutiliser une fenêtre existante dotée de cette disposition).
- Toute fenêtre de bureau peut être basculée manuellement vers la disposition de la console de pilotage via `Fichier` > `Rétablir la disposition DS`.
- Les journaux de la console de pilotage peuvent être fusionnés avec des fichiers `.wpilog` du robot via `Fichier` > `Ajouter de nouveaux journaux...` avec alignement automatique des horodatages, ce qui vous permet de comparer directement la télémétrie du robot aux métriques réseau, à la tension de la batterie ou aux événements FMS. Consultez le tutoriel 🕹️ [Prendre le contrôle](/tutorials/taking-control) pour un guide étape par étape.

## Disposition par défaut de la console de pilotage {#default-layout}

La disposition intégrée de la console de pilotage comprend des onglets préconfigurés adaptés aux champs enregistrés par la console de pilotage _FIRST_. Chaque onglet utilise des alias lisibles pour les signaux les plus courants.

:::tip
Plusieurs onglets incluent des champs de diagnostic supplémentaires qui sont **masqués par défaut** afin de garder la vue initiale claire. Cliquez sur l'icône en forme d'œil à côté d'un champ masqué dans la liste des sources pour l'afficher.
:::

### Aperçu {#overview}

L'onglet **Aperçu** est un 📉 [Graphique linéaire](/tab-reference/line-graph) offrant une vue d'ensemble de l'état du robot tout au long d'un match. La tension de la batterie (`0–20 V`) est tracée sur l'axe de gauche et l'utilisation du CPU du robot (`0–100 %`) sur l'axe de droite. En bas, les champs discrets mettent en évidence l'état du robot, les baisses de tension (_brownouts_), les défauts du _watchdog_, les arrêts d'urgence, l'état de connexion FMS et les alertes actives de la console de pilotage regroupées par gravité.

<img src="/img/more-features/driver-station/fr/driver-station-1.webp" alt="Onglet Aperçu dans la disposition par défaut de la console de pilotage" />

### Console {#console}

L'onglet **Console** est une vue 💬 [Console](/tab-reference/console) liée à `DS:/Dscomm/Console` qui affiche la sortie de console du robot et les messages d'événements de la console de pilotage. La mise en évidence des avertissements et des erreurs est activée par défaut, avec une prise en charge complète des [séquences d'échappement ANSI](/tab-reference/console#ansi-formatting). Cliquer sur n'importe quelle ligne déplace la chronologie synchronisée de tous les onglets à cet horodatage.

<img src="/img/more-features/driver-station/fr/driver-station-2.webp" alt="Onglet Console dans la disposition par défaut de la console de pilotage" />

### Alimentation {#power}

L'onglet **Alimentation** est un 📉 [Graphique linéaire](/tab-reference/line-graph) axé sur la consommation électrique et la stabilité de la tension. La tension de la batterie (`0–20 V`) s'affiche sur l'axe de gauche face aux courants individuels des 24 canaux de distribution d'alimentation (`0–80 A`) sur l'axe de droite, avec des indicateurs discrets en bas pour les baisses de tension et les avertissements de batterie haute tension.

<img src="/img/more-features/driver-station/fr/driver-station-3.webp" alt="Onglet Alimentation dans la disposition par défaut de la console de pilotage" />

### Communication {#communication}

L'onglet **Communication** est un 📉 [Graphique linéaire](/tab-reference/line-graph) destiné à diagnostiquer l'état du réseau entre la console de pilotage, le robot, la radio et le FMS. Le temps aller-retour des paquets (`ms`) est tracé sur l'axe de gauche et les paquets perdus sur l'axe de droite, avec des pistes discrètes suivant la connexion TCP au robot, la disponibilité du code du robot et la connexion FMS. Le temps aller-retour FMS, les paquets perdus FMS ainsi que l'accessibilité par _ping_ du robot, de la radio et du FMS sont également préchargés et masqués par défaut.

<img src="/img/more-features/driver-station/fr/driver-station-4.webp" alt="Onglet Communication dans la disposition par défaut de la console de pilotage" />

### Système {#system}

L'onglet **Système** est un 📉 [Graphique linéaire](/tab-reference/line-graph) surveillant les ressources de calcul et de mémoire du contrôleur du robot et de l'ordinateur de la console de pilotage. L'utilisation du CPU du robot, du CPU de la DS et de la mémoire de la DS (`0–100 %`) s'affiche sur l'axe de gauche, parallèlement à la mémoire vive disponible du robot (`GB`) sur l'axe de droite. Le niveau de batterie de la DS et le stockage libre du robot sont préchargés et masqués par défaut.

<img src="/img/more-features/driver-station/fr/driver-station-5.webp" alt="Onglet Système dans la disposition par défaut de la console de pilotage" />

### CAN {#can}

L'onglet **CAN** est un 📉 [Graphique linéaire](/tab-reference/line-graph) affichant l'utilisation (`0–100 %`) sur l'axe de gauche pour **Bus CAN 0** à **Bus CAN 4**, ce qui permet de repérer facilement une saturation du bus ou des pics de trafic lors d'une forte sollicitation des mécanismes.

<img src="/img/more-features/driver-station/fr/driver-station-6.webp" alt="Onglet CAN dans la disposition par défaut de la console de pilotage" />

### Manettes {#joysticks}

L'onglet **Manettes** est une vue 🎮 [Manettes](/tab-reference/joysticks) permettant de rejouer les entrées de manette en direct ou enregistrées. Les emplacements 0 et 1 utilisent **Manette générique** par défaut (les emplacements 2 à 5 étant réglés sur **Aucun**), et chaque emplacement peut être associé à une disposition spécifique telle qu'une manette Xbox ou PlayStation.

<img src="/img/more-features/driver-station/fr/driver-station-7.webp" alt="Onglet Manettes dans la disposition par défaut de la console de pilotage" />

### Statistiques de batterie {#battery-stats}

L'onglet **Statistiques de batterie** est une vue 📊 [Statistiques](/tab-reference/statistics) présentant l'histogramme de distribution (`0–20 V`, pas de `0,5 V`) et les métriques de synthèse de la tension de la batterie sur toutes les périodes **activées** du journal.

<img src="/img/more-features/driver-station/fr/driver-station-8.webp" alt="Onglet Statistiques de batterie dans la disposition par défaut de la console de pilotage" />

### Statistiques d'utilisation {#utilization-stats}

L'onglet **Statistiques d'utilisation** est une vue 📊 [Statistiques](/tab-reference/statistics) présentant l'histogramme de distribution (`0–100 %`, pas de `5 %`) et les métriques de synthèse pendant les périodes **activées** pour l'utilisation du CPU du robot et du CPU de la DS, avec **Bus CAN 0** à **Bus CAN 4** préchargés et masqués par défaut.

<img src="/img/more-features/driver-station/fr/driver-station-9.webp" alt="Onglet Statistiques d'utilisation dans la disposition par défaut de la console de pilotage" />
