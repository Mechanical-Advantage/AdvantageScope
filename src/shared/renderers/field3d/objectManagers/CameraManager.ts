// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { Field3dRendererCommand_CameraObj } from "../../Field3dRenderer";
import ObjectManager from "../ObjectManager";
import ResizableInstancedMesh from "../ResizableInstancedMesh";

export default class CameraManager extends ObjectManager<Field3dRendererCommand_CameraObj> {
  private instances: ResizableInstancedMesh;
  private bodyMaterial: THREE.MeshPhongMaterial;
  private bottomContext: CanvasRenderingContext2D = document.createElement("canvas").getContext("2d")!;
  private bottomTexture = new THREE.CanvasTexture(this.bottomContext.canvas);
  private visionLines: Line2[] = [];
  private visionSpheres: THREE.Mesh[] = [];
  private sphereGeometry: THREE.SphereGeometry;

  private lastColor = "";
  private hidePrimaryMesh = false;

  constructor(
    root: THREE.Object3D,
    materialSpecular: THREE.Color,
    materialShininess: number,
    mode: "low-power" | "standard" | "cinematic",
    isXR: boolean,
    requestRender: () => void
  ) {
    super(root, materialSpecular, materialShininess, mode, isXR, requestRender);

    let bodyGeometry = new THREE.BoxGeometry(0.0295, 0.0801, 0.0481);
    bodyGeometry.translate(-0.03075, 0, 0);
    this.bodyMaterial = new THREE.MeshPhongMaterial({
      color: 0xffffff,
      specular: materialSpecular,
      shininess: materialShininess
    });
    this.bottomContext.canvas.width = 1;
    this.bottomContext.canvas.height = 9;
    this.bottomTexture.colorSpace = THREE.SRGBColorSpace;
    this.bottomTexture.magFilter = THREE.NearestFilter;
    this.bottomTexture.minFilter = THREE.NearestFilter;
    let bottomMaterial = new THREE.MeshPhongMaterial({
      map: this.bottomTexture,
      specular: materialSpecular,
      shininess: materialShininess
    });

    let darkMaterial = new THREE.MeshPhongMaterial({
      color: 0x222222,
      specular: materialSpecular,
      shininess: materialShininess
    });

    let lensGeometry = new THREE.CylinderGeometry(0.016, 0.014, 0.016, 16);
    lensGeometry.rotateZ(-Math.PI / 2);
    lensGeometry.translate(-0.008, 0, 0);

    let glassGeometry = new THREE.SphereGeometry(0.0125, 12, 6);
    glassGeometry.scale(0.15, 1, 1);
    let glassMaterial = new THREE.MeshPhongMaterial({
      color: 0x68727c,
      specular: materialSpecular,
      shininess: materialShininess
    });

    let buttonGeometry = new THREE.CylinderGeometry(0.007, 0.007, 0.004, 12);
    buttonGeometry.rotateX(Math.PI / 2);
    buttonGeometry.translate(-0.03075, -0.025, 0.02605);

    this.instances = new ResizableInstancedMesh(root, [
      {
        geometry: bodyGeometry,
        material: [
          this.bodyMaterial,
          this.bodyMaterial,
          this.bodyMaterial,
          this.bodyMaterial,
          this.bodyMaterial,
          bottomMaterial
        ]
      },
      { geometry: lensGeometry, material: darkMaterial },
      { geometry: glassGeometry, material: glassMaterial },
      { geometry: buttonGeometry, material: darkMaterial }
    ]);
    this.sphereGeometry = new THREE.SphereGeometry(1, 10, 8);
  }

  dispose(): void {
    this.bottomTexture.dispose();
    this.instances.dispose();
    this.trimVisionLines(0);
    this.trimVisionSpheres(0);
    this.sphereGeometry.dispose();
  }

  setResolution(resolution: THREE.Vector2): void {
    super.setResolution(resolution);
    this.visionLines.forEach((line) => (line.material.resolution = resolution));
  }

  setHidePrimaryMesh(hide: boolean): void {
    this.hidePrimaryMesh = hide;
  }

  setObjectData(object: Field3dRendererCommand_CameraObj): void {
    if (object.color !== this.lastColor) {
      this.bodyMaterial.color.set(object.color);
      let darkColor = "#" + new THREE.Color(object.color).multiplyScalar(0.1).getHexString();
      for (let i = 0; i < this.bottomContext.canvas.height; i++) {
        this.bottomContext.fillStyle = i % 2 === 0 ? darkColor : object.color;
        this.bottomContext.fillRect(0, i, 1, 1);
      }
      this.bottomTexture.needsUpdate = true;
      this.lastColor = object.color;
    }

    let visiblePoses = this.hidePrimaryMesh ? object.poses.slice(1) : object.poses;
    this.instances.setPoses(visiblePoses.map((x) => x.pose));

    // Update vision lines (external view) and target spheres (camera view)
    let hasPose = object.poses.length > 0;
    let lineCount = hasPose && !this.hidePrimaryMesh ? object.visionTargets.length : 0;
    let sphereCount = hasPose && this.hidePrimaryMesh ? object.visionTargets.length : 0;

    this.trimVisionLines(lineCount);
    while (this.visionLines.length < lineCount) {
      let line = new Line2(
        new LineGeometry(),
        new LineMaterial({
          linewidth: 1,
          resolution: this.resolution
        })
      );
      this.visionLines.push(line);
      this.root.add(line);
    }
    if (lineCount > 0) {
      let origin = object.poses[0].pose.translation;
      for (let i = 0; i < lineCount; i++) {
        let target = object.visionTargets[i];
        let translation = target.pose.translation;
        this.visionLines[i].geometry.setPositions([
          origin[0],
          origin[1],
          origin[2],
          translation[0],
          translation[1],
          target.annotation.is2DSource ? 0.5 : translation[2]
        ]);
        this.visionLines[i].geometry.attributes.position.needsUpdate = true;
        if (target.annotation.visionColor !== undefined) {
          this.visionLines[i].material.color = new THREE.Color(target.annotation.visionColor);
        }
        if (target.annotation.visionSize !== undefined) {
          this.visionLines[i].material.linewidth = target.annotation.visionSize === "bold" ? 3 : 1;
        }
      }
    }

    this.trimVisionSpheres(sphereCount);
    while (this.visionSpheres.length < sphereCount) {
      let sphere = new THREE.Mesh(this.sphereGeometry, new THREE.MeshBasicMaterial());
      this.visionSpheres.push(sphere);
      this.root.add(sphere);
    }
    for (let i = 0; i < sphereCount; i++) {
      let target = object.visionTargets[i];
      let translation = target.pose.translation;
      let radius = target.annotation.visionSize === "bold" ? 0.09 : 0.06;
      this.visionSpheres[i].position.set(
        translation[0],
        translation[1],
        target.annotation.is2DSource ? 0.5 : translation[2]
      );
      this.visionSpheres[i].scale.setScalar(radius);
      if (target.annotation.visionColor !== undefined) {
        (this.visionSpheres[i].material as THREE.MeshBasicMaterial).color.set(target.annotation.visionColor);
      }
    }
  }

  private trimVisionLines(count: number): void {
    while (this.visionLines.length > count) {
      this.visionLines[0].geometry.dispose();
      this.visionLines[0].material.dispose();
      this.root.remove(this.visionLines[0]);
      this.visionLines.shift();
    }
  }

  private trimVisionSpheres(count: number): void {
    while (this.visionSpheres.length > count) {
      (this.visionSpheres[0].material as THREE.Material).dispose();
      this.root.remove(this.visionSpheres[0]);
      this.visionSpheres.shift();
    }
  }
}
