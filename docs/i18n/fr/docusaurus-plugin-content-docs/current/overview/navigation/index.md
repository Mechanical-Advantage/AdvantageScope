# 🧭 Navigation dans l'application {#app-navigation}

La capture d'écran ci-dessous présente les principaux éléments de la fenêtre d'AdvantageScope. Son apparence exacte varie selon votre système d'exploitation.

<img src="/img/overview/navigation/navigation-1.webp" alt="Schéma de navigation" />

_L'interface en anglais est illustrée ci-dessus._

- En rouge, la [barre latérale](#sidebar) liste les champs disponibles.
- En marron, la [barre d'onglets](#tab-bar) regroupe les commandes de l'application et permet de passer d'une vue à l'autre.
- En bleu, le [volet de visualisation](#viewer-pane) affiche vos données.
- En vert, le [panneau de contrôle](#control-pane) permet de configurer la visualisation.

:::tip
Pour consulter plusieurs fichiers journaux en même temps, cliquez sur `Fichier` > `Nouvelle fenêtre`.
:::

## Barre latérale {#sidebar}

À gauche, la barre latérale affiche les tables et les champs disponibles. Les champs sélectionnables apparaissent en _italique_ et les tables intégrées (issues de WPILib ou d'AdvantageKit) sont <u>soulignées</u>. Cliquez sur la flèche pour déplier une table. **Faites glisser un champ** pour l'ajouter à une vue, ou **maintenez cmd/ctrl** tout en cliquant sur plusieurs champs avant de les faire glisser ensemble.

Pour trouver un champ rapidement, tapez son nom dans la zone de recherche. Une liste déroulante s'affiche : cliquez sur un résultat pour le mettre en surbrillance et y accéder directement dans la barre latérale.

Faites un clic droit sur n'importe quel champ ou table de la barre latérale pour copier son nom ou son chemin complet dans le presse-papiers. Lorsqu'un champ ou une table possède des équivalents associés dans AdvantageKit (`RealOutputs` / `ReplayOutputs`), Hoot Replay (`hoot_replay/`) ou des [journaux fusionnés](/overview/log-files#adding-new-logs) (`Log1`, `Log2`, etc.), le menu contextuel propose également **Aller aux éléments associés** ou **Sélectionner tous les éléments associés** afin de pouvoir les faire glisser ensemble.

:::info
Faites glisser le bord droit pour redimensionner ou masquer la barre latérale, ou double-cliquez dessus pour l'afficher ou la masquer.
:::

## Barre d'onglets {#tab-bar}

La barre d'onglets (en bleu) permet de naviguer entre vos différentes vues. Vous pouvez ouvrir cette documentation à tout moment en cliquant sur l'icône 📖 tout à gauche. Pour enregistrer la disposition actuelle de vos onglets et leurs réglages, cliquez sur `Fichier` > `Exporter la disposition...`. Pour en charger une depuis un fichier, cliquez sur `Fichier` > `Importer la disposition...`.

:::info
Vous pouvez réorganiser les onglets par glisser-déposer, ou les renommer via un clic droit puis `Renommer l'onglet`.
:::

Les boutons de navigation en haut (en vert) gèrent les onglets et la lecture :

- **Bouton Plus :** ouvre un menu pour ajouter un nouvel onglet.
- **Bouton Fenêtre :** détache l'onglet dans une nouvelle fenêtre, pratique pour afficher plusieurs vues côte à côte.
- **Bouton X :** ferme l'onglet actif.
- **Bouton Lecture :** lance et met en pause la lecture en temps réel. _Faites un clic droit pour changer la vitesse de lecture ou activer la boucle._

## Volet de visualisation {#viewer-pane}

Le volet de visualisation est la zone principale où s'affichent les données de chaque onglet. Consultez la référence des onglets pour découvrir le fonctionnement propre à chaque vue. Vous pouvez détacher ce volet dans une fenêtre séparée en cliquant sur le bouton Fenêtre dans la barre d'onglets.

## Panneau de contrôle {#control-pane}

Le panneau de contrôle sert à choisir les champs à afficher et à régler les options de la vue. Consultez la référence des onglets pour connaître les réglages propres à chaque type d'onglet.

Faites un clic droit sur n'importe quel élément d'une liste des sources (ou cliquez sur son icône colorée) pour personnaliser son apparence, ou utiliser **Afficher dans la barre latérale**, **Remplacer par un élément associé** ou **Ajouter des éléments associés** à partir de journaux de relecture ou de journaux fusionnés.

:::info
Faites glisser le bord supérieur pour redimensionner ou masquer le panneau de contrôle, ou double-cliquez dessus pour l'afficher ou la masquer.
:::
