import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# 👀 Terrain 3D {#3d-field}

L'onglet Terrain 3D affiche votre robot et le terrain en trois dimensions. Il fonctionne avec des poses 2D classiques, mais il prend tout son sens pour les calculs en 3D, comme la localisation par AprilTags. Vous disposez de plusieurs modes de caméra (relatif au terrain, relatif au robot ou fixe), et [AdvantageScope XR](advantagescope-xr) vous permet même d'afficher la scène en réalité augmentée. La chronologie indique quand le robot est activé et sert à naviguer dans le journal.

<img src="/img/tab-reference/3d-field/3d-field-1.webp" alt="Exemple d'onglet Terrain 3D" />

_L'interface en anglais est illustrée ci-dessus._

<details>
<summary>Contrôles de la chronologie</summary>

La chronologie sert à piloter la lecture et la visualisation. Cliquez dessus pour sélectionner un instant précis, et faites un clic droit pour le désélectionner. L'instant choisi est synchronisé dans tous les onglets, ce qui vous permet de retrouver facilement ce moment dans d'autres vues.

Les zones jaunes correspondent au mode autonome, les zones bleues au mode téléopéré et les zones grises au mode utilitaire.

Pour zoomer, placez le curseur sur la chronologie et utilisez la molette vers le haut ou vers le bas. Vous pouvez aussi sélectionner une plage en cliquant et en faisant glisser tout en maintenant la touche `Shift` enfoncée. Déplacez-vous vers la gauche ou la droite par défilement horizontal (sur les appareils compatibles) ou en cliquant-glissant sur la chronologie. Lors d'une connexion en direct, faire défiler vers la gauche déverrouille le suivi de l'instant actuel, et revenir complètement à droite le verrouille à nouveau. Appuyez sur `Ctrl+\` pour zoomer sur la période où le robot est activé.

<img src="/img/tab-reference/timeline.webp" alt="Chronologie" />

</details>

:::warning Terrain FTC 2026-2027
Le modèle du terrain FTC 2026-2027 n'inclut pas d'AprilTags fixes, car leur position sur la structure (_hive_) peut changer en cours de match. Vous pouvez publier un `Pose3d[]` et un `number[]` pour afficher dynamiquement des objets AprilTag sur le terrain. La taille d'AprilTag à utiliser pour ce terrain est de **3,25 po**.
:::

:::warning Terrain FRC 2026
Le modèle du terrain FRC 2026 reprend la disposition des AprilTags du terrain **soudé** (_welded_). Les différences avec le terrain AndyMark sont minimes, mais vous remarquerez peut-être de légers décalages (environ 0,5 pouce) en visualisant des poses d'AprilTags basées sur la disposition AndyMark.
:::

## Ajout d'objets {#adding-objects}

Pour commencer, faites glisser un champ dans la section « Poses ». Vous pouvez supprimer un objet avec le bouton `X`, ou le masquer temporairement en cliquant sur l'icône d'œil ou en double-cliquant sur son nom. Pour tout effacer d'un coup, cliquez sur la corbeille à côté du titre de la section, puis sur `Tout effacer`. Vous pouvez aussi réorganiser les objets dans la liste par glisser-déposer.

**Pour personnaliser un objet, cliquez sur son icône colorée ou faites un clic droit sur le nom du champ.** AdvantageScope propose de nombreux types d'objets, souvent personnalisables (par exemple pour changer leur couleur ou le modèle du robot). Certains objets doivent obligatoirement être ajoutés comme enfants d'un objet existant.

:::tip
Cliquez sur l'icône `?` pour consulter la liste complète des types d'objets pris en charge, les types de données compatibles et savoir lesquels doivent être ajoutés en tant qu'enfants.
:::

:::info
AdvantageScope prend en charge plusieurs tailles d'AprilTags pour les terrains FTC. Cette taille correspond à la **longueur du côté du carré noir de l'AprilTag**, sans compter la bordure blanche obligatoire.
:::

## Format des données {#data-format}

Publiez vos données géométriques sous forme de _struct_ ou de _protobuf_ encodés en octets. Plusieurs types géométriques 2D et 3D sont pris en charge, notamment `Pose2d`, `Pose3d`, `Translation2d` et `Translation3d`.

De nombreuses bibliothèques gèrent le format _struct_, dont WPILib et AdvantageKit. L'exemple ci-dessous montre comment enregistrer des poses 3D.

<Tabs groupId="library">
<TabItem value="wpilib-java" label="Java" default>

```java
Pose3d poseA = new Pose3d();
Pose3d poseB = new Pose3d();

Telemetry.log("MyPose", poseA);
Telemetry.log("MyPoseArray", new Pose3d[] {poseA, poseB});
```

</TabItem>
<TabItem value="wpilib-cpp" label="C++">

```cpp
wpi::math::Pose3d poseA;
wpi::math::Pose3d poseB;

