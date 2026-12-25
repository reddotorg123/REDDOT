import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const IS_LOW_SPEC = (
  (typeof navigator !== "undefined" && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
  (typeof navigator !== "undefined" && navigator.deviceMemory && navigator.deviceMemory <= 4) ||
  (typeof window !== "undefined" && window.matchMedia && window.matchMedia("(pointer: coarse)").matches)
);

function makeCanvasTexture(drawFn, w = 512, h = 512) {
  const scale = IS_LOW_SPEC ? 1 : 2;
  const c = document.createElement("canvas");
  c.width = w * scale;
  c.height = h * scale;
  const ctx = c.getContext("2d");
  if (scale !== 1) ctx.scale(scale, scale);
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = IS_LOW_SPEC ? 2 : 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SHARED_MATERIALS = {
  whiteBody: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.03 }),
  lightGray: new THREE.MeshStandardMaterial({ color: 0xf0f1f4, roughness: 0.30, metalness: 0.08 }),
  silverMetal: new THREE.MeshStandardMaterial({ color: 0xdcdddf, roughness: 0.26, metalness: 0.35 }),
  darkInk: new THREE.MeshStandardMaterial({ color: 0x1d1e22, roughness: 0.32, metalness: 0.15 }),
  outline: new THREE.MeshBasicMaterial({ color: 0x141416, side: THREE.BackSide })
};

function createMaterials() {
  return SHARED_MATERIALS;
}

const EDGE_MAT_CACHE = new Map();
function getEdgeMaterial(opacity) {
  let mat = EDGE_MAT_CACHE.get(opacity);
  if (!mat) {
    mat = new THREE.LineBasicMaterial({ color: 0x141416, transparent: true, opacity });
    EDGE_MAT_CACHE.set(opacity, mat);
  }
  return mat;
}

// Inverted-hull dark ink contour outline (gives the exact technical 3D look from the design)
function addOutline(mesh, scale = 1.032) {
  const out = new THREE.Mesh(mesh.geometry, SHARED_MATERIALS.outline);
  out.scale.setScalar(scale);
  mesh.add(out);
}

function addCleanEdges(mesh, threshold = 32, opacity = 0.4) {
  const edges = new THREE.EdgesGeometry(mesh.geometry, threshold);
  mesh.add(new THREE.LineSegments(edges, getEdgeMaterial(opacity)));
}

function createTaperedKeycapGeo(botW = 2.10, topW = 1.56, height = 1.60, cornerR = 0.30) {
  // Build rounded-square 2D profile (sharp top/bottom edges, 3.0 mm vertical corner radius)
  const hw = botW / 2;
  const r = cornerR;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hw);
  shape.lineTo(hw - r, -hw);
  shape.quadraticCurveTo(hw, -hw, hw, -hw + r);
  shape.lineTo(hw, hw - r);
  shape.quadraticCurveTo(hw, hw, hw - r, hw);
  shape.lineTo(-hw + r, hw);
  shape.quadraticCurveTo(-hw, hw, -hw, hw - r);
  shape.lineTo(-hw, -hw + r);
  shape.quadraticCurveTo(-hw, -hw, -hw + r, -hw);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height - 0.06,
    steps: 12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 12
  });
  // Rotate so extrusion runs along +Y from -height/2 to +height/2
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -(height - 0.06) / 2, 0);

  // Taper linearly from botW (bottom) to topW (top)
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, (y + height / 2) / height));
    const scale = 1 - t * (1 - topW / botW);
    pos.setX(i, pos.getX(i) * scale);
    pos.setZ(i, pos.getZ(i) * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

// 1. Hero 3D Model: Exact RD-KEY-01 Specification (1 unit = 10 mm)
function buildHeroKeycap() {
  const group = new THREE.Group();
  const mats = createMaterials();

  // Center assembly vertically: total height 21.5 mm (2.15 units), center at Y = 0
  const yBaseBot = -1.075;
  const baseH = 0.20;      // 2.0 mm
  const airGap = 0.35;     // 3.5 mm
  const capH = 1.60;       // 16.0 mm

  // Baseplate Flange: 24.0 x 24.0 mm (2.40 x 2.40), 2.5 mm (0.25) corner fillets, 15.5 x 15.5 mm (1.55) inner opening
  const outer = new THREE.Shape();
  const bw = 1.20, br = 0.25;
  outer.moveTo(-bw + br, -bw);
  outer.lineTo(bw - br, -bw);
  outer.quadraticCurveTo(bw, -bw, bw, -bw + br);
  outer.lineTo(bw, bw - br);
  outer.quadraticCurveTo(bw, bw, bw - br, bw);
  outer.lineTo(-bw + br, bw);
  outer.quadraticCurveTo(-bw, bw, -bw, bw - br);
  outer.lineTo(-bw, -bw + br);
  outer.quadraticCurveTo(-bw, -bw, -bw + br, -bw);

  const hole = new THREE.Path();
  const hw = 0.775, hr = 0.14; // 15.5 x 15.5 mm inner opening
  hole.moveTo(-hw + hr, -hw);
  hole.lineTo(hw - hr, -hw);
  hole.quadraticCurveTo(hw, -hw, hw, -hw + hr);
  hole.lineTo(hw, hw - hr);
  hole.quadraticCurveTo(hw, hw, hw - hr, hw);
  hole.lineTo(-hw + hr, hw);
  hole.quadraticCurveTo(-hw, hw, -hw, hw - hr);
  hole.lineTo(-hw, -hw + hr);
  hole.quadraticCurveTo(-hw, -hw, -hw + hr, -hw);
  outer.holes.push(hole);

  const baseGeo = new THREE.ExtrudeGeometry(outer, {
    depth: baseH - 0.04,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 3
  });
  baseGeo.rotateX(Math.PI / 2);
  const base = new THREE.Mesh(baseGeo, mats.lightGray);
  base.position.y = yBaseBot + baseH;
  addOutline(base, 1.024);
  addCleanEdges(base, 30, 0.7);
  group.add(base);

  // Raised Inner Collar Lip around 15.5 x 15.5 mm cutout (visible in 02/03 side/front views)
  const collarOuter = new THREE.Shape();
  const cw = 0.86, cr = 0.15;
  collarOuter.moveTo(-cw + cr, -cw);
  collarOuter.lineTo(cw - cr, -cw);
  collarOuter.quadraticCurveTo(cw, -cw, cw, -cw + cr);
  collarOuter.lineTo(cw, cw - cr);
  collarOuter.quadraticCurveTo(cw, cw, cw - cr, cw);
  collarOuter.lineTo(-cw + cr, cw);
  collarOuter.quadraticCurveTo(-cw, cw, -cw, cw - cr);
  collarOuter.lineTo(-cw, -cw + cr);
  collarOuter.quadraticCurveTo(-cw, -cw, -cw + cr, -cw);
  collarOuter.holes.push(hole);

  const collarGeo = new THREE.ExtrudeGeometry(collarOuter, {
    depth: 0.10,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2
  });
  collarGeo.rotateX(Math.PI / 2);
  const collar = new THREE.Mesh(collarGeo, mats.silverMetal);
  collar.position.y = yBaseBot + baseH + 0.10;
  addCleanEdges(collar, 30, 0.65);
  group.add(collar);

  // 4 Corner Screw Holes: Ø 1.8 mm (R = 0.09), inset 2.6 mm (0.26) from edges -> ±0.94
  [[-0.94, -0.94], [0.94, -0.94], [-0.94, 0.94], [0.94, 0.94]].forEach(([x, z]) => {
    const holeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.045, 0.09, 24),
      new THREE.MeshBasicMaterial({ color: 0x222225, side: THREE.DoubleSide })
    );
    holeRing.rotation.x = -Math.PI / 2;
    holeRing.position.set(x, yBaseBot + baseH + 0.028, z);
    group.add(holeRing);
  });

  // Front Indicator Slot: 7.0 x 1.0 mm (0.70 x 0.10) centered on front (+Z) lip
  const slot = new THREE.Mesh(
    new RoundedBoxGeometry(0.70, 0.025, 0.10, 2, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x45454a, roughness: 0.4 })
  );
  slot.position.set(0, yBaseBot + baseH + 0.02, 1.02);
  addCleanEdges(slot, 30, 0.7);
  group.add(slot);

  // Soft grounded shadow under baseplate and inside cutout (matching reference)
  const shadowTex = makeCanvasTexture((ctx, w, h) => {
    const grad = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w / 2);
    grad.addColorStop(0, "rgba(0,0,0,0.22)");
    grad.addColorStop(0.65, "rgba(0,0,0,0.08)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
  const baseShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 3.2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  baseShadow.rotation.x = -Math.PI / 2;
  baseShadow.position.y = yBaseBot - 0.03;
  group.add(baseShadow);

  const innerShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.45, 1.45),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  innerShadow.rotation.x = -Math.PI / 2;
  innerShadow.position.y = yBaseBot + 0.03;
  group.add(innerShadow);

  const capGroup = new THREE.Group();

  // Keycap Body: Bottom 21.0 x 21.0 mm (2.10, R=0.30), Top 15.6 x 15.6 mm (1.56), Height 16.0 mm (1.60)
  // Hovering 3.5 mm (0.35) above baseplate top
  const yCapCenter = yBaseBot + baseH + airGap + capH / 2;
  const cap = new THREE.Mesh(createTaperedKeycapGeo(2.10, 1.56, capH, 0.30), mats.whiteBody);
  cap.position.y = yCapCenter;
  addOutline(cap, 1.022);
  addCleanEdges(cap, 22, 0.65);
  capGroup.add(cap);

  // Top "reddot" label (+50% size, centered along top-left crown edge)
  const topTex = makeCanvasTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#141416";
    ctx.font = "700 84px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("reddot", w / 2, h / 2);
  });
  const topLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(1.11, 1.11),
    new THREE.MeshBasicMaterial({ map: topTex, transparent: true })
  );
  topLabel.position.set(-0.16, yCapCenter + capH / 2 + 0.012, -0.32);
  topLabel.rotation.x = -Math.PI / 2;
  topLabel.rotation.z = 0;
  capGroup.add(topLabel);

  // ~9.58 deg inward draft angle on all 4 sides
  const slopeAngle = Math.atan2((2.10 - 1.56) / 2, capH);

  // Front (+Z) Recessed Screen: 12.5 x 10.5 mm (1.25 x 1.05), 0.8 mm depth, 2.0 mm (0.20) corner radius
  const screenHolder = new THREE.Group();
  screenHolder.position.set(0, yCapCenter - 0.02, 0.962);
  screenHolder.rotation.x = -slopeAngle;

  // Helper for rounded-rect ExtrudeGeometry (supports 2.0 mm corner radius at 0.8 mm thinness)
  function makeRoundedRectGeo(w, h, r, depth, bevel = 0.01) {
    const hw = w / 2, hh = h / 2;
    const s = new THREE.Shape();
    s.moveTo(-hw + r, -hh);
    s.lineTo(hw - r, -hh);
    s.quadraticCurveTo(hw, -hh, hw, -hh + r);
    s.lineTo(hw, hh - r);
    s.quadraticCurveTo(hw, hh, hw - r, hh);
    s.lineTo(-hw + r, hh);
    s.quadraticCurveTo(-hw, hh, -hw, hh - r);
    s.lineTo(-hw, -hh + r);
    s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    const g = new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 10
    });
    g.center();
    return g;
  }

  const outerRim = new THREE.Mesh(makeRoundedRectGeo(1.31, 1.11, 0.22, 0.04, 0.01), mats.silverMetal);
  outerRim.position.z = -0.012;
  addCleanEdges(outerRim, 30, 0.55);
  screenHolder.add(outerRim);

  const bezel = new THREE.Mesh(makeRoundedRectGeo(1.25, 1.05, 0.20, 0.06, 0.012), mats.darkInk);
  addOutline(bezel, 1.032);
  screenHolder.add(bezel);

  // Crisp White 3D ">_" Glyph
  const chevShape = new THREE.Shape();
  chevShape.moveTo(-0.34, 0.22);
  chevShape.lineTo(-0.07, 0.04);
  chevShape.lineTo(-0.34, -0.14);
  chevShape.lineTo(-0.25, -0.22);
  chevShape.lineTo(0.07, 0.04);
  chevShape.lineTo(-0.25, 0.30);
  chevShape.closePath();
  const chevGeo = new THREE.ExtrudeGeometry(chevShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012
  });
  const chev = new THREE.Mesh(chevGeo, mats.whiteBody);
  chev.position.set(-0.05, 0.02, 0.035);
  addCleanEdges(chev, 35, 0.45);
  screenHolder.add(chev);

  const bar = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.085, 0.06, 2, 0.02), mats.whiteBody);
  bar.position.set(0.24, -0.16, 0.06);
  addCleanEdges(bar, 35, 0.45);
  screenHolder.add(bar);

  capGroup.add(screenHolder);

  // Left (-X) "sudo" label (matched to reddot 1.11 x 1.11 scale)
  const sudoTex = makeCanvasTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#141416";
    ctx.font = "700 104px JetBrains Mono, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("sudo", 0, 0);
    ctx.restore();
  });
  const sudoLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(1.11, 1.11),
    new THREE.MeshBasicMaterial({ map: sudoTex, transparent: true })
  );
  sudoLabel.position.set(-0.955, yCapCenter + 0.14, -0.22);
  sudoLabel.rotation.order = "YXZ";
  sudoLabel.rotation.set(-slopeAngle, -Math.PI / 2, 0);
  capGroup.add(sudoLabel);

  group.add(capGroup);
  group.userData.capGroup = capGroup;

  return group;
}

