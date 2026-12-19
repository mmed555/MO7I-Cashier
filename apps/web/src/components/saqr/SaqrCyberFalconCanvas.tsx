"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { SaqrAudioSample, SaqrMood } from "@/lib/saqr-voice";

export interface SaqrCyberFalconCanvasProps {
  mood: SaqrMood;
  /** Live audio sample getter (read every animation frame without causing React re-renders) */
  getAudioSample?: () => SaqrAudioSample;
  /** Static audio level [0..1] fallback when getAudioSample is not provided */
  audioLevel?: number;
  /** Wing pointing direction when mood === "pointing" or "talking" */
  pointDirection?: "left" | "right" | "none";
  /** Normalized gaze target in [-1..1] */
  lookAt?: { x: number; y: number };
  /** Canvas display size in px */
  size?: number;
  /** Optional future GLB override path (e.g. /models/saqr.glb) */
  modelUrl?: string;
  onWebGLError?: () => void;
  className?: string;
}

const COLORS = {
  pearl: 0xf4f7f6,
  ceramicShade: 0xe2e8e6,
  pine: 0x0f4c3a,
  pineDark: 0x092f24,
  emerald: 0x22c55e,
  emeraldGlow: 0x4ade80,
  gold: 0xf6c667,
  goldRich: 0xd9a13b,
  visorDark: 0x081312,
  jointDark: 0x1e293b,
};