wpi::telemetry::Log("MyPose", poseA);
wpi::telemetry::Log("MyPoseArray", std::vector{poseA, poseB});
```

</TabItem>
<TabItem value="wpilib-python" label="Python">

```python
from wpimath import Pose3d
import telemetry

pose_a = Pose3d()
pose_b = Pose3d()

telemetry.log("MyPose", pose_a)
telemetry.log("MyPoseArray", [pose_a, pose_b], element_type=Pose3d)
```

</TabItem>
<TabItem value="advantagekit" label="AdvantageKit">

```java
Pose3d poseA = new Pose3d();
Pose3d poseB = new Pose3d();

Logger.recordOutput("MyPose", poseA);
Logger.recordOutput("MyPoseArray", poseA, poseB);
Logger.recordOutput("MyPoseArray", new Pose3d[] {poseA, poseB});
```

</TabItem>
<TabItem value="ftcdashboard" label="FTC Dashboard">

```java
// Ce protocole ne prend pas en charge le format struct moderne, mais les valeurs
// de pose peuvent être publiées à l'aide de champs distincts portant les
// suffixes "x", "y" et "heading" (comme ci-dessous) :
TelemetryPacket packet = new TelemetryPacket();
packet.put("Pose x", 6.3); // Pouces
packet.put("Pose y", 2.8); // Pouces
packet.put("Pose heading", 3.14); // Radians