// 2. RD-SHD-01: Security Shield Emblem (Normalized mm specs: 42 x 34 x 4.5 mm + Ø46 mm 3-segment orbital ring)
function buildShieldModel() {
  const group = new THREE.Group();
  const mats = createMaterials();
  // 1 unit = 15 mm
  function makeShieldShape(w, h) {
    const hw = w / 2, hh = h / 2;
    const s = new THREE.Shape();
    s.moveTo(0, hh);
    s.lineTo(hw, hh * 0.72);
    s.quadraticCurveTo(hw * 0.96, -hh * 0.18, 0, -hh);
    s.quadraticCurveTo(-hw * 0.96, -hh * 0.18, -hw, hh * 0.72);
    s.closePath();
    return s;
  }

  // Outer Shield: 42.0 x 34.0 x 4.5 mm (2.80 x 2.267 x 0.30)
  const outerGeo = new THREE.ExtrudeGeometry(makeShieldShape(2.267, 2.80), {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 18
  });
  outerGeo.center();
  const outerShield = new THREE.Mesh(outerGeo, mats.whiteBody);
  addOutline(outerShield, 1.028);
  addCleanEdges(outerShield, 26, 0.7);
  group.add(outerShield);

  // Raised Outer Perimeter Flange Rim (channel around outer edge where rivets sit)
  const rimOuter = makeShieldShape(2.22, 2.74);
  const rimHole = makeShieldShape(1.76, 2.22);
  rimOuter.holes.push(rimHole);
  const rimGeo = new THREE.ExtrudeGeometry(rimOuter, {
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 1,
    curveSegments: 16
  });
  const rimMesh = new THREE.Mesh(rimGeo, mats.lightGray);
  rimMesh.position.z = 0.135;
  addCleanEdges(rimMesh, 26, 0.65);
  group.add(rimMesh);

  // Inner Raised Shield: 24.0 x 19.0 mm (1.60 x 1.267), steps forward 3.0 mm (0.20)
  const innerGeo = new THREE.ExtrudeGeometry(makeShieldShape(1.267, 1.60), {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 16
  });
  innerGeo.center();
  const innerShield = new THREE.Mesh(innerGeo, mats.whiteBody);
  innerShield.position.z = 0.18;
  addCleanEdges(innerShield, 26, 0.75);
  group.add(innerShield);

  // Inner Shield Raised Beveled Border Frame
  const innerRimOuter = makeShieldShape(1.24, 1.56);
  const innerRimHole = makeShieldShape(0.94, 1.20);
  innerRimOuter.holes.push(innerRimHole);
  const innerRimGeo = new THREE.ExtrudeGeometry(innerRimOuter, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 1,
    curveSegments: 14
  });
  const innerRim = new THREE.Mesh(innerRimGeo, mats.lightGray);
  innerRim.position.z = 0.275;
  addCleanEdges(innerRim, 26, 0.65);
  group.add(innerRim);

  // Central Circular Boss / Recess: Ø 8.0 mm (R=0.267) outer rim + Ø 6.0 mm (R=0.20) inner floor
  const bossRim = new THREE.Mesh(new THREE.RingGeometry(0.20, 0.267, 28), mats.whiteBody);
  bossRim.position.z = 0.295;
  addCleanEdges(bossRim, 30, 0.65);
  group.add(bossRim);
  const bossFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.04, 28), mats.lightGray);
  bossFloor.rotation.x = Math.PI / 2;
  bossFloor.position.z = 0.278;
  addCleanEdges(bossFloor, 30, 0.7);
  group.add(bossFloor);

  // Perimeter Rivets (x10): Ø 1.4 mm (R=0.047) with crisp collar rings
  const rivetPts = [
    [0, 1.20], [-0.92, 0.88], [0.92, 0.88],
    [-0.92, 0.25], [0.92, 0.25],
    [-0.76, -0.38], [0.76, -0.38],
    [-0.45, -0.85], [0.45, -0.85],
    [0, -1.18]
  ];
  const rivetGeo = new THREE.SphereGeometry(0.045, 12, 8);
  rivetPts.forEach(([rx, ry]) => {
    const r = new THREE.Mesh(rivetGeo, mats.whiteBody);
    r.scale.z = 0.55;
    r.position.set(rx, ry, 0.18);
    group.add(r);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.042, 0.056, 16), new THREE.MeshBasicMaterial({ color: 0x333336, side: THREE.DoubleSide }));
    ring.position.set(rx, ry, 0.184);
    group.add(ring);
  });

  // Segmented Orbital Ring: Outer Ø 46.0 mm (R=1.533), Radial thickness 2.4 mm (0.16), Band width 3.2 mm (0.213)
  // 3 segments matching RD-SHD-01: Front-Right, Front-Left, and continuous Back arc
  const rOut = 1.533, rIn = 1.373, bandH = 0.213;
  const frontGap = 0.12, sideGap = 0.045;
  const arcRanges = [
    [sideGap, Math.PI / 2 - frontGap],
    [Math.PI / 2 + frontGap, Math.PI - sideGap],
    [Math.PI + sideGap, 2 * Math.PI - sideGap]
  ];
  arcRanges.forEach(([a0, a1]) => {
    const arc = new THREE.Shape();
    arc.absarc(0, 0, rOut, a0, a1, false);
    arc.lineTo(Math.cos(a1) * rIn, Math.sin(a1) * rIn);
    arc.absarc(0, 0, rIn, a1, a0, true);
    arc.closePath();
    const segGeo = new THREE.ExtrudeGeometry(arc, {
      depth: bandH,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 1,
      curveSegments: 24
    });
    segGeo.rotateX(Math.PI / 2);
    const seg = new THREE.Mesh(segGeo, mats.whiteBody);
    seg.position.y = bandH / 2 - 0.12;
    addCleanEdges(seg, 24, 0.78);
    group.add(seg);
  });

  // Back Mounting Boss: 12.0 x 12.0 mm (0.80 x 0.80) on rear face with 4 dimples
  const backPad = new THREE.Mesh(new RoundedBoxGeometry(0.80, 0.80, 0.06, 2, 0.05), mats.lightGray);
  backPad.position.z = -0.15;
  addCleanEdges(backPad, 30, 0.65);
  group.add(backPad);
  [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]].forEach(([dx, dy]) => {
    const dimp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12), mats.darkInk);
    dimp.rotation.x = Math.PI / 2;
    dimp.position.set(dx, dy, -0.185);
    group.add(dimp);
  });

  return group;
}