function drawVisorFace(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  mood: SaqrMood,
  blink: number,
  sample: SaqrAudioSample,
  time: number,
) {
  ctx.clearRect(0, 0, w, h);

  // Deep dark visor glass backdrop with subtle emerald radial sheen
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.5, w * 0.65);
  bg.addColorStop(0, "#102a24");
  bg.addColorStop(1, "#06100e");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle scanline grid
  ctx.strokeStyle = "rgba(34, 197, 94, 0.06)";
  ctx.lineWidth = 1;
  for (let y = 8; y < h; y += 10) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const eyeY = h * 0.44;
  const leftEyeX = w * 0.32;
  const rightEyeX = w * 0.68;

  ctx.save();
  ctx.shadowColor = mood === "listening" ? "#F6C667" : "#22C55E";
  ctx.shadowBlur = 18;
  ctx.strokeStyle = mood === "listening" ? "#F6C667" : "#4ADE80";
  ctx.fillStyle = mood === "listening" ? "#F6C667" : "#4ADE80";
  ctx.lineCap = "round";

  const drawHappyArcEye = (cx: number) => {
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.arc(cx, eyeY + 8, 22, Math.PI * 1.12, Math.PI * 1.88, false);
    ctx.stroke();
  };

  const drawDigitalOvalEye = (cx: number, openScale: number, focusTilt: number) => {
    const rx = 20;
    const ry = Math.max(3, 21 * openScale);
    ctx.save();
    ctx.translate(cx, eyeY);
    ctx.rotate(focusTilt);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inner bright specular highlight
    if (openScale > 0.35) {
      ctx.fillStyle = "#DCFCE7";
      ctx.beginPath();
      ctx.ellipse(-5, -6, 5.5, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = mood === "listening" ? "#F6C667" : "#4ADE80";
    }
    ctx.restore();
  };

  if (mood === "celebrate" || (mood === "idle" && blink < 0.02)) {
    // Friendly happy Cyber-Falcon eyes matching Concept 1!
    if (mood === "celebrate") {
      drawHappyArcEye(leftEyeX);
      drawHappyArcEye(rightEyeX);
    } else {
      // Gentle happy crescent eyes when idle
      drawHappyArcEye(leftEyeX);
      drawHappyArcEye(rightEyeX);
    }
  } else if (mood === "thinking") {
    const pulse = 0.75 + 0.25 * Math.sin(time * 6);
    drawDigitalOvalEye(leftEyeX, pulse * (1 - blink), -0.08);
    drawDigitalOvalEye(rightEyeX, pulse * (1 - blink), 0.08);
  } else if (mood === "talking" || mood === "pointing") {
    const openness = Math.max(0.08, (1 - blink) * (0.85 + sample.level * 0.25));
    drawDigitalOvalEye(leftEyeX, openness, mood === "pointing" ? 0.1 : 0.04);
    drawDigitalOvalEye(rightEyeX, openness, mood === "pointing" ? -0.1 : -0.04);
  } else if (mood === "listening") {
    const openness = Math.max(0.1, (1 - blink) * (0.95 + 0.08 * Math.sin(time * 5)));
    drawDigitalOvalEye(leftEyeX, openness, 0);
    drawDigitalOvalEye(rightEyeX, openness, 0);
  } else {
    // Blinking frame during idle
    drawDigitalOvalEye(leftEyeX, Math.max(0.08, 1 - blink), 0);
    drawDigitalOvalEye(rightEyeX, Math.max(0.08, 1 - blink), 0);
  }

  // Live 7-bar Emerald voice waveform near lower visor when talking / listening
  if (mood === "talking" || mood === "listening" || sample.level > 0.03) {
    const barCount = 7;
    const spacing = 13;
    const totalW = (barCount - 1) * spacing;
    const startX = w * 0.5 - totalW / 2;
    const baseY = h * 0.77;

    ctx.lineWidth = 6;
    ctx.strokeStyle = mood === "listening" ? "#F6C667" : "#22C55E";
    for (let i = 0; i < barCount; i++) {
      const bandVal =
        mood === "listening"
          ? 0.2 + 0.35 * Math.abs(Math.sin(time * 4.5 + i * 0.65))
          : Math.max(0.12, sample.bands[i] ?? sample.level);
      const halfH = 4 + bandVal * 16;
      const x = startX + i * spacing;
      ctx.beginPath();
      ctx.moveTo(x, baseY - halfH);
      ctx.lineTo(x, baseY + halfH);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function buildWing(
  side: -1 | 1,
  mats: {
    pearl: THREE.Material;
    pine: THREE.Material;
    gold: THREE.Material;
    emerald: THREE.Material;
  },
): { pivot: THREE.Group; forearm: THREE.Group } {
  const pivot = new THREE.Group();

  // Metallic shoulder ball & gold ring
  const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 16), mats.pine);
  pivot.add(shoulder);

  const shoulderRing = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.032, 12, 24), mats.gold);
  shoulderRing.rotation.y = Math.PI / 2;
  pivot.add(shoulderRing);

  // Upper wing arm
  const upperArm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.11, 0.32, 10, 16),
    mats.pearl,
  );
  upperArm.rotation.z = side * (Math.PI / 2 - 0.28);
  upperArm.position.set(side * 0.24, 0.07, -0.02);
  pivot.add(upperArm);

  // Forearm / Wing blade fan group
  const forearm = new THREE.Group();
  forearm.position.set(side * 0.42, 0.14, -0.04);
  pivot.add(forearm);

  // Elbow medallion (Pine + Gold)
  const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 20), mats.pine);
  elbow.rotation.x = Math.PI / 2;
  forearm.add(elbow);

  const elbowRim = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 10, 20), mats.gold);
  forearm.add(elbowRim);

  // Gold leading-edge crest
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.06), mats.gold);
  trim.position.set(side * 0.22, 0.12, 0.02);
  trim.rotation.z = side * 0.25;
  forearm.add(trim);

  // 5 Layered sculpted mechanical falcon feathers (pearl center + pine edge)
  const featherSpecs = [
    { len: 0.92, width: 0.14, angle: 0.34, y: 0.16, z: 0.01 },
    { len: 0.82, width: 0.14, angle: 0.16, y: 0.05, z: -0.02 },
    { len: 0.72, width: 0.135, angle: -0.03, y: -0.06, z: -0.05 },
    { len: 0.6, width: 0.125, angle: -0.22, y: -0.16, z: -0.08 },
    { len: 0.48, width: 0.115, angle: -0.42, y: -0.24, z: -0.11 },
  ];

  featherSpecs.forEach((f) => {
    const featherGroup = new THREE.Group();
    featherGroup.position.set(side * 0.08, f.y, f.z);
    featherGroup.rotation.z = side * f.angle;

    // Outer pine edge blade
    const outer = new THREE.Mesh(
      new THREE.BoxGeometry(f.len, f.width, 0.038),
      mats.pine,
    );
    outer.position.set(side * (f.len / 2), 0, 0);
    featherGroup.add(outer);

    // Inner pearl ceramic core
    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(f.len * 0.86, f.width * 0.68, 0.044),
      mats.pearl,
    );
    inner.position.set(side * (f.len * 0.44), 0.008, 0.003);
    featherGroup.add(inner);

    forearm.add(featherGroup);
  });

  // Subtle emerald energy accent strip on inner wing
  const energyStrip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.05), mats.emerald);
  energyStrip.position.set(side * 0.18, -0.02, 0.03);
  energyStrip.rotation.z = side * 0.18;
  forearm.add(energyStrip);

  return { pivot, forearm };
}

