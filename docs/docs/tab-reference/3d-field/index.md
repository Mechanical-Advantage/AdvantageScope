import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# 👀 3D Field {#3d-field}

The 3D field shows a 3D visualization of the robot and field. It can be used with regular 2D poses, but is especially helpful when working with 3D calculations (like localizing with AprilTags). Multiple camera views are available, including field relative, robot relative, and fixed. [AdvantageScope XR](advantagescope-xr) allows this tab to be visualized using augmented reality. The timeline shows when the robot is enabled and can be used to navigate through the log data.

<img src="/img/tab-reference/3d-field/3d-field-1.webp" alt="Example of 3D field tab" />

<details>
<summary>Timeline Controls</summary>

The timeline is used to control playback and visualization. Clicking on the timeline selects a time, and right-clicking deselects it. The selected time is synchronized across all tabs, making it easy to quickly find this location in other views.

Yellow sections indicate when the robot is autonomous, blue sections indicate when the robot is teleoperated, and gray sections indicate when the robot is in utility mode.

To zoom, place the cursor over the timeline and scroll up or down. A range can also be selected by clicking and dragging while holding `Shift`. Move left and right by scrolling horizontally (on supported devices), or by clicking and dragging on the timeline. When connected live, scrolling to the left unlocks from the current time, and scrolling all the way to the right locks to the current time again. Press `Ctrl+\` to zoom to the period where the robot is enabled.

<img src="/img/tab-reference/timeline.webp" alt="Timeline" />

</details>

:::warning FTC 2026-2027 Field
The 2026-2027 FTC field model does not include built-in AprilTags, as the locations of tags on the hive are expected to change during the match. Teams can publish a `Pose3d[]` and `number[]` to add dynamic AprilTag objects to the field. The correct AprilTag size for this field is **3.25 in**.
:::

:::warning FRC 2026 Field
The 2026 FRC field model is consistent with the AprilTag layout for the **welded** field. The differences between the welded and AndyMark fields are very minor, but there may be small (~0.5 inch) misalignments when visualizing AprilTag poses based on the AndyMark field layout.
:::

## Adding Objects {#adding-objects}

To get started, drag a field to the "Poses" section. Delete an object using the X button, or hide it temporarily by clicking the eye icon or double-clicking the field name. To remove all objects, click the trash can near the axis title and then `Clear All`. Objects can be rearranged in the list by clicking and dragging.

**To customize each object, click the colored icon or right-click on the field name.** AdvantageScope supports a large number of object types, many of which can be customized (such as changing colors and robot models). Some objects must be added as children to an existing object.

:::tip
To see a full list of supported object types, click the `?` icon. This list also includes the supported data types and whether the objects must be added as children.
:::

:::info
AdvantageScope supports several sizes of AprilTags for FTC fields. Sizes are measured as the **side length of the black section of the AprilTag**, not including the required white border.
:::

## Data Format {#data-format}

Geometry data should be published as a byte-encoded struct or protobuf. Various 2D and 3D geometry types are supported, including `Pose2d`, `Pose3d`, `Translation2d`, `Translation3d`, and more.

Many libraries support the struct format, including WPILib and AdvantageKit. The example code below shows how to log 3D pose data.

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
// This protocol does not support the modern struct format, but pose
// values can be published using separate fields that include the
// suffixes "x", "y", and "heading" (as shown below):
TelemetryPacket packet = new TelemetryPacket();
packet.put("Pose x", 6.3); // Inches
packet.put("Pose y", 2.8); // Inches
packet.put("Pose heading", 3.14); // Radians

// Alternatively, headings can be published in degrees
packet.put("Pose heading (deg)", 180.0); // Degrees
```

</TabItem>
</Tabs>

## Mechanisms & Components {#mechanisms-and-components}

Mechanism data can be visualized using 2D mechanisms or articulated 3D components.

### 2D Mechanisms {#2d-mechanisms}