// 3. RD-PCB-01: Hardware & Embedded Security PCB (Normalized mm specs: 50 x 50 x 1.6 mm, 1 unit = 20 mm)
function buildPCBModel() {
  const group = new THREE.Group();
  const mats = createMaterials();

  // Octagonal Chamfered Board: 50.0 x 50.0 mm (2.50 x 2.50), 3.5 mm (0.175) corner chamfers, 1.6 mm (0.08) thick
  const hw = 1.25, ch = 0.175;
  const boardShape = new THREE.Shape();
  boardShape.moveTo(-hw + ch, -hw);
  boardShape.lineTo(hw - ch, -hw);
  boardShape.lineTo(hw, -hw + ch);
  boardShape.lineTo(hw, hw - ch);
  boardShape.lineTo(hw - ch, hw);
  boardShape.lineTo(-hw + ch, hw);
  boardShape.lineTo(-hw, hw - ch);
  boardShape.lineTo(-hw, -hw + ch);
  boardShape.closePath();

  const boardGeo = new THREE.ExtrudeGeometry(boardShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 1
  });
  boardGeo.rotateX(Math.PI / 2);
  boardGeo.translate(0, 0.03, 0);
  const board = new THREE.Mesh(boardGeo, mats.whiteBody);
  addOutline(board, 1.022);
  addCleanEdges(board, 30, 0.55);
  group.add(board);

  // Radiating 45-deg PCB Trace Arrays & Terminal Pads texture on top surface
  const traceTex = makeCanvasTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = "#3a3a40";
    ctx.fillStyle = "#3a3a40";
    ctx.lineWidth = 4;
    const cx = w / 2, cy = h / 2;
    // Fan out stepped traces on all 4 sides
    for (let side = 0; side < 4; side++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((side * Math.PI) / 2);
      for (let i = -3; i <= 3; i++) {
        const sx = i * 18;
        const ex = i * 28;
        ctx.beginPath();
        ctx.moveTo(sx, 82);
        ctx.lineTo(sx, 125);
        ctx.lineTo(ex, 165);
        ctx.lineTo(ex, 208);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ex, 210, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  });
  const tracePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.42, 2.42),
    new THREE.MeshBasicMaterial({ map: traceTex, transparent: true })
  );
  tracePlane.rotation.x = -Math.PI / 2;
  tracePlane.position.y = 0.043;
  group.add(tracePlane);

  // 4 Corner Mounting Holes: Ø 3.2 mm (R=0.08) + pad Ø 6.0 mm (R=0.15) inset 4.5 mm (0.225) -> ±1.025
  [[-1.025, -1.025], [1.025, -1.025], [-1.025, 1.025], [1.025, 1.025]].forEach(([mx, mz]) => {
    const pad = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.15, 24), mats.silverMetal);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(mx, 0.044, mz);
    group.add(pad);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.078, 20), mats.darkInk);
    hole.rotation.x = -Math.PI / 2;
    hole.position.set(mx, 0.045, mz);
    group.add(hole);
  });

  // Central QFP/BGA IC Package: 16.0 x 16.0 x 2.0 mm (0.80 x 0.80 x 0.10) + Pin-1 dimple
  const chip = new THREE.Mesh(new RoundedBoxGeometry(0.80, 0.10, 0.80, 2, 0.02), mats.darkInk);
  chip.position.y = 0.095;
  addCleanEdges(chip, 30, 0.45);
  group.add(chip);
  const pin1 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.01, 14), mats.silverMetal);
  pin1.position.set(-0.28, 0.148, 0.28);
  group.add(pin1);

  // Gull-Wing Leads (x12 per side): L-shaped gull-wing profile touching board surface
  for (let i = 0; i < 12; i++) {
    const off = (i - 5.5) * 0.056;
    [
      [off, 0.44, 0],
      [off, -0.44, Math.PI],
      [0.44, off, Math.PI / 2],
      [-0.44, off, -Math.PI / 2]
    ].forEach(([lx, lz, rotY]) => {
      const lead = new THREE.Group();
      lead.position.set(lx, 0.042, lz);
      lead.rotation.y = rotY;
      const topStub = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.014, 0.04), mats.silverMetal);
      topStub.position.set(0, 0.032, -0.02);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.036, 0.014), mats.silverMetal);
      leg.position.set(0, 0.018, 0.005);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.012, 0.038), mats.silverMetal);
      foot.position.set(0, 0.006, 0.022);
      lead.add(topStub, leg, foot);
      group.add(lead);
    });
  }

  // Electrolytic Capacitors (x2): Ø 6.0 x 7.5 mm (R=0.15, H=0.375) on left edge
  [-0.22, 0.22].forEach((cz) => {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.375, 22), mats.silverMetal);
    cap.position.set(-0.82, 0.228, cz);
    addCleanEdges(cap, 35, 0.55);
    group.add(cap);
    // Crossed pressure-relief vent on top
    const v1 = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.008, 0.018), mats.darkInk);
    v1.position.set(-0.82, 0.418, cz);
    group.add(v1);
    const v2 = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.008, 0.20), mats.darkInk);
    v2.position.set(-0.82, 0.418, cz);
    group.add(v2);
  });

  // Secondary IC Chips / Flash (SOIC-8): 6.0 x 5.0 x 1.2 mm (0.30 x 0.25 x 0.06)
  [[0.72, -0.68], [-0.55, 0.72], [0.58, 0.74]].forEach(([sx, sz]) => {
    const soic = new THREE.Mesh(new RoundedBoxGeometry(0.30, 0.06, 0.25, 2, 0.01), mats.darkInk);
    soic.position.set(sx, 0.07, sz);
    addCleanEdges(soic, 30, 0.4);
    group.add(soic);
  });

  // SMD Passives: 2.0 x 1.25 x 0.6 mm (0.10 x 0.062 x 0.03)
  [[-0.92, -0.58], [-0.92, -0.70], [0.92, -0.15], [0.92, 0.05], [0.92, 0.25]].forEach(([px, pz]) => {
    const smd = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.03, 0.062), mats.lightGray);
    smd.position.set(px, 0.055, pz);
    addCleanEdges(smd, 35, 0.55);
    group.add(smd);
  });

  return group;
}

// 4. RD-APP-01: Applications & Software (Laptop + Upright Tablet + Flat Phone + USB-C Cables + Floating UI Cards)
function buildDevicesModel() {
  const group = new THREE.Group();
  const mats = createMaterials();

  // Helper: UI Wireframe Canvas Textures
  const kbTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#f4f4f6";
    ctx.fillRect(0, 0, w, h);
    // Keyboard tray
    ctx.fillStyle = "#e4e4e8";
    ctx.strokeStyle = "#333338";
    ctx.lineWidth = 3;
    ctx.fillRect(36, 36, w - 72, 230);
    ctx.strokeRect(36, 36, w - 72, 230);
    // Keys grid
    ctx.fillStyle = "#2b2b30";
    const rows = 5, cols = 13;
    const kw = (w - 104) / cols, kh = 200 / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillRect(52 + c * kw + 3, 48 + r * kh + 3, kw - 6, kh - 6);
      }
    }
    // Trackpad
    ctx.fillStyle = "#e8e8ec";
    ctx.fillRect(w / 2 - 80, 290, 160, 110);
    ctx.strokeRect(w / 2 - 80, 290, 160, 110);
  });

  const uiTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#222226";
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    // Window bar + 3 dots
    ctx.fillStyle = "#ededf0";
    ctx.fillRect(8, 8, w - 16, 42);
    [28, 48, 68].forEach((cx) => {
      ctx.beginPath();
      ctx.arc(cx, 29, 6, 0, Math.PI * 2);
      ctx.stroke();
    });
    // Sidebar + Wireframe blocks
    ctx.fillStyle = "#e4e4e8";
    ctx.fillRect(24, 70, 95, h - 94);
    ctx.strokeRect(140, 70, w - 164, 175);
    ctx.beginPath();
    ctx.moveTo(140, 70); ctx.lineTo(w - 24, 245);
    ctx.moveTo(w - 24, 70); ctx.lineTo(140, 245);
    ctx.stroke();
    ctx.fillRect(140, 265, (w - 180) / 2, h - 290);
    ctx.fillRect(156 + (w - 180) / 2, 265, (w - 180) / 2, h - 290);
  });

  const cardListTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#222226";
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = "#ededf0";
    ctx.fillRect(8, 8, w - 16, 54);
    [36, 64, 92].forEach((cx) => {
      ctx.beginPath();
      ctx.arc(cx, 35, 8, 0, Math.PI * 2);
      ctx.stroke();
    });
    for (let i = 0; i < 4; i++) {
      const yy = 115 + i * 92;
      ctx.beginPath();
      ctx.arc(72, yy, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#d4d4d8";
      ctx.fillRect(120, yy - 12, 320, 22);
    }
  });

  const cardChartTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#222226";
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = "#ededf0";
    ctx.fillRect(8, 8, w - 16, 54);
    ctx.strokeRect(36, 94, 150, h - 130);
    ctx.strokeRect(212, 94, w - 248, h - 130);
    ctx.beginPath();
    ctx.moveTo(226, h - 65);
    ctx.lineTo(295, 195);
    ctx.lineTo(360, 240);
    ctx.lineTo(w - 50, 130);
    ctx.stroke();
  });

  const cloudBadgeTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#222226";
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = "#e4e4e8";
    ctx.beginPath();
    ctx.arc(210, 270, 56, Math.PI * 0.5, Math.PI * 1.5);
    ctx.arc(256, 220, 68, Math.PI * 1.0, Math.PI * 1.95);
    ctx.arc(312, 265, 52, Math.PI * 1.4, Math.PI * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  const nodeBadgeTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#222226";
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    const pts = [[165, 165], [347, 165], [165, 347], [347, 347]];
    pts.forEach(([x, y]) => {
      ctx.beginPath(); ctx.moveTo(256, 256); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(x, y, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });
    ctx.fillStyle = "#222226";
    ctx.beginPath(); ctx.arc(256, 256, 30, 0, Math.PI * 2); ctx.fill();
  });

  // 1. Laptop Base: 60.0 x 42.0 x 2.8 mm (1 unit = 30 mm -> 2.00 x 1.40 x 0.093)
  const base = new THREE.Mesh(new RoundedBoxGeometry(2.00, 0.093, 1.40, 3, 0.04), mats.lightGray);
  base.position.set(0.32, -0.38, 0.12);
  addOutline(base, 1.022);
  addCleanEdges(base, 30, 0.55);
  group.add(base);

  const kbPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.667, 1.15),
    new THREE.MeshBasicMaterial({ map: kbTex })
  );
  kbPlane.rotation.x = -Math.PI / 2;
  kbPlane.position.set(0.32, -0.332, 0.12);
  group.add(kbPlane);

  // Laptop Display Lid: 60.0 x 38.0 x 1.8 mm (2.00 x 1.267 x 0.06), open ~105 deg
  const lidGroup = new THREE.Group();
  lidGroup.position.set(0.32, -0.34, -0.55);
  lidGroup.rotation.x = -0.26;
  const lid = new THREE.Mesh(new RoundedBoxGeometry(2.00, 1.267, 0.06, 3, 0.025), mats.whiteBody);
  lid.position.y = 0.633;
  addOutline(lid, 1.022);
  addCleanEdges(lid, 30, 0.55);
  lidGroup.add(lid);

  const screenPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.84, 1.12),
    new THREE.MeshBasicMaterial({ map: uiTex })
  );
  screenPlane.position.set(0, 0.633, 0.034);
  lidGroup.add(screenPlane);

  const camDot = new THREE.Mesh(new THREE.CircleGeometry(0.018, 12), mats.darkInk);
  camDot.position.set(0, 1.22, 0.035);
  lidGroup.add(camDot);
  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.5, 12), mats.silverMetal);
  hinge.rotation.z = Math.PI / 2;
  hinge.position.set(0.32, -0.33, -0.55);
  group.add(hinge);
  group.add(lidGroup);

  // 2. Upright Tablet: 24.0 x 34.0 x 2.0 mm (0.80 x 1.133 x 0.067)
  const tabGroup = new THREE.Group();
  tabGroup.position.set(-1.14, 0.18, -0.18);
  tabGroup.rotation.y = 0.35;
  const tablet = new THREE.Mesh(new RoundedBoxGeometry(0.80, 1.133, 0.067, 3, 0.03), mats.whiteBody);
  addOutline(tablet, 1.03);
  addCleanEdges(tablet, 30, 0.55);
  tabGroup.add(tablet);
  const tabScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.70, 1.02),
    new THREE.MeshBasicMaterial({ map: uiTex })
  );
  tabScreen.position.z = 0.036;
  tabGroup.add(tabScreen);
  group.add(tabGroup);

  // 3. Flat Smartphone (Landscape in foreground): 16.0 x 32.0 x 2.0 mm (0.533 x 1.067 x 0.067)
  const phoneGroup = new THREE.Group();
  phoneGroup.position.set(-0.22, -0.38, 1.08);
  phoneGroup.rotation.y = Math.PI / 2;
  const phone = new THREE.Mesh(new RoundedBoxGeometry(0.533, 0.067, 1.067, 3, 0.032), mats.whiteBody);
  addOutline(phone, 1.035);
  addCleanEdges(phone, 30, 0.55);
  phoneGroup.add(phone);
  const phoneScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.96),
    new THREE.MeshBasicMaterial({ map: cardListTex })
  );
  phoneScreen.rotation.x = -Math.PI / 2;
  phoneScreen.position.y = 0.036;
  phoneGroup.add(phoneScreen);
  group.add(phoneGroup);

  // 4. Curved USB-C Cables (Ø 1.4 mm -> R=0.023) & Plugs (5.5 x 3.2 x 1.8 mm -> 0.183 x 0.107 x 0.06)
  // Phone right -> Laptop front-right
  const cable1Pts = [
    new THREE.Vector3(0.32, -0.38, 1.08),
    new THREE.Vector3(0.68, -0.40, 1.15),
    new THREE.Vector3(0.84, -0.40, 0.98),
    new THREE.Vector3(0.76, -0.38, 0.82)
  ];
  group.add(new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cable1Pts), 22, 0.023, 8, false),
    mats.darkInk
  ));

  // Phone left -> Tablet bottom
  const cable2Pts = [
    new THREE.Vector3(-0.76, -0.38, 1.08),
    new THREE.Vector3(-1.12, -0.40, 1.06),
    new THREE.Vector3(-1.22, -0.38, 0.55),
    new THREE.Vector3(-1.14, -0.36, -0.05)
  ];
  group.add(new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cable2Pts), 22, 0.023, 8, false),
    mats.darkInk
  ));

  // Tablet upper side -> Laptop left port
  const cable3Pts = [
    new THREE.Vector3(-0.92, 0.25, -0.22),
    new THREE.Vector3(-0.78, 0.05, -0.32),
    new THREE.Vector3(-0.75, -0.25, -0.15),
    new THREE.Vector3(-0.68, -0.38, -0.05)
  ];
  group.add(new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cable3Pts), 22, 0.023, 8, false),
    mats.darkInk
  ));

  [[0.76, -0.38, 0.82], [0.32, -0.38, 1.08], [-0.76, -0.38, 1.08], [-0.68, -0.38, -0.05]].forEach(([px, py, pz]) => {
    const plug = new THREE.Mesh(new THREE.BoxGeometry(0.107, 0.06, 0.183), mats.silverMetal);
    plug.position.set(px, py, pz);
    addCleanEdges(plug, 30, 0.6);
    group.add(plug);
  });

  // 5. (A) Floating UI Cards: 20.0 x 24.0 x 0.8 mm (0.667 x 0.80 x 0.027) & 26.0 x 18.0 x 0.8 mm (0.867 x 0.60 x 0.027)
  const card1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.667, 0.80, 0.027),
    new THREE.MeshBasicMaterial({ map: cardListTex })
  );
  card1.position.set(-0.34, 0.36, -0.12);
  card1.rotation.y = 0.15;
  addCleanEdges(card1, 30, 0.55);
  group.add(card1);

  const card2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.867, 0.60, 0.027),
    new THREE.MeshBasicMaterial({ map: cardChartTex })
  );
  card2.position.set(1.08, 0.18, 0.16);
  card2.rotation.y = -0.12;
  addCleanEdges(card2, 30, 0.55);
  group.add(card2);

  // 6. (C) Cloud & Node Badge Icons: 12.0 x 10.0 mm (0.40 x 0.333 x 0.025)
  const cloudBadge = new THREE.Mesh(
    new THREE.BoxGeometry(0.40, 0.333, 0.025),
    new THREE.MeshBasicMaterial({ map: cloudBadgeTex })
  );
  cloudBadge.position.set(0.62, 1.08, -0.45);
  addCleanEdges(cloudBadge, 30, 0.55);
  group.add(cloudBadge);

  const nodeBadge = new THREE.Mesh(
    new THREE.BoxGeometry(0.40, 0.333, 0.025),
    new THREE.MeshBasicMaterial({ map: nodeBadgeTex })
  );
  nodeBadge.position.set(1.18, 0.98, -0.35);
  addCleanEdges(nodeBadge, 30, 0.55);
  group.add(nodeBadge);

  const linkLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0.78, 1.03, -0.43),
      new THREE.Vector3(0.96, 0.98, -0.37)
    ]),
    new THREE.LineDashedMaterial({ color: 0x333338, dashSize: 0.04, gapSize: 0.03 })
  );
  linkLine.computeLineDistances();
  group.add(linkLine);

  return group;
}