export function SaqrCyberFalconCanvas({
  mood,
  getAudioSample,
  audioLevel = 0,
  pointDirection = "none",
  lookAt,
  size = 160,
  onWebGLError,
  className,
}: SaqrCyberFalconCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Store reactive props in refs so the 60fps Three.js loop reads them without rebuilding the WebGL scene
  const propsRef = useRef({
    mood,
    getAudioSample,
    audioLevel,
    pointDirection,
    lookAt,
  });
  useEffect(() => {
    propsRef.current = { mood, getAudioSample, audioLevel, pointDirection, lookAt };
  }, [mood, getAudioSample, audioLevel, pointDirection, lookAt]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === "undefined") return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      onWebGLError?.();
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(size, size);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    container.innerHTML = "";
    container.appendChild(renderer.domElement);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";

    const scene = new THREE.Scene();

    // Soft studio HDR-like reflections using Three.js RoomEnvironment (zero external HDR downloads)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    camera.position.set(0, 0.18, 4.9);
    camera.lookAt(0, 0.05, 0);

    // Studio 3-point lighting matching MUQTAREN brand palette
    const ambient = new THREE.AmbientLight(0xffffff, 0.75);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.55);
    keyLight.position.set(3.2, 4.5, 4.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x4ade80, 0.85);
    rimLight.position.set(-3.4, 2.2, -2.5);
    scene.add(rimLight);

    const goldFill = new THREE.PointLight(0xf6c667, 0.65, 10);
    goldFill.position.set(1.8, -1.6, 2.6);
    scene.add(goldFill);

    // PBR Materials
    const pearlMat = new THREE.MeshPhysicalMaterial({
      color: COLORS.pearl,
      roughness: 0.22,
      metalness: 0.06,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
    });

    const pineMat = new THREE.MeshStandardMaterial({
      color: COLORS.pine,
      roughness: 0.34,
      metalness: 0.42,
    });

    const goldMat = new THREE.MeshStandardMaterial({
      color: COLORS.gold,
      roughness: 0.24,
      metalness: 0.82,
    });

    const jointMat = new THREE.MeshStandardMaterial({
      color: COLORS.jointDark,
      roughness: 0.45,
      metalness: 0.65,
    });

    const emeraldMat = new THREE.MeshStandardMaterial({
      color: COLORS.emerald,
      emissive: COLORS.emerald,
      emissiveIntensity: 1.55,
      roughness: 0.2,
    });

    // Dynamic Visor Face CanvasTexture (LED Eyes + Audio Waveform)
    const visorCanvas = document.createElement("canvas");
    visorCanvas.width = 256;
    visorCanvas.height = 160;
    const visorCtx = visorCanvas.getContext("2d");
    const visorTex = new THREE.CanvasTexture(visorCanvas);
    visorTex.colorSpace = THREE.SRGBColorSpace;

    const visorMat = new THREE.MeshPhysicalMaterial({
      map: visorTex,
      emissiveMap: visorTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.9,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });

    // === SAQR CYBER-FALCON RIG ===
    const root = new THREE.Group();
    scene.add(root);

    // 1. Torso / Armored Body
    const torso = new THREE.Group();
    root.add(torso);

    const bodyGeo = new THREE.SphereGeometry(0.62, 32, 24);
    bodyGeo.scale(0.88, 1.12, 0.86);
    const bodyMesh = new THREE.Mesh(bodyGeo, pearlMat);
    bodyMesh.position.set(0, -0.22, 0);
    torso.add(bodyMesh);

    // Pine neck armor collar
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.085, 14, 28), pineMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.34, 0.02);
    torso.add(collar);

    const collarGlow = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.024, 10, 28), emeraldMat);
    collarGlow.rotation.x = Math.PI / 2;
    collarGlow.position.set(0, 0.31, 0.02);
    torso.add(collarGlow);

    // Glowing chest chevron emblem
    const emblemGroup = new THREE.Group();
    emblemGroup.position.set(0, -0.06, 0.54);
    const emblemL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.03), emeraldMat);
    emblemL.position.set(-0.06, 0.02, 0);
    emblemL.rotation.z = -0.45;
    const emblemR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.03), emeraldMat);
    emblemR.position.set(0.06, 0.02, 0);
    emblemR.rotation.z = 0.45;
    const emblemTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), goldMat);
    emblemTip.position.set(0, -0.06, 0.01);
    emblemGroup.add(emblemL, emblemR, emblemTip);
    torso.add(emblemGroup);

    // Side emerald energy ribs
    [-1, 1].forEach((side) => {
      const rib = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.36, 6, 10), emeraldMat);
      rib.position.set(side * 0.47, -0.22, 0.2);
      rib.rotation.z = side * 0.25;
      torso.add(rib);
    });

    // 2. Head Group (Visor + Golden Articulated Beak + Crest Feathers + Telemetry Antennas)
    const head = new THREE.Group();
    head.position.set(0, 0.72, 0.05);
    torso.add(head);

    const craniumGeo = new THREE.SphereGeometry(0.56, 32, 24);
    craniumGeo.scale(1.04, 0.94, 0.98);
    const cranium = new THREE.Mesh(craniumGeo, pearlMat);
    head.add(cranium);

    // Pine crown strip on top of head
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.52), pineMat);
    crown.position.set(0, 0.51, -0.04);
    head.add(crown);

    const crownGlow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.26), emeraldMat);
    crownGlow.position.set(0, 0.545, 0.14);
    head.add(crownGlow);

    // Curved Dark Glass Visor (cylindrical segment wrapped cleanly across the front face)
    const visorGeo = new THREE.SphereGeometry(
      0.555,
      32,
      20,
      Math.PI * 0.21,
      Math.PI * 0.58,
      Math.PI * 0.27,
      Math.PI * 0.4,
    );
    visorGeo.scale(1.04, 0.94, 1.0);
    const visorMesh = new THREE.Mesh(visorGeo, visorMat);
    visorMesh.rotation.y = -Math.PI / 2;
    visorMesh.position.set(0, 0.02, 0.025);
    head.add(visorMesh);

    // Golden Visor Frame Trim
    const visorFrame = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.03, 12, 32), goldMat);
    visorFrame.scale.set(1.12, 0.74, 0.55);
    visorFrame.position.set(0, 0.05, 0.34);
    head.add(visorFrame);

    // Side Ear-Pods + Sleek Antennas
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.09, 20), pearlMat);
      ear.rotation.z = Math.PI / 2;
      ear.position.set(side * 0.56, 0.04, -0.02);
      head.add(ear);

      const earGlow = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 10, 20), emeraldMat);
      earGlow.rotation.y = Math.PI / 2;
      earGlow.position.set(side * 0.605, 0.04, -0.02);
      head.add(earGlow);

      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.34, 8), pearlMat);
      antenna.position.set(side * 0.53, 0.36, -0.1);
      antenna.rotation.z = -side * 0.32;
      head.add(antenna);
    });

    // Golden + Pine Falcon Crest Feathers on crown
    const crestSpecs = [
      { x: -0.14, y: 0.66, z: -0.1, rotZ: 0.25, h: 0.34, mat: goldMat },
      { x: 0.14, y: 0.66, z: -0.1, rotZ: -0.25, h: 0.34, mat: goldMat },
      { x: -0.25, y: 0.58, z: -0.14, rotZ: 0.52, h: 0.26, mat: pineMat },
      { x: 0.25, y: 0.58, z: -0.14, rotZ: -0.52, h: 0.26, mat: pineMat },
    ];
    crestSpecs.forEach((c) => {
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.065, c.h, 5), c.mat);
      crest.position.set(c.x, c.y, c.z);
      crest.rotation.z = c.rotZ;
      crest.rotation.x = -0.35;
      head.add(crest);
    });

    // Articulated Golden Falcon Beak (Upper curved beak + Hinged Lower Jaw for real-time lip-sync!)
    const beakGroup = new THREE.Group();
    beakGroup.position.set(0, -0.12, 0.54);
    head.add(beakGroup);

    const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 6), goldMat);
    upperBeak.rotation.x = Math.PI / 2 + 0.26;
    upperBeak.scale.set(1.1, 1.0, 0.78);
    upperBeak.position.set(0, 0.03, 0.1);
    beakGroup.add(upperBeak);

    const lowerBeakPivot = new THREE.Group();
    lowerBeakPivot.position.set(0, -0.02, 0.02);
    beakGroup.add(lowerBeakPivot);

    const lowerBeak = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.22, 6), goldMat);
    lowerBeak.rotation.x = Math.PI / 2 + 0.1;
    lowerBeak.scale.set(1.0, 1.0, 0.55);
    lowerBeak.position.set(0, -0.02, 0.08);
    lowerBeakPivot.add(lowerBeak);

    // 3. Articulated Mechanical Wings (Left & Right)
    const wingMats = { pearl: pearlMat, pine: pineMat, gold: goldMat, emerald: emeraldMat };
    const leftWing = buildWing(-1, wingMats);
    leftWing.pivot.position.set(-0.56, 0.1, -0.05);
    torso.add(leftWing.pivot);

    const rightWing = buildWing(1, wingMats);
    rightWing.pivot.position.set(0.56, 0.1, -0.05);
    torso.add(rightWing.pivot);

    // 4. Tail Fan Feathers
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, -0.68, -0.34);
    tailGroup.rotation.x = 0.45;
    torso.add(tailGroup);

    for (let i = -2; i <= 2; i++) {
      const tBlade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56 - Math.abs(i) * 0.05, 0.035), pineMat);
      tBlade.position.set(i * 0.11, -0.24, -Math.abs(i) * 0.015);
      tBlade.rotation.z = i * 0.14;
      tailGroup.add(tBlade);

      const tCore = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46 - Math.abs(i) * 0.04, 0.04), pearlMat);
      tCore.position.set(i * 0.11, -0.22, -Math.abs(i) * 0.015 + 0.004);
      tCore.rotation.z = i * 0.14;
      tailGroup.add(tCore);
    }

    // 5. Articulated Legs + Golden Talons + Emerald Hover Thrusters
    const thrusters: THREE.Mesh[] = [];
    [-1, 1].forEach((side) => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.25, -0.82, 0.06);
      torso.add(leg);

      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.18, 8, 12), pearlMat);
      leg.add(thigh);

      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.2, 10), jointMat);
      shin.position.set(0, -0.18, 0.02);
      leg.add(shin);

      // 3 Golden mechanical claws
      [-0.28, 0, 0.28].forEach((ang) => {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.13, 6), goldMat);
        claw.position.set(Math.sin(ang) * 0.07, -0.31, 0.05 + Math.cos(ang) * 0.03);
        claw.rotation.x = 0.65;
        claw.rotation.z = -ang;
        leg.add(claw);
      });

      // Soft hovering emerald thruster cone under each foot
      const thrusterMat = new THREE.MeshBasicMaterial({
        color: COLORS.emeraldGlow,
        transparent: true,
        opacity: 0.35,
      });
      const thruster = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 12), thrusterMat);
      thruster.rotation.x = Math.PI;
      thruster.position.set(0, -0.44, 0);
      leg.add(thruster);
      thrusters.push(thruster);
    });

    // Subtle ground hover shadow ring
    const shadowRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.58, 32),
      new THREE.MeshBasicMaterial({
        color: COLORS.emerald,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
      }),
    );
    shadowRing.rotation.x = -Math.PI / 2;
    shadowRing.position.set(0, -1.42, 0);
    scene.add(shadowRing);

    // Handle WebGL context loss gracefully
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      onWebGLError?.();
    };
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);

    // Animation loop
    let rafId = 0;
    const clock = new THREE.Clock();
    let lastVisorDraw = 0;
    let nextBlinkAt = 2.6;
    let blinkAmount = 0;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const {
        mood: curMood,
        getAudioSample: getter,
        audioLevel: staticLvl,
        pointDirection: curDir,
        lookAt: curLook,
      } = propsRef.current;

      const sample: SaqrAudioSample = getter
        ? getter()
        : {
            level: staticLvl,
            bands: [staticLvl, staticLvl, staticLvl, staticLvl, staticLvl, staticLvl, staticLvl],
          };

      const speakEnergy = curMood === "talking" ? Math.max(0.08, sample.level) : sample.level;

      // Natural blinking timer
      if (t >= nextBlinkAt) {
        const blinkElapsed = t - nextBlinkAt;
        if (blinkElapsed < 0.16) {
          blinkAmount = Math.sin((blinkElapsed / 0.16) * Math.PI);
        } else {
          blinkAmount = 0;
          nextBlinkAt = t + 2.8 + Math.random() * 2.4;
        }
      }

      // 1. Hover bobbing physics
      const hoverAmp = curMood === "celebrate" ? 0.14 : curMood === "talking" ? 0.08 : 0.06;
      const hoverFreq = curMood === "celebrate" ? 5.5 : curMood === "talking" ? 3.2 : 2.1;
      root.position.y = Math.sin(t * hoverFreq) * hoverAmp + (curMood === "celebrate" ? 0.08 : 0);

      // Gentle torso pitch & yaw
      const targetBodyYaw =
        curDir === "left" ? -0.26 : curDir === "right" ? 0.26 : Math.sin(t * 0.9) * 0.09;
      torso.rotation.y += (targetBodyYaw - torso.rotation.y) * 0.08;
      torso.rotation.x = Math.sin(t * 1.4) * 0.04 + speakEnergy * 0.06;

      // 2. Head gaze tracking + expressive talking tilt
      const gazeX = curLook ? Math.max(-0.55, Math.min(0.55, curLook.x * 0.45)) : targetBodyYaw * 0.5;
      const gazeY = curLook ? Math.max(-0.35, Math.min(0.35, curLook.y * 0.3)) : 0;
      const talkNod = curMood === "talking" ? Math.sin(t * 8.5) * 0.07 * speakEnergy : 0;
      const listenTilt = curMood === "listening" ? 0.14 : Math.sin(t * 1.3) * 0.04;

      head.rotation.y += (gazeX - head.rotation.y) * 0.1;
      head.rotation.x += (gazeY + talkNod - head.rotation.x) * 0.12;
      head.rotation.z += (listenTilt - head.rotation.z) * 0.08;

      // 3. Real-time Articulated Golden Beak Lip-Sync!
      const targetBeakOpen =
        curMood === "talking" || sample.level > 0.04
          ? 0.06 + Math.min(0.46, speakEnergy * 0.52)
          : curMood === "celebrate"
            ? 0.18
            : 0.0;
      lowerBeakPivot.rotation.x += (targetBeakOpen - lowerBeakPivot.rotation.x) * 0.35;

      // 4. Articulated Mechanical Wings (Flap / Point / Celebrate)
      const flapSpeed = curMood === "celebrate" ? 8.5 : curMood === "talking" ? 4.8 : 2.8;
      const flapAmp = curMood === "celebrate" ? 0.36 : curMood === "talking" ? 0.22 + speakEnergy * 0.14 : 0.14;
      const baseFlap = Math.sin(t * flapSpeed) * flapAmp;

      // Left wing
      let leftTargetZ = 0.08 + baseFlap;
      let leftTargetY = 0.18;
      if (curDir === "left" && (curMood === "pointing" || curMood === "talking")) {
        leftTargetZ = 0.34 + Math.sin(t * 4.5) * 0.08;
        leftTargetY = -0.35;
      } else if (curMood === "listening") {
        leftTargetZ = -0.18 + Math.sin(t * 2) * 0.05;
      }

      // Right wing
      let rightTargetZ = -0.08 - baseFlap;
      let rightTargetY = -0.18;
      if (curDir === "right" && (curMood === "pointing" || curMood === "talking")) {
        rightTargetZ = -0.34 - Math.sin(t * 4.5) * 0.08;
        rightTargetY = 0.35;
      } else if (curMood === "listening") {
        rightTargetZ = 0.18 - Math.sin(t * 2) * 0.05;
      }

      leftWing.pivot.rotation.z += (leftTargetZ - leftWing.pivot.rotation.z) * 0.14;
      leftWing.pivot.rotation.y += (leftTargetY - leftWing.pivot.rotation.y) * 0.12;
      leftWing.forearm.rotation.z = Math.sin(t * flapSpeed - 0.55) * (flapAmp * 0.45);

      rightWing.pivot.rotation.z += (rightTargetZ - rightWing.pivot.rotation.z) * 0.14;
      rightWing.pivot.rotation.y += (rightTargetY - rightWing.pivot.rotation.y) * 0.12;
      rightWing.forearm.rotation.z = -Math.sin(t * flapSpeed - 0.55) * (flapAmp * 0.45);

      // 5. Tail & Hover Thrusters
      tailGroup.rotation.x = 0.45 + Math.sin(t * flapSpeed) * 0.08;
      thrusters.forEach((thruster) => {
        const s = 0.88 + 0.24 * Math.sin(t * 14) + speakEnergy * 0.25;
        thruster.scale.set(1, s, 1);
      });
      const shadowScale = 0.94 - root.position.y * 0.6;
      shadowRing.scale.set(shadowScale, shadowScale, 1);

      // 6. Redraw LED Visor Face at ~30fps
      if (visorCtx && t - lastVisorDraw >= 0.032) {
        lastVisorDraw = t;
        drawVisorFace(visorCtx, visorCanvas.width, visorCanvas.height, curMood, blinkAmount, sample, t);
        visorTex.needsUpdate = true;
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      visorTex.dispose();
      envTex.dispose();
      pmrem.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      renderer.dispose();
    };
  }, [size, onWebGLError]);

  return (
    <div
      ref={containerRef}
      style={{ width: size, height: size }}
      className={className}
      aria-hidden="true"
    />
  );
}