// Sinon, les caps peuvent être publiés en degrés
packet.put("Pose heading (deg)", 180.0); // Degrés
```

</TabItem>
</Tabs>

## Mécanismes et composants {#mechanisms-and-components}

Vous pouvez visualiser vos mécanismes à l'aide de mécanismes 2D ou de composants 3D articulés.

### Mécanismes 2D {#2d-mechanisms}

Pour afficher un mécanisme enregistré avec [`Mechanism2d`](https://docs.wpilib.org/fr/stable/docs/software/dashboards/glass/mech2d-widget.html), glissez le champ du mécanisme sur un objet robot ou fantôme existant. Le mécanisme est alors projeté sous forme de boîtes simples sur le plan XZ ou YZ du robot, comme ci-dessous. Cliquez sur l'icône d'engrenage ou faites un clic droit sur le nom du champ pour passer du plan XZ au plan YZ. L'origine du robot est centrée sur le bord inférieur du mécanisme.

<img src="/img/tab-reference/3d-field/3d-field-2.webp" alt="Mécanisme 2D" />

### Composants 3D {#3d-components}

:::warning
Configurer des composants 3D peut être long et complexe. Si vous cherchez une solution plus rapide pour afficher vos mécanismes sur le terrain 3D, pensez plutôt à utiliser `Mechanism2d` comme expliqué ci-dessus.
:::

Pour animer des composants articulés, enregistrez une série de poses 3D représentant la position de chaque pièce par rapport au robot. Ajoutez ces poses à un objet robot ou fantôme existant, puis réglez le type d'objet sur « Composant ».

Chaque composant bouge ainsi indépendamment (chariot d'élévateur, bras, pince, etc.). Si vous utilisez AdvantageKit, la méthode [`generate3dMechanism()`](https://docs.advantagekit.org/data-flow/supported-types#mechanisms-output-only) convertit directement un `Mechanism2d` en un tableau de `Pose3d`. Pour savoir comment configurer les modèles de robot avec composants, consultez [Ressources personnalisées](/more-features/custom-assets).

<img src="/img/tab-reference/3d-field/3d-field-3.webp" alt="Mécanisme 3D" />

## Objets d'éléments de jeu {#game-piece-objects}

Chaque terrain propose des objets d'éléments de jeu qui s'affichent à l'endroit exact indiqué par le code du robot. C'est très pratique pour :

- animer simplement le déroulement de routines autonomes en simulation;
- visualiser les éléments de jeu détectés sur le terrain;
- indiquer où se trouve un élément de jeu à l'intérieur du robot;
- tracer des trajectoires de tir calculées par la physique.

Vous pouvez aussi afficher l'état d'un élément de jeu dans le robot à partir d'un capteur. Par exemple, sur un robot 2024, un capteur photoélectrique (_beam break_) dans le convoyeur peut déclencher l'affichage d'une note (comme ci-dessous).

<details>
<summary>Exemple de code</summary>

Le projet d'exemple KitBot 2024 d'AdvantageKit montre comment créer une [commande](https://github.com/Mechanical-Advantage/AdvantageKit/blob/18a0219f60108e3dc1e8512d59fcba0e657770af/example_projects/kitbot_2024/src/main/java/frc/robot/util/NoteVisualizer.java) qui anime le trajet d'une note du robot jusqu'au haut-parleur. Cette commande est appelée dans la [séquence de tir](https://github.com/Mechanical-Advantage/AdvantageKit/blob/18a0219f60108e3dc1e8512d59fcba0e657770af/example_projects/kitbot_2024/src/main/java/frc/robot/subsystems/launcher/Launcher.java#L73) standard pour lancer l'animation à chaque tir. [Cette vidéo](https://youtube.com/shorts/-HxfDo9f19U?feature=share) illustre comment ces animations permettent de visualiser des routines autonomes sur plusieurs jeux.

</details>

<img src="/img/tab-reference/3d-field/3d-field-4.webp" alt="Visualisation de la note du KitBot 2024" />

## Options de caméra {#camera-options}

Faites un clic droit sur la vue 3D pour changer de mode de caméra. Chaque fenêtre détachée garde son propre mode et sa propre position de caméra, ce qui permet de créer facilement des vues multi-caméras.

:::info
Faites un clic droit sur la vue 3D et sélectionnez « Définir le champ de vision » pour ajuster l'angle de vue (FOV) des caméras orbitales et du poste de pilotage.
:::

### Orbiter autour du terrain {#orbit-field}

C'est le mode par défaut : vous déplacez la caméra librement autour du terrain. Maintenez **clic gauche + glisser** pour pivoter, **clic droit + glisser** pour vous déplacer latéralement, et utilisez la **molette** pour zoomer ou dézoomer.

:::tip
Vous pouvez aussi piloter la caméra au clavier : **WASD** pour vous déplacer horizontalement, **IJKL** pour pivoter, et **E** / **Q** pour monter ou descendre.
:::

### Orbiter autour du robot {#orbit-robot}

Ce mode reprend les mêmes commandes que « Orbiter autour du terrain », mais la caméra reste verrouillée sur le robot afin de suivre ses déplacements en continu.

### Poste de pilotage {#driver-station}

Ce mode place la caméra derrière l'un des postes de pilotage, à hauteur d'yeux. Choisissez manuellement un poste ou sélectionnez « Auto » pour utiliser l'alliance et le numéro de poste enregistrés dans le journal.

:::warning
La sélection automatique du numéro de poste peut être inexacte avec les journaux produits par AdvantageKit 2023 ou une version antérieure.
:::

### Caméra fixe {#fixed-camera}

Chaque modèle de robot intègre des caméras fixes (caméras de vision ou de pilotage) avec leur propre position, format d'image et champ de vision. Ces vues sont très utiles pour vérifier la détection par vision ou simuler le point de vue du pilote, comme ci-dessous.

<img src="/img/tab-reference/3d-field/3d-field-5.webp" alt="Caméra fixe" />

Vous pouvez également ajouter des objets de type « Caméra » à la liste « Poses » à l'aide de champs `Pose3d` ou `Transform3d` (par exemple pour des caméras mobiles montées sur une tourelle ou un capot de lanceur, ou pour plusieurs caméras de vision). Chaque caméra apparaît dans le menu contextuel de la caméra (clic droit) avec un champ de vision et un format d'image configurables, et accepte des éléments enfants de type « Cible de vision ».

:::info
Comme pour les autres données de pose, les poses de type « Caméra » doivent être _relatives au terrain_, et non relatives au robot.
:::

## Configuration {#configuration}

Choisissez le modèle du terrain dans le menu déroulant. Tous les jeux FRC et FTC récents sont disponibles. Sur un appareil aux performances graphiques modestes, nous vous conseillons d'utiliser les terrains « Permanent ». Les terrains « Axes » n'affichent que les axes XYZ à l'origine avec un simple contour du terrain pour garder l'échelle.

:::info
Vous pouvez personnaliser le système de coordonnées utilisé dans cet onglet. Consultez la page [Systèmes de coordonnées](/more-features/coordinate-systems) pour en savoir plus.
:::

### Modes de rendu {#rendering-modes}

Le terrain 3D propose trois modes de rendu :

- **Cinématique (à gauche) :** affiche les ombres, l'éclairage avancé, les reflets et des modèles 3D très détaillés pour un rendu réaliste. Demande une carte graphique assez puissante.
- **Standard (au centre) :** le mode par défaut, avec un éclairage minimal et des modèles 3D simplifiés. Fonctionne sans problème sur la plupart des ordinateurs.
- **Basse consommation (à droite) :** réduit la fréquence d'images, la résolution et le niveau de détail afin d'économiser la batterie et d'offrir un affichage plus fluide sur les machines peu puissantes.

<img src="/img/tab-reference/3d-field/3d-field-6.webp" alt="Comparaison des modes de rendu" />

Pour changer le mode de rendu, ouvrez les préférences via `App` > `Afficher les préférences...` (Windows/Linux) ou `AdvantageScope` > `Paramètres...` (macOS). L'option « Mode 3D (batterie) » permet d'imposer un autre mode lorsque votre ordinateur portable n'est pas branché sur secteur, par exemple pour économiser la batterie en compétition.

<img src="/img/prefs_fr.webp" alt="Schéma des préférences" height="450" />