// 5. RD-NET-01: Network & Zero Trust (64.0 x 64.0 mm diamond cluster, 1 unit = 20 mm)
function buildNetworkModel() {
  const group = new THREE.Group();
  const mats = createMaterials();
  const cluster = new THREE.Group();
  // Rotate 45 deg to match 01 | TOP-DOWN PLAN VIEW diamond orientation
  cluster.rotation.y = Math.PI / 4;

  function makePedestal(w, h = 0.10) {
    const p = new THREE.Mesh(new RoundedBoxGeometry(w, h, w, 2, 0.035), mats.lightGray);
    addCleanEdges(p, 30, 0.65);
    return p;
  }

  function makeServerRack(w, h, d, tiers = 3) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, 0.025), mats.whiteBody);
    body.position.y = h / 2;
    addOutline(body, 1.03);
    addCleanEdges(body, 30, 0.65);
    g.add(body);
    for (let i = 1; i < tiers; i++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, 0.02, d + 0.01), mats.darkInk);
      slot.position.y = (h * i) / tiers;
      g.add(slot);
    }
    return g;
  }

  // Central Hub Pedestal: 16.0 x 16.0 x 2.0 mm (0.80 x 0.80 x 0.10) with 4 corner dimples
  const hubPed = makePedestal(0.80, 0.10);
  hubPed.position.y = -0.20;
  cluster.add(hubPed);
  [[-0.31, -0.31], [0.31, -0.31], [-0.31, 0.31], [0.31, 0.31]].forEach(([dx, dz]) => {
    const dimp = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.01, 10), mats.darkInk);
    dimp.position.set(dx, -0.145, dz);
    cluster.add(dimp);
  });

  // (A) Central Hub Server: 12.0 x 12.0 x 11.5 mm (0.60 x 0.60 x 0.575) -> 13.5 mm total
  const hub = makeServerRack(0.60, 0.575, 0.60, 3);
  hub.position.y = -0.15;
  cluster.add(hub);
  const hubTop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.28), mats.darkInk);
  hubTop.position.y = 0.43;
  cluster.add(hubTop);

  // 4 Outer Satellites at ±1.12 along local X/Z (total diamond span ~64 mm = 3.20 units)
  const d = 1.12;
  const sats = [
    { x: 0, z: -d, type: "tower" },  // Upper-right in 45° rotated view -> Tall Tower (16.0 mm)
    { x: -d, z: 0, type: "stack" },  // Upper-left -> Stack (7.5 mm)
    { x: 0, z: d, type: "stack" },  // Lower-left -> Stack (7.5 mm)
    { x: d, z: 0, type: "router" }  // Lower-right -> Low Router (3.5 mm)
  ];

  sats.forEach(({ x, z, type }) => {
    // (D) Outer Node Pedestal: 11.0 x 11.0 x 2.0 mm (0.55 x 0.55 x 0.10)
    const ped = makePedestal(0.55, 0.10);
    ped.position.set(x, -0.20, z);
    cluster.add(ped);

    let unit;
    if (type === "tower") {
      // (B) Tall Tower Node: 7.5 x 7.5 x 16.0 mm (0.375 x 0.375 x 0.80)
      unit = makeServerRack(0.375, 0.80, 0.375, 4);
    } else if (type === "router") {
      // (C) Low Router Box: 7.5 x 7.5 x 3.5 mm (0.375 x 0.375 x 0.175)
      unit = makeServerRack(0.375, 0.175, 0.375, 2);
    } else {
      // (C) Stack Node: 7.5 x 7.5 x 7.5 mm (0.375 x 0.375 x 0.375)
      unit = makeServerRack(0.375, 0.375, 0.375, 3);
    }
    unit.position.set(x, -0.15, z);
    cluster.add(unit);

    // Bus Link Trace: 1.8 mm width (0.09) orthogonal raised connector
    const len = d;
    const isX = Math.abs(x) > 0.1;
    const bus = new THREE.Mesh(
      new THREE.BoxGeometry(isX ? len : 0.09, 0.045, isX ? 0.09 : len),
      mats.silverMetal
    );
    bus.position.set(x / 2, -0.18, z / 2);
    addCleanEdges(bus, 30, 0.65);
    cluster.add(bus);
  });

  // Outer Isometric Diamond Grid Line
  const perimPts = [
    new THREE.Vector3(0, -0.22, -d),
    new THREE.Vector3(d, -0.22, 0),
    new THREE.Vector3(0, -0.22, d),
    new THREE.Vector3(-d, -0.22, 0),
    new THREE.Vector3(0, -0.22, -d)
  ];
  cluster.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(perimPts),
    new THREE.LineBasicMaterial({ color: 0x88888f })
  ));

  group.add(cluster);
  return group;
}