To visualize mechanism data logged using a [`Mechanism2d`](https://docs.wpilib.org/en/stable/docs/software/dashboards/glass/mech2d-widget.html), add the mechanism field to an existing robot or ghost object. The mechanism is projected onto the XZ or YZ plane of the robot using simple boxes, as shown below. Click the gear icon or right-click on the field name to switch between the XZ and YZ planes. The robot's origin is centered on the bottom edge of the mechanism.

<img src="/img/tab-reference/3d-field/3d-field-2.webp" alt="2D mechanism" />

### 3D Components {#3d-components}

:::warning
Setting up 3D components can be complex and time-consuming. Consider utilizing AdvantageScope's `Mechanism2d` support as described above, which offers a more streamlined approach to visualize mechanisms on the 3D field.
:::

Mechanisms can be visualized with articulated components by logging a set of 3D poses that represent the robot-relative locations of each component. Add the poses to an existing robot or ghost object and set the object type to "Component".

Each component can be moved independently (like an elevator carriage, arm, or end effector). AdvantageKit users should consider using the [`generate3dMechanism()`](https://docs.advantagekit.org/data-flow/supported-types#mechanisms-output-only) method to convert a Mechanism2d to an array of Pose3d objects. For more information on configuring robots with components, see [Custom Assets](/more-features/custom-assets).

<img src="/img/tab-reference/3d-field/3d-field-3.webp" alt="3D mechanism" />

## Game Piece Objects {#game-piece-objects}

Each field includes a set of game piece object types, allowing game pieces to be rendered at any position on the field using data published by the robot code. This has a variety of applications, including:

- Visualizing the actions of simulated auto routines using simple animations
- Showing the detected locations of game pieces on the field
- Indicating where game pieces are located within a robot
- Viewing shot trajectories based on physics calculations

Another simple use case is showing the state of game pieces within the robot based on sensor data. For example, a beam break sensor within the note path for a 2024 robot could cause a note to appear (as shown below).

<details>
<summary>Code Example</summary>

The AdvantageKit KitBot 2024 example project includes a simple example of a [command](https://github.com/Mechanical-Advantage/AdvantageKit/blob/18a0219f60108e3dc1e8512d59fcba0e657770af/example_projects/kitbot_2024/src/main/java/frc/robot/util/NoteVisualizer.java) that animates a note traveling from the robot to the speaker. This command is incorporated into the standard [launch sequence](https://github.com/Mechanical-Advantage/AdvantageKit/blob/18a0219f60108e3dc1e8512d59fcba0e657770af/example_projects/kitbot_2024/src/main/java/frc/robot/subsystems/launcher/Launcher.java#L73), triggering the animation whenever a note is released. [This video](https://youtube.com/shorts/-HxfDo9f19U?feature=share) shows how game piece animations can be used to visualize auto routines for several different games.

</details>

<img src="/img/tab-reference/3d-field/3d-field-4.webp" alt="2024 KitBot note visualization" />

## Camera Options {#camera-options}

To switch the selected camera mode, right-click on the rendered field view. The camera mode and position is controlled independently for every pop-up window, allowing for the easy creation of multi-camera views.

:::info
Right-click the rendered field view and click "Set FOV..." to adjust the FOV of the orbiting and Driver Station cameras.
:::

### Orbit Field {#orbit-field}

This is the default camera mode, where the camera can be freely moved relative to the field. **Left-click + drag** rotates the camera, and **right-click + drag** pans the camera. **Scroll** to zoom in and out.

:::tip
The camera can also be controlled using the keyboard. The **WASD** keys are used to translate, the **IJKL** keys are used to rotate, and the **E** and **Q** keys are used to translate vertically.
:::

### Orbit Robot {#orbit-robot}

This mode has the same controls as the "Orbit Field" mode, but the camera's position is locked relative to the robot. This allows for "tracking" shots of the robot's movement.

### Driver Station {#driver-station}

This mode locks the camera behind one of the driver stations at typical eye-height. Either manually choose the station to view or choose "Auto" to use the alliance and station number stored in the log data.

:::warning
Automatic selection of station number may be inaccurate when viewing log data produced by AdvantageKit 2023 or earlier.
:::

### Fixed Camera {#fixed-camera}

Each robot model is configured with a set of fixed cameras, like vision and driver cameras. These cameras have fixed positions, aspect ratios, and FOVs. These views are often useful to check vision data or to simulate a driver camera view. In the example below, a driver camera is shown.

<img src="/img/tab-reference/3d-field/3d-field-5.webp" alt="Fixed camera" />

You can also add one or more **Camera** objects to the "Poses" list using `Pose3d` or `Transform3d` fields (such as cameras mounted on a turret, shooter hood, or multiple vision cameras). Each camera object is rendered as a 3D camera model on the field, appears as a selectable camera view in the right-click menu with configurable horizontal FOV and aspect ratio, and can have **Vision Target** items added as children so vision lines originate directly from that camera's pose.

:::info
Consistent with other pose data, "Camera" poses must be _field relative_, not robot relative.
:::

## Configuration {#configuration}

The field model can be configured using the dropdown. All recent FRC and FTC games are supported. We recommend using the "Evergreen" fields for devices with limited graphical performance. The "Axes" fields display only XYZ axes at the origin with a field outline for scale.

:::info
The coordinate system used on the this tab is customizable. See the [coordinate system](/more-features/coordinate-systems) page for details.
:::

### Rendering Modes {#rendering-modes}

The 3D field supports three rendering modes:

- **Cinematic (Left):** Render using shadows, lighting, reflections, and high-detail 3D models for a more realistic look. Requires a decently powerful GPU.
- **Standard (Center):** Default, render with minimal lighting and simplified 3D models. Runs well on most devices.
- **Low Power (Right):** Lower the framerate, resolution, and model detail to reduce battery consumption and provide more consistent performance on low-end devices.

<img src="/img/tab-reference/3d-field/3d-field-6.webp" alt="Comparion of rendering modes" />

To configure the rendering mode, open the preferences window by pressing clicking `App` > `Show Preferences...` (Windows/Linux) or `AdvantageScope` > `Settings...` (macOS). The "3D Mode (Battery)" setting can be switched from the default to override the rendering mode used on a laptop when not charging. For example, this can be used to preserve battery while at competition.

<img src="/img/prefs_en-US.webp" alt="Diagram of preferences" height="450" />
