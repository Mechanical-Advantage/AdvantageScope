---
sidebar_position: 12
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# 🔍 Metadate {#metadata}

Fila metadate afișează valorile publicate în tabelul ascuns „Metadata” (de exemplu, „/Telemetry/Metadata” prin API-ul `Telemetry` din WPILib sau „/Metadata”) sau prin AdvantageKit. Cheile de metadate sunt afișate în stânga, iar coloanele separă datele din surse diferite (de exemplu, Real și Reluare când folosești AdvantageKit).

<img src="/img/tab-reference/metadata-1.webp" alt="Prezentare generală a filei metadate" />

_Mai sus este prezentată interfața în limba engleză._

Codul de exemplu de mai jos arată cum poți înregistra metadatele.

<Tabs groupId="library">
<TabItem value="wpilib-java" label="Java" default>

În WPILib, înregistrează valorile în tabelul „Metadata” (publicat sub „/Telemetry/Metadata”) ca șiruri de caractere folosind clasa `Telemetry`.

```java
TelemetryTable metadata = Telemetry.getTable("Metadata");
metadata.log("RobotName", "Darwin");
metadata.log("Platform", "macOS");
```

</TabItem>
<TabItem value="wpilib-cpp" label="C++">

În WPILib, înregistrează valorile în tabelul „Metadata” (publicat sub „/Telemetry/Metadata”) ca șiruri de caractere folosind clasa `Telemetry`.

```cpp
wpi::telemetry::TelemetryTable& metadata = wpi::telemetry::GetTable("Metadata");
metadata.Log("RobotName", "Darwin");
metadata.Log("Platform", "macOS");
```

</TabItem>
<TabItem value="wpilib-python" label="Python">

În WPILib, înregistrează valorile în tabelul „Metadata” (publicat sub „/Telemetry/Metadata”) ca șiruri de caractere folosind modulul `telemetry`.

```python
import telemetry

metadata = telemetry.get_table("Metadata")
metadata.log("RobotName", "Darwin")
metadata.log("Platform", "macOS")
```

</TabItem>
<TabItem value="advantagekit" label="AdvantageKit">

În AdvantageKit, apelează metoda de mai jos înainte de a porni logger-ul. Metadatele sunt stocate separat pentru rularea reală și reluare, ca să le poți compara ușor.

```java
Logger.recordMetadata("RobotName", "Darwin");
Logger.recordMetadata("Platform", "macOS");
```

</TabItem>
</Tabs>