// 6. RD-LAB-01: Hardware Lab Bench (88.0 x 52.0 mm span, 1 unit = 25 mm)
function buildLabModel() {
  const group = new THREE.Group();
  const mats = createMaterials();

  // (C) Schematic Blueprint Sheet: 32.0 x 24.0 x 0.2 mm (1.28 x 0.96 x 0.008) — bold crisp lines
  const schemTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 9;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.lineWidth = 7;
    ctx.strokeRect(70, 80, 115, 115);
    ctx.strokeRect(255, 70, 95, 95);
    ctx.strokeRect(170, 270, 135, 90);
    ctx.beginPath();
    ctx.moveTo(185, 138); ctx.lineTo(255, 118);
    ctx.moveTo(128, 195); ctx.lineTo(128, 315); ctx.lineTo(170, 315);
    ctx.moveTo(302, 165); ctx.lineTo(302, 270);
    ctx.moveTo(70, 138); ctx.lineTo(32, 138);
    ctx.stroke();
    ctx.strokeRect(w - 155, h - 78, 130, 52);
  });
  const schematic = new THREE.Mesh(
    new THREE.BoxGeometry(1.28, 0.012, 0.96),
    [mats.whiteBody, mats.whiteBody, new THREE.MeshBasicMaterial({ map: schemTex }), mats.whiteBody, mats.whiteBody, mats.whiteBody]
  );
  schematic.position.set(-1.18, -0.34, 0.22);
  addCleanEdges(schematic, 30, 0.85);
  group.add(schematic);

  // Dev / Test PCB Board: 36.0 x 32.0 x 1.6 mm (1.44 x 1.28 x 0.064) with bold surface traces
  const devPcbTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#fafafa";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 7;
    const cx = w / 2, cy = h / 2;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath(); ctx.moveTo(cx + i * 16, cy - 55); ctx.lineTo(cx + i * 24, 34); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + i * 16, cy + 55); ctx.lineTo(cx + i * 24, h - 34); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 55, cy + i * 14); ctx.lineTo(42, cy + i * 22); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 55, cy + i * 14); ctx.lineTo(w - 42, cy + i * 22); ctx.stroke();
    }
    [[36, 36], [w - 36, 36], [36, h - 36], [w - 36, h - 36]].forEach(([mx, my]) => {
      ctx.beginPath(); ctx.arc(mx, my, 15, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#18181b"; ctx.beginPath(); ctx.arc(mx, my, 8, 0, Math.PI * 2); ctx.fill();
    });
  });
  const pcb = new THREE.Mesh(
    new RoundedBoxGeometry(1.44, 0.064, 1.28, 2, 0.025),
    mats.whiteBody
  );
  pcb.position.set(-0.14, -0.30, 0.22);
  addOutline(pcb, 1.022);
  addCleanEdges(pcb, 30, 0.6);
  group.add(pcb);

  const pcbTracePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.38, 1.22),
    new THREE.MeshBasicMaterial({ map: devPcbTex, transparent: true })
  );
  pcbTracePlane.rotation.x = -Math.PI / 2;
  pcbTracePlane.position.set(-0.14, -0.266, 0.22);
  group.add(pcbTracePlane);

  // Central QFP IC + Gull-Wing Pins
  const qfp = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.06, 0.38, 2, 0.015), mats.darkInk);
  qfp.position.set(-0.14, -0.24, 0.20);
  group.add(qfp);
  for (let i = -3; i <= 3; i++) {
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.02, 0.06), mats.silverMetal);
    p1.position.set(-0.14 + i * 0.045, -0.255, 0.41);
    group.add(p1);
    const p2 = p1.clone(); p2.position.z = -0.01; group.add(p2);
    const p3 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.022), mats.silverMetal);
    p3.position.set(-0.35, -0.255, 0.20 + i * 0.045);
    group.add(p3);
    const p4 = p3.clone(); p4.position.x = 0.07; group.add(p4);
  }

  // Surface Inductors / Caps / Secondary SOICs
  [[-0.45, -0.18], [0.22, -0.18], [0.22, 0.62]].forEach(([cx, cz]) => {
    const cap = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.08, 0.14, 2, 0.015), mats.silverMetal);
    cap.position.set(cx, -0.23, cz);
    addCleanEdges(cap, 30, 0.7);
    group.add(cap);
  });
  [[-0.48, 0.42], [0.16, 0.44]].forEach(([sx, sz]) => {
    const soic = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.05, 0.14, 2, 0.01), mats.darkInk);
    soic.position.set(sx, -0.245, sz);
    group.add(soic);
  });

  // Pin Headers (left & right rows) + Edge Connector
  const hdrL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.72), mats.darkInk);
  hdrL.position.set(-0.74, -0.23, 0.14);
  group.add(hdrL);
  const hdrR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.52), mats.darkInk);
  hdrR.position.set(0.46, -0.23, 0.22);
  group.add(hdrR);
  const rj45 = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.16, 0.22, 2, 0.02), mats.silverMetal);
  rj45.position.set(-0.48, -0.20, 0.74);
  addCleanEdges(rj45, 30, 0.6);
  group.add(rj45);

  // (A) Oscilloscope Unit: 28.0 x 16.0 x 22.0 mm (1.12 x 0.64 x 0.88), parallel to PCB
  const scopeGroup = new THREE.Group();
  scopeGroup.position.set(1.26, 0.10, -0.42);
  scopeGroup.rotation.y = 0;

  const scopeBody = new THREE.Mesh(new RoundedBoxGeometry(1.12, 0.88, 0.64, 3, 0.04), mats.lightGray);
  addOutline(scopeBody, 1.024);
  addCleanEdges(scopeBody, 30, 0.7);
  scopeGroup.add(scopeBody);

  // Oscilloscope Waveform Screen Texture (clean light technical display matching 06 | A)
  const scopeTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#f4f4f6";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.strokeStyle = "rgba(0,0,0,0.14)";
    ctx.lineWidth = 3;
    for (let x = 64; x < w; x += 64) { ctx.beginPath(); ctx.moveTo(x, 12); ctx.lineTo(x, h - 12); ctx.stroke(); }
    for (let y = 64; y < h; y += 64) { ctx.beginPath(); ctx.moveTo(12, y); ctx.lineTo(w - 12, y); ctx.stroke(); }
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 11;
    ctx.beginPath();
    for (let x = 22; x < w - 22; x += 4) {
      const yy = h / 2 + Math.sin((x - 22) * 0.042) * 115;
      if (x === 22) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  });
  const scopeScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.44),
    new THREE.MeshBasicMaterial({ map: scopeTex })
  );
  scopeScreen.position.set(-0.18, 0.10, 0.325);
  scopeGroup.add(scopeScreen);

  // Control Knobs (x4) + Front Push-Buttons (x4) + Side Vents + BNC Ports (x2)
  [[-0.22, 0.24], [0.02, 0.24], [-0.22, 0.38], [0.02, 0.38]].forEach(([ky, kx]) => {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.05, 14), mats.darkInk);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(kx, ky + 0.18, 0.33);
    scopeGroup.add(knob);
  });
  [-0.36, -0.24, -0.12, 0.0].forEach((bx) => {
    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.035, 0.03), mats.darkInk);
    btn.position.set(bx, -0.20, 0.325);
    scopeGroup.add(btn);
  });
  for (let v = -2; v <= 2; v++) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.34), mats.darkInk);
    vent.position.set(0.565, v * 0.09, 0.0);
    scopeGroup.add(vent);
  }
  [0.24, 0.40].forEach((bx) => {
    const bnc = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.09, 14), mats.silverMetal);
    bnc.rotation.x = Math.PI / 2;
    bnc.position.set(bx, -0.26, 0.35);
    addCleanEdges(bnc, 30, 0.6);
    scopeGroup.add(bnc);
  });
  group.add(scopeGroup);

  // (B) Handheld Test Probe: 18.0 mm x Ø 3.2 mm (0.72 x R=0.064) touching QFP IC
  const probeGroup = new THREE.Group();
  probeGroup.position.set(-0.08, 0.20, 0.20);
  probeGroup.rotation.z = -0.22;
  probeGroup.rotation.x = 0.12;
  const probeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.064, 0.62, 16), mats.whiteBody);
  probeBody.position.y = 0.05;
  addCleanEdges(probeBody, 30, 0.65);
  probeGroup.add(probeBody);
  const probeTip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 16), mats.silverMetal);
  probeTip.rotation.x = Math.PI;
  probeTip.position.y = -0.35;
  probeGroup.add(probeTip);
  const probeCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 16), mats.darkInk);
  probeCollar.position.y = -0.18;
  probeGroup.add(probeCollar);
  group.add(probeGroup);

  // Swept Probe Cable (Ø 1.2 mm -> R=0.024, 28.0 mm vertical peak) -> BNC 1
  const pCablePts = [
    new THREE.Vector3(0.02, 0.56, 0.12),
    new THREE.Vector3(0.32, 0.86, -0.05),
    new THREE.Vector3(0.82, 0.42, 0.18),
    new THREE.Vector3(1.22, -0.10, 0.08),
    new THREE.Vector3(1.50, -0.16, -0.04)
  ];
  group.add(new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pCablePts), 28, 0.024, 8, false),
    mats.darkInk
  ));

  // 2nd Cable: Right-edge PCB horizontal strain-relief plug -> BNC 2
  const pcbPlug = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.06, 0.09, 2, 0.015), mats.silverMetal);
  pcbPlug.position.set(0.64, -0.27, 0.28);
  addCleanEdges(pcbPlug, 30, 0.7);
  group.add(pcbPlug);

  const pCable2Pts = [
    new THREE.Vector3(0.72, -0.27, 0.28),
    new THREE.Vector3(1.12, -0.32, 0.45),
    new THREE.Vector3(1.56, -0.26, 0.28),
    new THREE.Vector3(1.66, -0.16, -0.04)
  ];
  group.add(new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pCable2Pts), 24, 0.024, 8, false),
    mats.darkInk
  ));

  // (D) Floating Auxiliary IC (with pins) & Telemetry Bar Graph: 10.0 x 8.0 x 1.8 mm (0.40 x 0.32 x 0.072)
  const auxIC = new THREE.Mesh(new RoundedBoxGeometry(0.40, 0.072, 0.32, 2, 0.015), mats.darkInk);
  auxIC.position.set(-1.12, 0.12, -0.42);
  addCleanEdges(auxIC, 30, 0.5);
  group.add(auxIC);
  for (let i = -2; i <= 2; i++) {
    const pinA = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.06), mats.silverMetal);
    pinA.position.set(-1.12 + i * 0.06, 0.10, -0.24);
    group.add(pinA);
    const pinB = pinA.clone(); pinB.position.z = -0.60; group.add(pinB);
  }

  const barTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#222226";
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = "#d4d4d8";
    [130, 210, 175, 290, 340].forEach((bh, idx) => {
      ctx.fillRect(58 + idx * 82, h - 42 - bh, 52, bh);
      ctx.strokeRect(58 + idx * 82, h - 42 - bh, 52, bh);
    });
  });
  const barCard = new THREE.Mesh(
    new THREE.BoxGeometry(0.40, 0.32, 0.02),
    new THREE.MeshBasicMaterial({ map: barTex })
  );
  barCard.position.set(-0.55, 0.34, -0.58);
  addCleanEdges(barCard, 30, 0.55);
  group.add(barCard);

  group.rotation.y = -0.42;
  return group;
}
// 7. RD-FIN-01: Financial Threat Defense (62.0 x 44.0 mm, 1 unit = 20 mm)
function buildServerShieldModel() {
  const group = new THREE.Group();
  const mats = createMaterials();

  // (D) Radiating Circuit Traces beneath chassis (bold #18181b lines + Ø1.4 mm nodes)
  const traceTex = makeCanvasTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = "#18181b";
    ctx.fillStyle = "#18181b";
    ctx.lineWidth = 7;
    const cx = w / 2, cy = h / 2;
    for (let s = 0; s < 4; s++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((s * Math.PI) / 2);
      for (let i = -3; i <= 3; i++) {
        const sx = i * 18, ex = i * 28;
        ctx.beginPath();
        ctx.moveTo(sx, 75); ctx.lineTo(sx, 120); ctx.lineTo(ex, 168); ctx.lineTo(ex, 222);
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(ex, 224, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
  });
  const tracePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 2.5),
    new THREE.MeshBasicMaterial({ map: traceTex, transparent: true })
  );
  tracePlane.rotation.x = -Math.PI / 2;
  tracePlane.position.y = -0.96;
  group.add(tracePlane);

  // (A) Server Rack Chassis: 22.0 x 18.0 x 38.0 mm (1.10 x 0.90 x 1.90)
  const rackFrontTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#f4f4f6";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 8;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    for (let i = 0; i < 3; i++) {
      const yy = 40 + i * 82;
      ctx.fillStyle = "#e4e4e8";
      ctx.fillRect(34, yy, w - 68, 62);
      ctx.strokeRect(34, yy, w - 68, 62);
      ctx.fillStyle = "#18181b";
      for (let d = 0; d < 4; d++) {
        ctx.beginPath(); ctx.arc(w - 62 - d * 20, yy + 31, 6, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.fillStyle = "#18181b";
    for (let r = 0; r < 2; r++) {
      const gy = 305 + r * 88;
      for (let c = 0; c < 10; c++) {
        ctx.fillRect(42 + c * 44, gy, 18, 68);
      }
    }
  });

  const fanTopTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#f4f4f6";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 9;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    [w * 0.31, w * 0.69].forEach((fx) => {
      ctx.beginPath(); ctx.arc(fx, h / 2, 82, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(fx, h / 2, 54, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(fx, h / 2, 22, 0, Math.PI * 2); ctx.fillStyle = "#18181b"; ctx.fill();
      for (let a = 0; a < 6; a++) {
        const ang = (a * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(fx + Math.cos(ang) * 22, h / 2 + Math.sin(ang) * 22);
        ctx.lineTo(fx + Math.cos(ang + 0.3) * 78, h / 2 + Math.sin(ang + 0.3) * 78);
        ctx.stroke();
      }
    });
  });

  const server = new THREE.Mesh(
    new RoundedBoxGeometry(1.10, 1.90, 0.90, 3, 0.05),
    [
      mats.lightGray,
      mats.lightGray,
      new THREE.MeshBasicMaterial({ map: fanTopTex }),
      mats.lightGray,
      new THREE.MeshBasicMaterial({ map: rackFrontTex }),
      mats.lightGray
    ]
  );
  addOutline(server, 1.025);
  addCleanEdges(server, 30, 0.7);
  group.add(server);

  // 4 Corner Rubber Feet under server
  [[-0.44, -0.34], [0.44, -0.34], [-0.44, 0.34], [0.44, 0.34]].forEach(([fx, fz]) => {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12), mats.darkInk);
    foot.position.set(fx, -0.96, fz);
    group.add(foot);
  });

  // (B) Shield with Checkmark: 14.0 x 18.0 x 3.0 mm (0.70 x 0.90 x 0.15) on front-left
  const shShape = new THREE.Shape();
  shShape.moveTo(0, 0.45);
  shShape.lineTo(0.35, 0.32);
  shShape.quadraticCurveTo(0.33, -0.1, 0, -0.45);
  shShape.quadraticCurveTo(-0.33, -0.1, -0.35, 0.32);
  shShape.closePath();
  const shGeo = new THREE.ExtrudeGeometry(shShape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
  shGeo.center();
  const shieldBadge = new THREE.Mesh(shGeo, mats.whiteBody);
  shieldBadge.position.set(-0.54, -0.05, 0.48);
  shieldBadge.rotation.y = -0.32;
  addOutline(shieldBadge, 1.04);
  addCleanEdges(shieldBadge, 28, 0.7);
  group.add(shieldBadge);

  const chk = new THREE.Shape();
  chk.moveTo(-0.14, 0.02); chk.lineTo(-0.04, -0.10); chk.lineTo(0.16, 0.14);
  chk.lineTo(0.12, 0.19); chk.lineTo(-0.04, -0.01); chk.lineTo(-0.10, 0.07);
  chk.closePath();
  const chkMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(chk, { depth: 0.03 }), mats.darkInk);
  chkMesh.position.set(0, 0, 0.07);
  shieldBadge.add(chkMesh);

  // (C) Padlock Module: 10.0 x 13.5 x 4.5 mm (0.50 x 0.675 x 0.225) on right side
  const lockGroup = new THREE.Group();
  lockGroup.position.set(0.62, -0.15, 0.22);
  lockGroup.rotation.y = 0.22;
  const lockBody = new THREE.Mesh(new RoundedBoxGeometry(0.50, 0.42, 0.20, 3, 0.05), mats.lightGray);
  addOutline(lockBody, 1.04);
  addCleanEdges(lockBody, 30, 0.7);
  lockGroup.add(lockBody);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 10, 24, Math.PI), mats.silverMetal);
  shackle.position.y = 0.20;
  addCleanEdges(shackle, 30, 0.65);
  lockGroup.add(shackle);
  const keyhole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 12), mats.darkInk);
  keyhole.rotation.x = Math.PI / 2;
  keyhole.position.set(0, 0.01, 0.105);
  lockGroup.add(keyhole);
  const keyslot = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.08, 0.02), mats.darkInk);
  keyslot.position.set(0, -0.05, 0.105);
  lockGroup.add(keyslot);
  group.add(lockGroup);

  return group;
}

