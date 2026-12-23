import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# 📉 Graphique linéaire {#line-graph}

Le graphique linéaire est la vue par défaut dans AdvantageScope. Il prend en charge à la fois les champs continus (numériques) et les champs discrets.

<img src="/img/tab-reference/line-graph/line-graph-1.webp" alt="Démonstration du graphique linéaire" />

_L'interface en anglais est illustrée ci-dessus._

## Volet de visualisation {#viewer-pane}

Pour zoomer, placez le curseur sur le graphique principal et faites défiler vers le haut ou vers le bas. Vous pouvez aussi sélectionner une plage en cliquant et en faisant glisser tout en maintenant la touche `Shift` enfoncée. Pour vous déplacer vers la gauche ou la droite, faites défiler horizontalement (sur les appareils compatibles) ou cliquez et faites glisser sur le graphique. En mode en direct, faire défiler vers la gauche déverrouille la vue de l'heure actuelle, tandis que faire défiler complètement vers la droite la verrouille à nouveau.

Cliquer sur le graphique sélectionne un instant précis, et un clic droit le désélectionne. La valeur de chaque champ à cet instant s'affiche dans la légende. Comme l'heure sélectionnée est synchronisée entre tous les onglets, vous pouvez retrouver ce même moment en un coup d'œil dans les autres vues.

:::tip
L'écart entre l'instant sélectionné et celui survolé s'affiche en superposition sur le graphique, ce qui facilite la mesure des durées. Le format des horodatages dépend de la préférence [Horodatages](/more-features/timestamps).
:::

## Panneau de contrôle {#control-pane}

Pour commencer, faites glisser un champ vers l'une des trois sections (axe gauche, axe droit ou champs discrets). Vous pouvez supprimer un champ avec le bouton X, ou le masquer temporairement en cliquant sur l'icône d'œil ou en double-cliquant sur son nom. Pour tout retirer, cliquez sur les trois points à côté du titre de l'axe, puis sur `Tout effacer`. Vous pouvez également réorganiser les champs dans la liste par glisser-déposer.

Personnalisez la couleur et le style de ligne de chaque champ en cliquant sur l'icône colorée ou en faisant un clic droit sur son nom.

Les champs numériques prennent en charge trois styles d'affichage :

- **En escalier (par défaut) :** maintient chaque valeur constante jusqu'au changement suivant.
- **Lissé :** relie les échantillons enregistrés par des segments linéaires.
- **Points :** trace chaque échantillon enregistré comme un point individuel. Notez que les sources qui ne publient des données que lorsque les valeurs changent (comme NetworkTables par défaut) n'afficheront des points qu'aux endroits où une valeur a changé.

Les champs discrets prennent en charge trois styles d'affichage :

- **Bandes (par défaut) :** affiche chaque valeur sous forme de barre horizontale ombrée avec son étiquette de texte.
- **Graphique :** trace un contour binaire ou d'état en escalier avec des étiquettes de texte.
- **Échantillons :** trace un trait vertical pour chaque échantillon enregistré (traits pleine hauteur pour les changements de valeur, traits plus courts pour les valeurs répétées), ce qui permet de repérer facilement la cadence de publication et les pertes de données.

:::tip
Pour superposer le mode du robot (autonome, téléopéré ou utilitaire), cliquez sur les trois points à côté de « Champs discrets », puis sur `Afficher le mode du robot`.

<img src="/img/tab-reference/line-graph/line-graph-2.webp" alt="Superposition du mode robot" />

_L'interface en anglais est illustrée ci-dessus._
:::

### Réglage des axes {#adjusting-axes}

Par défaut, chaque axe adapte son échelle aux données visibles. Pour désactiver cette mise à l'échelle automatique et figer l'axe sur ses bornes minimale et maximale actuelles, cliquez sur les trois points à côté du titre de l'axe, puis sur `Verrouiller l'axe`. Pour définir l'échelle manuellement, choisissez `Modifier la plage` et saisissez les valeurs souhaitées.

<img src="/img/tab-reference/line-graph/line-graph-3.webp" alt="Édition de la plage de l'axe" height="250" />

_L'interface en anglais est illustrée ci-dessus._

### Intégration et dérivation {#integration-and-differentiation}

AdvantageScope peut calculer automatiquement l'intégrale ou la dérivée de vos valeurs, le pas de temps étant toujours mesuré en secondes. Cliquez sur les trois points à côté du titre de l'axe, puis sélectionnez `Différencier` ou `Intégrer`.

:::info
Les dérivées sont calculées par [différence finie](https://fr.wikipedia.org/wiki/Diff%C3%A9rence_finie) entre échantillons adjacents. Les intégrales calculent l'aire sous la courbe affichée : les champs `En escalier` utilisent l'[intégration de Riemann à gauche](https://fr.wikipedia.org/wiki/Somme_de_Riemann) (exacte même lorsque des échantillons en double sont omis), tandis que les champs `Lissé` et `Points` utilisent la [méthode des trapèzes](https://fr.wikipedia.org/wiki/M%C3%A9thode_des_trap%C3%A8zes).
:::

## Alertes {#alerts}

Les données de l'API d'[alertes](https://docs.wpilib.org/fr/stable/docs/software/telemetry/persistent-alerts.html) de WPILib peuvent être visualisées en faisant glisser le groupe d'alertes dans la section « Champs discrets ». Voici un exemple d'affichage ci-dessous.

<img src="/img/tab-reference/line-graph/line-graph-4.webp" alt="Visualisation des alertes" />

_L'interface en anglais est illustrée ci-dessus._

## Commandes {#commands}

Les données du `Scheduler` de WPILib Commands v3 peuvent être visualisées en faisant glisser le champ `Scheduler` enregistré dans la section « Champs discrets ». Les commandes en cours d'exécution s'affichent sous forme de blocs chronologiques, avec les commandes enfants imbriquées dans leur commande parente et étiquetées avec le nom et les exigences de mécanisme de chaque commande. La légende indique le nombre de commandes actives à l'instant sélectionné ou survolé.

<img src="/img/tab-reference/line-graph/line-graph-5.webp" alt="Visualisation des commandes" />

_L'interface en anglais est illustrée ci-dessus._

Cliquez sur l'icône colorée ou faites un clic droit sur le nom du champ pour personnaliser l'affichage :

- **Profondeur :** Filtre les commandes selon leur profondeur d'imbrication (`Toutes`, `Racines uniquement`, `Profondeur 1`, `Profondeur 2` ou `Profondeur 3`).
- **Durée minimale :** Masque les commandes plus courtes que le seuil sélectionné (`Aucune`, `20 ms`, `50 ms`, `100 ms`, `250 ms`, `500 ms` ou `1 s`).
- **Exigences :** Filtre selon `Toutes`, `Avec exigences` ou `Sans exigences`.
- **Palette de couleurs :** Colore les commandes `Par mécanisme` (les commandes n'exigeant qu'un seul mécanisme reçoivent une couleur constante par mécanisme, tandis que celles sans exigence ou avec plusieurs exigences utilisent une couleur neutre), `Par profondeur` ou `Par ordre d'exécution`.
- **Afficher les bordures :** Active ou désactive les bordures autour des blocs de commande (`Oui` ou `Non`).
- **Commandes par défaut :** Choisissez `Afficher` ou `Masquer` pour les commandes par défaut (les masquer exclut également leurs commandes descendantes).

Pour publier les données de l'ordonnanceur, enregistrez périodiquement `Scheduler.getDefault()` au format protobuf :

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