// 8. RD-IOT-01: Industrial IoT & PCB Audit (72.0 x 56.0 mm, 1 unit = 25 mm)
function buildIotPcbModel() {
  const group = new THREE.Group();
  const mats = createMaterials();

  const iotTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#fafafa"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#18181b"; ctx.lineWidth = 6;
    const cx = w / 2, cy = h / 2;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath(); ctx.moveTo(cx + i * 18, cy - 60); ctx.lineTo(cx + i * 26, 36); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + i * 18, cy + 60); ctx.lineTo(cx + i * 26, h - 36); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 60, cy + i * 18); ctx.lineTo(36, cy + i * 26); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 60, cy + i * 18); ctx.lineTo(w - 36, cy + i * 26); ctx.stroke();
    }
    [[36, 36], [w - 36, 36], [36, h - 36], [w - 36, h - 36]].forEach(([mx, my]) => {
      ctx.beginPath(); ctx.arc(mx, my, 15, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#18181b"; ctx.beginPath(); ctx.arc(mx, my, 7, 0, Math.PI * 2); ctx.fill();
    });
  });

  // IoT PCB Board: 42.0 x 42.0 x 1.6 mm (1.68 x 1.68 x 0.064)
  const pcb = new THREE.Mesh(
    new RoundedBoxGeometry(1.68, 0.064, 1.68, 2, 0.04),
    [mats.whiteBody, mats.whiteBody, new THREE.MeshBasicMaterial({ map: iotTex }), mats.whiteBody, mats.whiteBody, mats.whiteBody]
  );
  addOutline(pcb, 1.022);
  addCleanEdges(pcb, 30, 0.65);
  group.add(pcb);

  // Central QFP IC: 14.0 x 14.0 x 2.0 mm (0.56 x 0.56 x 0.08) + leads
  const ic = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.08, 0.56, 2, 0.02), mats.darkInk);
  ic.position.y = 0.07;
  group.add(ic);
  for (let i = -3; i <= 3; i++) {
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.02, 0.08), mats.silverMetal);
    l1.position.set(i * 0.06, 0.045, 0.31); group.add(l1);
    const l2 = l1.clone(); l2.position.z = -0.31; group.add(l2);
    const l3 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.025), mats.silverMetal);
    l3.position.set(0.31, 0.045, i * 0.06); group.add(l3);
    const l4 = l3.clone(); l4.position.x = -0.31; group.add(l4);
  }

  // Pin Headers (top & bottom) + Secondary SOICs + Capacitors on right
  [0.58, -0.58].forEach((pz) => {
    const hdr = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.12), mats.darkInk);
    hdr.position.set(0, 0.06, pz);
    group.add(hdr);
  });
  [[-0.55, -0.52], [-0.58, -0.12], [-0.36, 0.45]].forEach(([sx, sz]) => {
    const soic = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.05, 0.18, 2, 0.01), mats.darkInk);
    soic.position.set(sx, 0.055, sz);
    group.add(soic);
  });
  [[0.56, 0.36], [0.56, 0.58]].forEach(([x, z]) => {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.28, 16), mats.silverMetal);
    cap.position.set(x, 0.17, z);
    addCleanEdges(cap, 35, 0.65);
    group.add(cap);
  });

  // 8x SMD passives along left and bottom buses
  [[-0.42, -0.24], [-0.42, -0.34], [-0.42, -0.44], [0.32, 0.48], [0.42, 0.48]].forEach(([px, pz]) => {
    const smd = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.045), mats.lightGray);
    smd.position.set(px, 0.045, pz);
    addCleanEdges(smd, 35, 0.6);
    group.add(smd);
  });

  // (A) Angled Probe Stylus: 24.0 x Ø 3.2 mm leaning up-and-right + swept cable
  const probe = new THREE.Group();
  probe.position.set(0.24, 0.56, -0.06);
  probe.rotation.z = -0.46;
  probe.rotation.x = 0.14;
  const pBody = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.064, 0.80, 16), mats.whiteBody);
  addCleanEdges(pBody, 30, 0.7);
  probe.add(pBody);
  const pTip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 16), mats.silverMetal);
  pTip.rotation.x = Math.PI;
  pTip.position.y = -0.50;
  probe.add(pTip);
  group.add(probe);

  const iotCablePts = [
    new THREE.Vector3(0.42, 0.92, -0.12),
    new THREE.Vector3(0.68, 1.06, -0.22),
    new THREE.Vector3(0.95, 1.02, -0.35)
  ];
  group.add(new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(iotCablePts), 16, 0.02, 8, false),
    mats.darkInk
  ));

  // (B) Waveform Display Box: 12.0 x 9.0 mm (0.48 x 0.36) + leader line
  const waveTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#18181b"; ctx.lineWidth = 10; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.beginPath();
    for (let x = 36; x < w - 36; x += 6) {
      const y = h / 2 + Math.sin((x - 36) * 0.04) * 120;
      if (x === 36) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  });
  const waveCard = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.02), new THREE.MeshBasicMaterial({ map: waveTex }));
  waveCard.position.set(-1.10, 0.28, -0.25);
  addCleanEdges(waveCard, 30, 0.65);
  group.add(waveCard);

  // (C) Line Chart Overlay: 12.0 x 9.0 mm (0.48 x 0.36)
  const chartTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#18181b"; ctx.lineWidth = 10; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.beginPath();
    ctx.moveTo(50, h - 70); ctx.lineTo(160, 220); ctx.lineTo(260, 270); ctx.lineTo(w - 50, 90);
    ctx.stroke();
  });
  const chartCard = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.02), new THREE.MeshBasicMaterial({ map: chartTex }));
  chartCard.position.set(1.08, 0.30, -0.15);
  addCleanEdges(chartCard, 30, 0.65);
  group.add(chartCard);

  // Leader lines from overlays & badges to PCB
  [
    [-0.86, 0.28, -0.25, -0.60, 0.04, -0.25],
    [0.84, 0.30, -0.15, 0.60, 0.04, -0.15],
    [-0.90, 0.05, 0.65, -0.62, 0.04, 0.35],
    [0.90, 0.06, 0.62, 0.56, 0.04, 0.45]
  ].forEach(([x0, y0, z0, x1, y1, z1]) => {
    group.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)]),
      new THREE.LineBasicMaterial({ color: 0x333338 })
    ));
  });

  // (D) Mini IC (with pins) & Cycle Badge: 8.5 x 8.5 mm (0.34 x 0.34)
  const miniIC = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.06, 0.34, 2, 0.02), mats.darkInk);
  miniIC.position.set(-1.08, 0.05, 0.65);
  group.add(miniIC);
  for (let i = -1; i <= 1; i++) {
    const mp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.06), mats.silverMetal);
    mp.position.set(-1.08 + i * 0.08, 0.04, 0.84); group.add(mp);
    const mp2 = mp.clone(); mp2.position.z = 0.46; group.add(mp2);
  }
  const cycleBg = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.02, 20), mats.whiteBody);
  cycleBg.position.set(1.06, 0.04, 0.62);
  addCleanEdges(cycleBg, 30, 0.6);
  group.add(cycleBg);
  const cycleRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 8, 24, Math.PI * 1.6), mats.darkInk);
  cycleRing.rotation.x = -Math.PI / 2;
  cycleRing.position.set(1.06, 0.06, 0.62);
  group.add(cycleRing);

  return group;
}

// 9. RD-PLT-01: Enterprise Web & Mobile Platform (86.0 x 58.0 mm, 1 unit = 30 mm)
function buildPlatformModel() {
  const group = new THREE.Group();
  const mats = createMaterials();

  const kbTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#f4f4f6"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#e4e4e8"; ctx.strokeStyle = "#222"; ctx.lineWidth = 3;
    ctx.fillRect(36, 36, w - 72, 230); ctx.strokeRect(36, 36, w - 72, 230);
    ctx.fillStyle = "#2b2b30";
    const kw = (w - 104) / 12, kh = 200 / 5;
    for (let r = 0; r < 5; r++) for (let c = 0; c < 12; c++) ctx.fillRect(52 + c * kw + 3, 48 + r * kh + 3, kw - 6, kh - 6);
    ctx.fillStyle = "#e8e8ec"; ctx.fillRect(w / 2 - 75, 290, 150, 110); ctx.strokeRect(w / 2 - 75, 290, 150, 110);
  });

  const screenTex = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#18181b"; ctx.lineWidth = 8; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = "#ededf0"; ctx.fillRect(10, 10, w - 20, 46);
    ctx.fillStyle = "#e4e4e8"; ctx.fillRect(28, 76, 95, h - 100);
    ctx.strokeRect(142, 76, w - 170, 175);
    ctx.fillRect(142, 270, (w - 186) / 2, h - 295);
    ctx.fillRect(158 + (w - 186) / 2, 270, (w - 186) / 2, h - 295);
  });

  // Laptop Assembly: 54.0 x 38.0 mm (1.80 x 1.267), 35.0 mm lid (1.167) open 105°
  const base = new THREE.Mesh(
    new RoundedBoxGeometry(1.80, 0.085, 1.267, 3, 0.035),
    [mats.lightGray, mats.lightGray, new THREE.MeshBasicMaterial({ map: kbTex }), mats.lightGray, mats.lightGray, mats.lightGray]
  );
  base.position.set(0.12, -0.36, -0.12);
  addOutline(base, 1.022);
  addCleanEdges(base, 30, 0.6);
  group.add(base);

  const lidGroup = new THREE.Group();
  lidGroup.position.set(0.12, -0.32, -0.74);
  lidGroup.rotation.x = -0.26;
  const lid = new THREE.Mesh(new RoundedBoxGeometry(1.80, 1.167, 0.055, 3, 0.025), mats.whiteBody);
  lid.position.y = 0.583;
  addOutline(lid, 1.022);
  addCleanEdges(lid, 30, 0.6);
  lidGroup.add(lid);
  const lidScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 1.04), new THREE.MeshBasicMaterial({ map: screenTex }));
  lidScreen.position.set(0, 0.583, 0.031);
  lidGroup.add(lidScreen);
  group.add(lidGroup);

  // Flat Tablet in front-left: 24.0 x 32.0 x 2.0 mm (0.80 x 1.067 x 0.067), clear of laptop base
  const tablet = new THREE.Mesh(
    new RoundedBoxGeometry(0.80, 0.067, 1.067, 3, 0.03),
    [mats.whiteBody, mats.whiteBody, new THREE.MeshBasicMaterial({ map: screenTex }), mats.whiteBody, mats.whiteBody, mats.whiteBody]
  );
  tablet.position.set(-1.16, -0.36, 1.08);
  addOutline(tablet, 1.03);
  addCleanEdges(tablet, 30, 0.6);
  group.add(tablet);
  const tabBtn = new THREE.Mesh(new THREE.RingGeometry(0.025, 0.04, 16), new THREE.MeshBasicMaterial({ color: 0x333338, side: THREE.DoubleSide }));
  tabBtn.rotation.x = -Math.PI / 2;
  tabBtn.position.set(-1.16, -0.324, 1.55);
  group.add(tabBtn);

  // Flat Smartphone in front-right: 15.0 x 29.0 x 2.0 mm (0.50 x 0.967 x 0.067), clear of laptop base
  const phone = new THREE.Mesh(
    new RoundedBoxGeometry(0.50, 0.067, 0.967, 3, 0.03),
    [mats.whiteBody, mats.whiteBody, new THREE.MeshBasicMaterial({ map: screenTex }), mats.whiteBody, mats.whiteBody, mats.whiteBody]
  );
  phone.position.set(1.18, -0.36, 1.04);
  addOutline(phone, 1.03);
  addCleanEdges(phone, 30, 0.6);
  group.add(phone);
  const notch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.01, 0.03), mats.darkInk);
  notch.position.set(1.18, -0.324, 0.60);
  group.add(notch);

  // (A) Floating Browser Card: 20.0 x 16.0 x 0.8 mm (0.667 x 0.533 x 0.027) + (B) Padlock Badge with shackle
  const browserCard = new THREE.Mesh(
    new RoundedBoxGeometry(0.667, 0.533, 0.027, 2, 0.02),
    [mats.whiteBody, mats.whiteBody, mats.whiteBody, mats.whiteBody, new THREE.MeshBasicMaterial({ map: screenTex }), mats.whiteBody]
  );
  browserCard.position.set(-0.98, 0.34, -0.18);
  browserCard.rotation.y = 0.25;
  addCleanEdges(browserCard, 30, 0.65);
  group.add(browserCard);

  const bLock = new THREE.Group();
  bLock.position.set(-0.14, -0.08, 0.03);
  const bLockBody = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.16, 0.05, 2, 0.02), mats.lightGray);
  addCleanEdges(bLockBody, 30, 0.7);
  bLock.add(bLockBody);
  const bShackle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 8, 16, Math.PI), mats.darkInk);
  bShackle.position.y = 0.08;
  bLock.add(bShackle);
  const bHole = new THREE.Mesh(new THREE.CircleGeometry(0.02, 10), mats.darkInk);
  bHole.position.z = 0.028;
  bLock.add(bHole);
  browserCard.add(bLock);

  // (C) Cloud Silhouette behind right side: 24.0 x 16.0 x 6.0 mm (0.80 x 0.533 x 0.20) + hanging node traces
  const cloudGroup = new THREE.Group();
  cloudGroup.position.set(1.08, 0.52, -0.52);
  [[0, 0.08, 0.24], [-0.22, -0.02, 0.18], [0.22, -0.02, 0.17]].forEach(([cx, cy, cr]) => {
    const puff = new THREE.Mesh(new THREE.CylinderGeometry(cr, cr, 0.18, 18), mats.whiteBody);
    puff.rotation.x = Math.PI / 2;
    puff.position.set(cx, cy, 0);
    addCleanEdges(puff, 32, 0.5);
    cloudGroup.add(puff);
  });
  [-0.14, 0, 0.14].forEach((tx, idx) => {
    const len = idx === 1 ? 0.26 : 0.18;
    cloudGroup.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(tx, -0.14, 0), new THREE.Vector3(tx, -0.14 - len, 0)]),
      new THREE.LineBasicMaterial({ color: 0x18181b })
    ));
    const node = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), mats.darkInk);
    node.position.set(tx, -0.14 - len, 0);
    cloudGroup.add(node);
  });
  group.add(cloudGroup);

  // Connecting circuit lines between Tablet, Smartphone, Browser Card, Cloud, and Laptop
  [
    [[-1.16, -0.34, 0.54], [-1.16, -0.34, 0.12], [-0.78, -0.34, 0.12]],
    [[1.18, -0.34, 0.55], [1.18, -0.34, 0.12], [1.02, -0.34, 0.12]],
    [[-0.98, 0.06, -0.18], [-0.98, -0.34, -0.18], [-0.78, -0.34, -0.18]],
    [[1.08, 0.22, -0.52], [1.08, -0.34, -0.52], [1.02, -0.34, -0.52]]
  ].forEach((pts) => {
    const vecs = pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    group.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(vecs),
      new THREE.LineBasicMaterial({ color: 0x333338 })
    ));
  });

  return group;
}

const BUILDERS = {
  "hero-keycap": buildHeroKeycap,
  "entry-keycap": buildHeroKeycap,
  shield: buildShieldModel,
  pcb: buildPCBModel,
  devices: buildDevicesModel,
  network: buildNetworkModel,
  lab: buildLabModel,
  "server-shield": buildServerShieldModel,
  "iot-pcb": buildIotPcbModel,
  platform: buildPlatformModel
};

let sharedAudioCtx = null;
function playMechanicalSwitchSound() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
  if (sharedAudioCtx.state === "suspended") sharedAudioCtx.resume();

  const ctx = sharedAudioCtx;
  const now = ctx.currentTime;

  // 1. Tactile click transient (bandpass noise burst)
  const clickLen = Math.floor(ctx.sampleRate * 0.014);
  const noiseBuf = ctx.createBuffer(1, clickLen, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < clickLen; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (clickLen * 0.28));
  }
  const clickSrc = ctx.createBufferSource();
  clickSrc.buffer = noiseBuf;
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = "bandpass";
  bandpass.frequency.setValueAtTime(3400, now);
  bandpass.Q.setValueAtTime(1.8, now);
  const clickGain = ctx.createGain();
  clickGain.gain.setValueAtTime(0.55, now);
  clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.014);
  clickSrc.connect(bandpass).connect(clickGain).connect(ctx.destination);
  clickSrc.start(now);

  // 2. Bottom-out housing thock
  const thockOsc = ctx.createOscillator();
  thockOsc.type = "triangle";
  thockOsc.frequency.setValueAtTime(195, now);
  thockOsc.frequency.exponentialRampToValueAtTime(72, now + 0.045);
  const thockGain = ctx.createGain();
  thockGain.gain.setValueAtTime(0.42, now);
  thockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
  thockOsc.connect(thockGain).connect(ctx.destination);
  thockOsc.start(now);
  thockOsc.stop(now + 0.05);

  // 3. Upstroke return clack (~85 ms later)
  const upTime = now + 0.085;
  const upOsc = ctx.createOscillator();
  upOsc.type = "sine";
  upOsc.frequency.setValueAtTime(260, upTime);
  upOsc.frequency.exponentialRampToValueAtTime(115, upTime + 0.025);
  const upGain = ctx.createGain();
  upGain.gain.setValueAtTime(0.22, upTime);
  upGain.gain.exponentialRampToValueAtTime(0.001, upTime + 0.028);
  upOsc.connect(upGain).connect(ctx.destination);
  upOsc.start(upTime);
  upOsc.stop(upTime + 0.03);
}

const MAX_ACTIVE_CONTEXTS = IS_LOW_SPEC ? 3 : 6;
const MAX_DPR = IS_LOW_SPEC ? 1.35 : 2.25;
const activeStages = [];

function evictOldestHiddenStage() {
  if (activeStages.length < MAX_ACTIVE_CONTEXTS) return;
  const idx = activeStages.findIndex((s) => !s.isVisible());
  const victimIdx = idx !== -1 ? idx : 0;
  const victim = activeStages.splice(victimIdx, 1)[0];
  if (victim) victim.suspend();
}

function initStage(el) {
  if (el._stageActive) return;
  const kind = el.dataset.model;
  const builder = BUILDERS[kind];
  if (!builder) return;

  evictOldestHiddenStage();
  el._stageActive = true;
  el.querySelectorAll("img.stage-snapshot, canvas").forEach((n) => n.remove());

  const w = el.clientWidth || 320;
  const h = el.clientHeight || 240;

  const scene = new THREE.Scene();
  const fov = kind === "lab"
    ? 28
    : (kind === "hero-keycap" || kind === "entry-keycap" || kind === "shield" || kind === "pcb" || kind === "network" || kind === "server-shield" || kind === "iot-pcb" || kind === "platform") ? 24 : 30;
  const camera = new THREE.PerspectiveCamera(fov, w / h, 0.1, 100);
  if (kind === "hero-keycap" || kind === "entry-keycap") {
    camera.position.set(-7.4, 5.8, 7.4);
  } else if (kind === "shield") {
    camera.position.set(-3.8, 2.1, 7.0);
  } else if (kind === "pcb") {
    camera.position.set(3.8, 3.8, 3.8);
  } else if (kind === "devices") {
    camera.position.set(-4.4, 3.2, 5.2);
  } else if (kind === "network") {
    camera.position.set(4.6, 3.4, 4.8);
  } else if (kind === "lab") {
    camera.position.set(1.9, 4.7, 7.2);
  } else if (kind === "server-shield") {
    camera.position.set(-4.8, 3.6, 6.4);
  } else if (kind === "iot-pcb") {
    camera.position.set(3.8, 4.0, 5.0);
  } else if (kind === "platform") {
    camera.position.set(-4.4, 3.6, 6.2);
  } else {
    camera.position.set(3.8, 2.7, 4.4);
  }

  const renderer = new THREE.WebGLRenderer({
    antialias: !IS_LOW_SPEC,
    alpha: true,
    powerPreference: IS_LOW_SPEC ? "default" : "high-performance"
  });
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
  el.appendChild(renderer.domElement);

  const hemi = new THREE.HemisphereLight(0xffffff, 0xe4e4e7, 1.65);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 1.15);
  key.position.set(4, 6, 5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xe4e4e7, 0.6);
  rim.position.set(-5, 2, -4);
  scene.add(rim);

  const model = builder();
  scene.add(model);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enableZoom = false;
  controls.enablePan = false;
  if (kind === "lab") {
    controls.target.set(0.05, -0.05, 0);
  }
  controls.autoRotate = !["hero-keycap", "entry-keycap", "shield", "pcb", "devices", "network", "lab", "server-shield", "iot-pcb", "platform"].includes(kind);
  controls.autoRotateSpeed = 1.1;

  const basePos = camera.position.clone();
  const baseTarget = controls.target.clone();

  function updateCameraFit(nw, nh) {
    const aspect = nw / nh;
    const fitScale = aspect < 1.35 ? Math.min(1.65, 1.35 / Math.max(0.55, aspect)) : 1;
    const dir = basePos.clone().sub(baseTarget);
    camera.position.copy(baseTarget).addScaledVector(dir, fitScale);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
  updateCameraFit(w, h);

  let resizeRaf = 0;
  function onResize() {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      const nw = el.clientWidth;
      const nh = el.clientHeight;
      if (!nw || !nh) return;
      updateCameraFit(nw, nh);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
      renderer.setSize(nw, nh);
      if (!rafId) renderer.render(scene, camera);
    });
  }
  let ro = null;
  if (typeof ResizeObserver !== "undefined") {
    ro = new ResizeObserver(onResize);
    ro.observe(el);
  } else {
    window.addEventListener("resize", onResize, { passive: true });
  }

  // Render an initial frame immediately, then only animate while visible in viewport
  renderer.render(scene, camera);
  const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let t = 0;
  let isVisible = false;
  let rafId = 0;
  let pressProgress = 0;
  let isPressing = false;

  if ((kind === "hero-keycap" || kind === "entry-keycap") && model.userData.capGroup) {
    let downX = 0, downY = 0, downTime = 0;
    let entered = false;

    const runPressStep = () => {
      if (!isPressing || !model.userData.capGroup) return;
      model.userData.capGroup.position.y = -0.22 * Math.sin(pressProgress * Math.PI);
      pressProgress -= 0.12;
      if (pressProgress <= 0) {
        pressProgress = 0;
        isPressing = false;
        model.userData.capGroup.position.y = 0;
      } else if (reducedMotion || !isVisible) {
        renderer.render(scene, camera);
        requestAnimationFrame(runPressStep);
        return;
      }
      renderer.render(scene, camera);
    };

    const triggerKeyPress = () => {
      try { playMechanicalSwitchSound(); } catch (_) {}
      isPressing = true;
      pressProgress = 1;
      if (reducedMotion || !isVisible) {
        requestAnimationFrame(runPressStep);
      } else if (!rafId) {
        animate();
      }

      if (kind === "entry-keycap" && !entered) {
        entered = true;
        const promptEl = document.getElementById("entryPrompt");
        if (promptEl) promptEl.textContent = "INITIALIZING REDDOT // ACCESS GRANTED";
        setTimeout(() => {
          const gate = document.getElementById("entryGate");
          if (gate) {
            gate.classList.add("is-leaving");
            document.body.classList.remove("gate-locked");
            setTimeout(() => {
              gate.classList.add("is-hidden");
              disposeStage();
            }, 460);
          }
        }, 280);
      }
    };

    let lastTapAt = 0;
    const handleTap = (moved, elapsed) => {
      const nowMs = performance.now();
      if (nowMs - lastTapAt < 250) return;
      if (moved < 20 && elapsed < 550) {
        lastTapAt = nowMs;
        triggerKeyPress();
      }
    };

    // Capture phase on container ensures OrbitControls never swallows taps on iPhone/iPad Safari
    el.addEventListener("pointerdown", (e) => {
      downX = e.clientX;
      downY = e.clientY;
      downTime = performance.now();
    }, { capture: true, passive: true });
    el.addEventListener("pointerup", (e) => {
      const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
      const elapsed = performance.now() - downTime;
      handleTap(moved, elapsed);
    }, { capture: true, passive: true });
    el.addEventListener("touchstart", (e) => {
      if (e.touches && e.touches[0]) {
        downX = e.touches[0].clientX;
        downY = e.touches[0].clientY;
        downTime = performance.now();
      }
    }, { capture: true, passive: true });
    el.addEventListener("touchend", (e) => {
      if (e.changedTouches && e.changedTouches[0]) {
        const moved = Math.hypot(e.changedTouches[0].clientX - downX, e.changedTouches[0].clientY - downY);
        const elapsed = performance.now() - downTime;
        handleTap(moved, elapsed);
      }
    }, { capture: true, passive: true });

    if (kind === "entry-keycap") {
      const onKeyDown = (e) => {
        if (entered) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          window.removeEventListener("keydown", onKeyDown);
          triggerKeyPress();
        }
      };
      window.addEventListener("keydown", onKeyDown);

      const skipBtn = document.getElementById("entrySkipBtn");
      if (skipBtn) {
        skipBtn.addEventListener("click", () => {
          if (entered) return;
          window.removeEventListener("keydown", onKeyDown);
          triggerKeyPress();
        });
      }
    }
  }

  let disposed = false;

  function disposeStage() {
    if (disposed) return;
    disposed = true;
    isVisible = false;
    el._stageActive = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (ro) ro.disconnect();
    io.disconnect();
    controls.dispose();
    renderer.dispose();
    if (renderer.domElement.parentNode === el) {
      el.removeChild(renderer.domElement);
    }
    const idx = activeStages.findIndex((s) => s.el === el);
    if (idx !== -1) activeStages.splice(idx, 1);
  }

  function suspendStage() {
    if (disposed) return;
    try {
      renderer.render(scene, camera);
      const snap = document.createElement("img");
      snap.className = "stage-snapshot";
      snap.alt = "";
      snap.src = renderer.domElement.toDataURL("image/png");
      snap.style.cssText = "width:100%;height:100%;object-fit:contain;display:block;pointer-events:none;";
      el.appendChild(snap);
    } catch (_) {}
    disposeStage();
    if (window._reddotLazyObserver) {
      window._reddotLazyObserver.observe(el);
    }
  }

  let lastFrameAt = 0;
  let isInteracting = false;
  controls.addEventListener("start", () => { isInteracting = true; });
  controls.addEventListener("end", () => { isInteracting = false; });

  function animate(now) {
    if (disposed || !isVisible || document.hidden || (reducedMotion && !isPressing)) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(animate);
    if (IS_LOW_SPEC && !isPressing && !isInteracting && now && (now - lastFrameAt) < 42) {
      return;
    }
    lastFrameAt = now || performance.now();
    if (!reducedMotion) {
      t += IS_LOW_SPEC ? 0.028 : 0.015;
      model.position.y = Math.sin(t) * 0.04;
      if (["hero-keycap", "entry-keycap", "shield", "pcb", "devices", "network", "lab", "server-shield", "iot-pcb", "platform"].includes(kind)) {
        model.rotation.y = Math.sin(t * 0.65) * 0.12;
      }
    }
    if (isPressing && model.userData.capGroup) {
      model.userData.capGroup.position.y = -0.22 * Math.sin(pressProgress * Math.PI);
      pressProgress -= 0.12;
      if (pressProgress <= 0) {
        pressProgress = 0;
        isPressing = false;
        model.userData.capGroup.position.y = 0;
      }
    }
    controls.update();
    renderer.render(scene, camera);
  }

  const io = new IntersectionObserver((entries) => {
    if (disposed) return;
    isVisible = entries[0].isIntersecting;
    if (isVisible) {
      if (renderer.getContext().isContextLost()) {
        disposeStage();
        initStage(el);
        return;
      }
      if (!rafId && (!reducedMotion || isPressing)) animate();
    }
  }, { threshold: 0.05 });
  io.observe(el);

  renderer.domElement.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    disposeStage();
    if (window._reddotLazyObserver) window._reddotLazyObserver.observe(el);
  });

  document.addEventListener("visibilitychange", () => {
    if (!disposed && !document.hidden && isVisible && !rafId && !reducedMotion) animate();
  });

  activeStages.push({
    el,
    isVisible: () => isVisible,
    suspend: suspendStage
  });
}

// Initialize entry-keycap immediately; defer hero-keycap & below-the-fold models
// to idle/scroll so initial load is instant and low-spec devices stay smooth
const stageElements = Array.from(document.querySelectorAll("[data-model]"));
const scheduleStageInit = (el) => {
  if (el._stageActive) return;
  const run = () => {
    if (!el._stageActive) {
      try {
        initStage(el);
      } catch (err) {
        console.error("3D stage init failed:", el.dataset.model, err);
      }
    }
  };
  if ("requestIdleCallback" in window && el.dataset.model !== "entry-keycap") {
    requestIdleCallback(run, { timeout: 600 });
  } else {
    run();
  }
};

if ("IntersectionObserver" in window) {
  window._reddotLazyObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      observer.unobserve(el);
      scheduleStageInit(el);
    });
  }, { rootMargin: IS_LOW_SPEC ? "220px 0px" : "450px 0px", threshold: 0.01 });
}

stageElements.forEach((el) => {
  if (el.dataset.model === "entry-keycap") {
    scheduleStageInit(el);
  } else if (window._reddotLazyObserver) {
    window._reddotLazyObserver.observe(el);
  } else {
    scheduleStageInit(el);
  }
});
