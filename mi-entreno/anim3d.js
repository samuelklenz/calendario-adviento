// Mi Entreno — animación 3D con una persona realista (chica o chico).
// Usa las mismas posturas que el muñeco 2D: el resolvedor 2D da dónde van cadera,
// hombros, manos y pies, y aquí se pasan a 3D y se mueven los huesos del modelo.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const MODELOS = { m: '/modelos/mujer.glb', h: '/modelos/hombre.glb' };
const FLOOR = 150;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const cache = {};

function cargar(sexo) {
  if (!cache[sexo]) cache[sexo] = new GLTFLoader().loadAsync(MODELOS[sexo]);
  return cache[sexo];
}

// ---------- preparación del modelo ----------
function prepararModelo(gltf) {
  const root = gltf.scene.clone(true);
  // clonar la malla con esqueleto (SkeletonUtils simplificado)
  const srcBones = {}, dstBones = {};
  gltf.scene.traverse(o => { if (o.isBone) srcBones[o.name] = o; });
  root.traverse(o => { if (o.isBone) dstBones[o.name] = o; });
  root.traverse(o => {
    if (o.isSkinnedMesh) {
      const sk = o.skeleton;
      const bones = sk.bones.map(b => dstBones[b.name]);
      o.bind(new THREE.Skeleton(bones, sk.boneInverses), o.bindMatrix);
      o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => { if (m.map) m.map.colorSpace = THREE.SRGBColorSpace; m.metalness = 0; m.roughness = Math.max(0.55, m.roughness ?? 0.7); });
    } else if (o.isMesh) { o.castShadow = true; }
  });
  // huesos por nombre sin el prefijo de Mixamo
  const B = {};
  root.traverse(o => { if (o.isBone) B[o.name.replace(/^mixamorig:?/, '')] = o; });
  return { root, B };
}

const tmpQ = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion();
const wp = b => b.getWorldPosition(V());
function setWorldQuat(bone, qWorld) {
  bone.parent.getWorldQuaternion(tmpQ);
  bone.quaternion.copy(tmpQ.invert().multiply(qWorld));
  bone.updateMatrixWorld(true);
}
// gira el hueso para que su hijo quede en la dirección "d" (giro mínimo desde donde está)
function apuntar(bone, child, d) {
  const a = wp(bone), c = wp(child);
  const cur = c.sub(a).normalize();
  const want = d.clone().normalize();
  if (cur.lengthSq() < 1e-9 || want.lengthSq() < 1e-9) return;
  const q = new THREE.Quaternion().setFromUnitVectors(cur, want);
  bone.getWorldQuaternion(tmpQ2);
  setWorldQuat(bone, q.multiply(tmpQ2));
}
// dos huesos (muslo+pierna / brazo+antebrazo) que llegan a "T" doblando hacia "pole"
function ik2(A, T, l1, l2, pole) {
  const d0 = T.clone().sub(A);
  let d = d0.length();
  const dir = d0.clone().normalize();
  d = Math.min(Math.max(d, Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-3);
  const a = Math.acos(THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  let side = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir)));
  if (side.lengthSq() < 1e-8) side = V(0, 0, 1).sub(dir.clone().multiplyScalar(dir.z));
  side.normalize();
  return A.clone().add(dir.clone().multiplyScalar(Math.cos(a) * l1)).add(side.multiplyScalar(Math.sin(a) * l1));
}

// ---------- escena ----------
function crearEscena(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: !!window.__QA3D });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#141821');
  scene.fog = new THREE.Fog('#141821', 6, 14);
  const cam = new THREE.PerspectiveCamera(32, 1.35, 0.05, 50);
  scene.add(new THREE.HemisphereLight('#dfe8ff', '#2a2230', 1.3));
  const sun = new THREE.DirectionalLight('#ffffff', 2.4);
  sun.position.set(-2.5, 4.5, 3); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 0.5, far: 12 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight('#9fc4ff', 0.9); rim.position.set(2, 2.5, -3); scene.add(rim);
  // suelo de gimnasio con sombra
  const floor = new THREE.Mesh(new THREE.CircleGeometry(4.5, 64), new THREE.MeshStandardMaterial({ color: '#232836', roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const grid = new THREE.GridHelper(9, 18, '#30374a', '#2a3040'); grid.position.y = 0.002; scene.add(grid);
  const controls = new OrbitControls(cam, renderer.domElement);
  controls.enableDamping = true; controls.enablePan = false;
  controls.minDistance = 1.5; controls.maxDistance = 8; controls.maxPolarAngle = Math.PI * 0.53;
  return { renderer, scene, cam, controls, sun, floor, grid };
}

const MAT = {
  eq: new THREE.MeshStandardMaterial({ color: '#4f586d', roughness: 0.6, metalness: 0.2 }),
  eq2: new THREE.MeshStandardMaterial({ color: '#2f3544', roughness: 0.7, metalness: 0.2 }),
  metal: new THREE.MeshStandardMaterial({ color: '#b8c0cf', roughness: 0.3, metalness: 0.85 }),
  plate: new THREE.MeshStandardMaterial({ color: '#1d2029', roughness: 0.5, metalness: 0.3 }),
  pad: new THREE.MeshStandardMaterial({ color: '#2b3450', roughness: 0.8 }),
  red: new THREE.MeshStandardMaterial({ color: '#e5484d', roughness: 0.6 }),
  wood: new THREE.MeshStandardMaterial({ color: '#7a5c3e', roughness: 0.8 }),
  green: new THREE.MeshStandardMaterial({ color: '#3f7d5a', roughness: 0.8 }),
  blue: new THREE.MeshStandardMaterial({ color: '#4aa3d8', roughness: 0.4 }),
  towel: new THREE.MeshStandardMaterial({ color: '#d9c46b', roughness: 0.9 })
};
const colorMat = c => {
  if (!c) return MAT.eq;
  if (/7a5c3e|6b4f35/i.test(c)) return MAT.wood;
  if (/3a4152/i.test(c)) return MAT.eq2;
  if (/2a3550/i.test(c)) return MAT.pad;
  return MAT.eq;
};
function cilindro(a, b, r, mat) {
  const d = b.clone().sub(a), len = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, Math.max(len, 1e-3), 14), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function caja(c, s, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(s.x, s.y, s.z), mat);
  m.position.copy(c); m.castShadow = true; m.receiveShadow = true; return m;
}
function mancuerna() {
  const g = new THREE.Group();
  g.add(cilindro(V(-0.09, 0, 0), V(0.09, 0, 0), 0.016, MAT.metal));
  [-1, 1].forEach(s => { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.07, 8), MAT.plate); h.rotation.z = Math.PI / 2; h.position.x = s * 0.1; h.castShadow = true; g.add(h); });
  return g;
}
function barra() {
  const g = new THREE.Group();
  g.add(cilindro(V(-0.95, 0, 0), V(0.95, 0, 0), 0.014, MAT.metal));
  [-1, 1].forEach(s => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 28), MAT.plate); p.rotation.z = Math.PI / 2; p.position.x = s * 0.66; p.castShadow = true; g.add(p);
    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 24), MAT.plate); p2.rotation.z = Math.PI / 2; p2.position.x = s * 0.715; p2.castShadow = true; g.add(p2);
  });
  return g;
}
function pesaRusa() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), MAT.plate); b.position.y = -0.12; b.castShadow = true; g.add(b);
  const asa = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 8, 20, Math.PI), MAT.plate); asa.position.y = -0.05; g.add(asa);
  return g;
}

// ---------- el "director": pasa la postura 2D al esqueleto 3D ----------
class Persona {
  constructor(gltf) {
    const { root, B } = prepararModelo(gltf);
    this.root = root; this.B = B;
    root.updateMatrixWorld(true);
    // altura real del modelo y escala para que mida ~1,68 m
    const box = new THREE.Box3().setFromObject(root);
    const alto = box.max.y - box.min.y;
    const k = 1.68 / alto;
    root.scale.multiplyScalar(k);
    root.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(root);
    root.position.y -= box2.min.y;
    root.position.x -= (box2.min.x + box2.max.x) / 2;
    root.position.z -= (box2.min.z + box2.max.z) / 2;
    root.updateMatrixWorld(true);
    this.rest = {};
    Object.entries(B).forEach(([n, b]) => { this.rest[n] = b.quaternion.clone(); });
    this.hipsRestQW = B.Hips.getWorldQuaternion(new THREE.Quaternion());
    const len = (a, b) => wp(B[a]).distanceTo(wp(B[b]));
    this.L = {
      th: len('LeftUpLeg', 'LeftLeg'), sh: len('LeftLeg', 'LeftFoot'),
      ua: len('LeftArm', 'LeftForeArm'), fa: len('LeftForeArm', 'LeftHand')
    };
    this.s = (this.L.th + this.L.sh) / 64;      // metros por unidad 2D
    this.ankle = wp(B.LeftFoot).y;              // altura del tobillo de pie
    this.hipW = Math.abs(wp(B.LeftUpLeg).x - wp(B.RightUpLeg).x) / 2;
    this.hipDrop = wp(B.Hips).y - wp(B.LeftUpLeg).y; // la cadera del modelo está algo por encima de las articulaciones
    // ángulo del pie en reposo (cuánto apunta hacia abajo)
    const fv = wp(B.LeftToeBase).sub(wp(B.LeftFoot));
    this.footRest = Math.atan2(-fv.y, Math.hypot(fv.x, fv.z)) * 180 / Math.PI;
    // eje del agarre (de lado a lado de la palma) medido en reposo, para orientar las mancuernas
    this.grip = {};
    ['Left', 'Right'].forEach(sd => {
      const h = B[sd + 'Hand']; const qw = h.getWorldQuaternion(new THREE.Quaternion()).invert();
      const idx = B[sd + 'HandIndex1'], pk = B[sd + 'HandPinky1'];
      const ax = idx && pk ? wp(idx).sub(wp(pk)).normalize() : V(0, 0, 1);
      this.grip[sd] = ax.applyQuaternion(qw);
    });
  }
  ejeAgarre(sd) { return this.grip[sd].clone().applyQuaternion(this.B[sd + 'Hand'].getWorldQuaternion(new THREE.Quaternion())).normalize(); }
  reset() { Object.entries(this.B).forEach(([n, b]) => b.quaternion.copy(this.rest[n])); this.root.updateMatrixWorld(true); }

  // dibuja la postura p (en coordenadas 2D) con la vista indicada
  poner(p, an) {
    const B = this.B, s = this.s;
    const P = window.Muneco.solve(p);
    const view = an.view === 'arriba' ? 'arriba' : (P.v === 'f' ? 'f' : 's');
    const cx = an._cx;
    this.reset();
    const tl = p.tl || 42;
    // de 2D a 3D
    let map, dir2;
    if (view === 's') {
      map = (q, lat = 0) => V(lat, (FLOOR - q[1]) * s + this.ankle, (q[0] - cx) * s);
      dir2 = v => V(0, -v[1], v[0]).normalize();
    } else if (view === 'f') {
      const lean = Math.sqrt(Math.max(0, 42 * 42 - tl * tl)) * s; // tronco inclinado hacia la cámara
      this._lean = lean;
      map = (q, z = 0) => V((q[0] - cx) * s, (FLOOR - q[1]) * s + this.ankle, z);
      dir2 = v => V(v[0], -v[1], 0).normalize();
    } else {
      // vista desde arriba: la persona está tumbada boca arriba en un banco
      const Y = 0.56, cy = P.H[1];
      map = (q, y = Y) => V((q[0] - cx) * s, y, (q[1] - cy) * s);
      dir2 = v => V(v[0], 0, v[1]).normalize();
    }
    // --- tronco ---
    let up;
    if (view === 's') up = dir2([P.S[0] - P.H[0], P.S[1] - P.H[1]]);
    else if (view === 'f') {
      const v = V(P.S[0] - P.H[0], -(P.S[1] - P.H[1]), 0).multiplyScalar(s);
      v.z = this._lean; up = v.normalize();
    } else up = V(0, 0, -1);
    const X = V(1, 0, 0);
    const fwd = X.clone().cross(up).normalize();
    const right = up.clone().cross(fwd).normalize();
    const m = new THREE.Matrix4().makeBasis(right, up, fwd);
    const qBody = new THREE.Quaternion().setFromRotationMatrix(m);
    setWorldQuat(B.Hips, qBody.clone().multiply(this.hipsRestQW));
    // posición de la cadera: el punto H de 2D son las articulaciones de la cadera
    const Hw = map(P.H);
    const hipsW = Hw.clone().add(up.clone().multiplyScalar(this.hipDrop));
    B.Hips.position.copy(B.Hips.parent.worldToLocal(hipsW.clone()));
    B.Hips.updateMatrixWorld(true);
    if (view === 's' && P.arms[0].b[1] >= 144 && P.arms[0].c[1] >= 144) {
      // plancha sobre antebrazos: baja el cuerpo hasta que los codos llegan al suelo
      const sy = Math.max(wp(B.RightArm).y, wp(B.LeftArm).y);
      const dy = THREE.MathUtils.clamp(sy - (this.L.ua + 0.06), 0, 0.2);
      if (dy > 0) { hipsW.y -= dy; B.Hips.position.copy(B.Hips.parent.worldToLocal(hipsW.clone())); B.Hips.updateMatrixWorld(true); }
    }
    // inclinación suave de la columna (reparte un poco el giro)
    // --- cabeza ---
    let hdir = up.clone();
    if (view === 's' && p.hd != null) { const a = p.hd * Math.PI / 180; hdir = dir2([Math.cos(a), Math.sin(a)]); }
    if (view === 'f' && p.hd != null && p.hd > 0 && tl < 30) hdir = up.clone().add(V(0, -0.6, 0)).normalize();
    if (fwd.y > 0.6 && p.hd == null) hdir = up.clone().add(fwd.clone().multiplyScalar(0.35)).normalize(); // tumbada boca arriba: barbilla un poco hacia el pecho
    apuntar(B.Neck, B.Head, up.clone().lerp(hdir, 0.5).normalize());
    apuntar(B.Head, B.HeadTop_End || B.Head.children[0], hdir);

    // --- piernas y brazos ---
    const lado = ['Right', 'Left']; // en 2D: miembro 0 = el de cerca (derecha del cuerpo), 1 = el de lejos
    const ladoF = i => (P.legs[i].a[0] < P.H[0] ? 'Right' : 'Left'); // en vista frontal, el de la izquierda de la pantalla
    const sideOf = i => (view === 's' ? lado[i] : ladoF(i));
    const latS = sd => (sd === 'Left' ? 1 : -1);
    const scaleLeg = (this.L.th + this.L.sh) / (64 * s);
    for (let i = 0; i < 2; i++) {
      const sd = sideOf(i), lg = P.legs[i];
      const up_ = B[sd + 'UpLeg'], kn = B[sd + 'Leg'], ft = B[sd + 'Foot'];
      const A = wp(up_);
      let T, pole;
      if (view === 's') {
        T = map(lg.c, A.x);
        pole = dir2([lg.b[0] - (lg.a[0] + lg.c[0]) / 2, lg.b[1] - (lg.a[1] + lg.c[1]) / 2]);
      } else if (view === 'f') {
        T = map(lg.c, 0); T.x += latS(sd) * 0.02;
        pole = fwd.clone();
        const off = lg.b[0] - (lg.a[0] + lg.c[0]) / 2; pole.x += off * 0.04;
      } else {
        // tumbada: pies apoyados en el suelo a los lados del banco
        T = V(latS(sd) * 0.3, this.ankle, A.z + 0.55);
        pole = V(latS(sd) * 0.4, 1, 0);
      }
      T.y = Math.max(T.y, this.ankle * 0.8);
      T = A.clone().add(T.sub(A).multiplyScalar(scaleLeg));
      if (pole.lengthSq() < 1e-6) pole = fwd.clone();
      const J = ik2(A, T, this.L.th, this.L.sh, pole.normalize());
      apuntar(up_, kn, J.clone().sub(A));
      apuntar(kn, ft, T.clone().sub(wp(kn)));
      // pie
      const toe = B[sd + 'ToeBase'];
      if (toe) {
        let fdv;
        const fd = P.fd[i];
        if (view === 's') { const a = (fd + this.footRest) * Math.PI / 180; fdv = dir2([Math.cos(a), Math.sin(a)]); }
        else if (view === 'f') { fdv = V(latS(sd) * 0.15, -Math.sin(this.footRest * Math.PI / 180), 1); }
        else fdv = V(0, -0.5, 1);
        apuntar(ft, toe, fdv);
      }
    }
    const big = [0, 1];
    for (const i of big) {
      const sd = view === 's' ? lado[i] : (P.arms[i].a[0] < P.H[0] ? 'Right' : 'Left');
      const ar = P.arms[i];
      const ua = B[sd + 'Arm'], fa = B[sd + 'ForeArm'], hd = B[sd + 'Hand'];
      const A = wp(ua);
      const armK = (this.L.ua + this.L.fa) / (46 * s);
      let T, pole;
      if (view === 's') {
        const rel = V(0, -(ar.c[1] - ar.a[1]), ar.c[0] - ar.a[0]).multiplyScalar(s * armK);
        T = A.clone().add(rel);
        if (ar.c[1] >= 145) { T = map(ar.c, A.x); T.y = 0.04; } // manos en el suelo: van al sitio exacto
        pole = dir2([ar.b[0] - (ar.a[0] + ar.c[0]) / 2, ar.b[1] - (ar.a[1] + ar.c[1]) / 2]);
        if (pole.lengthSq() < 1e-6) pole = V(0, -1, -0.3);
        pole.x += latS(sd) * 0.35;
      } else if (view === 'f') {
        const rel = V(ar.c[0] - ar.a[0], -(ar.c[1] - ar.a[1]), 0).multiplyScalar(s * armK);
        T = A.clone().add(rel);
        if (tl < 30) T.z = A.z; // inclinada hacia delante: los brazos cuelgan justo debajo
        if (ar.c[1] >= 145) T.y = 0.035;
        pole = V(ar.b[0] - (ar.a[0] + ar.c[0]) / 2, -(ar.b[1] - (ar.a[1] + ar.c[1]) / 2), 0);
        if (pole.lengthSq() < 1e-4) pole = V(latS(sd), -0.3, -0.5); else pole.normalize().add(V(0, 0, -0.4));
      } else {
        // aperturas tumbada: las manos suben hasta casi estirar el brazo
        const R = (this.L.ua + this.L.fa) * 0.93;
        const dx = (ar.c[0] - ar.a[0]) * s * armK, dz = (ar.c[1] - ar.a[1]) * s * armK * 0.4;
        const h = Math.sqrt(Math.max(0, R * R - dx * dx - dz * dz));
        T = A.clone().add(V(dx, h, dz));
        pole = V(latS(sd), -0.6, 0.4);
      }
      let J = ik2(A, T, this.L.ua, this.L.fa, pole.normalize());
      if (view === 's' && ar.b[1] >= 144 && ar.c[1] >= 144) {
        // antebrazos apoyados en el suelo (plancha): codo y mano en su sitio
        J = map(ar.b, A.x); J.y = 0.05;
        const dJ = J.clone().sub(A); if (dJ.length() > this.L.ua) J = A.clone().add(dJ.setLength(this.L.ua));
        T = J.clone().add(V(0, 0, (ar.c[0] - ar.b[0]) >= 0 ? this.L.fa : -this.L.fa)); T.y = 0.045;
      }
      apuntar(ua, fa, J.clone().sub(A));
      apuntar(fa, hd, T.clone().sub(wp(fa)));
      // la mano sigue al antebrazo; dedos medio cerrados agarrando
      this.agarre(sd);
    }
    this.root.updateMatrixWorld(true);
    return P;
  }
  agarre(sd) {
    const B = this.B;
    ['Index', 'Middle', 'Ring', 'Pinky'].forEach(f => {
      [1, 2, 3].forEach(n => {
        const b = B[`${sd}Hand${f}${n}`]; if (!b) return;
        b.quaternion.copy(this.rest[`${sd}Hand${f}${n}`]).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), (sd === 'Left' ? 1 : -1) * 0.75));
      });
    });
  }
  // punto del cuerpo para colgar aparatos (como pointOf en 2D)
  punto(ref) {
    const B = this.B;
    const k = typeof ref === 'string' ? ref : ref.at;
    const R = 'Right', L = 'Left';
    const pos = {
      a0: () => this.mano(R), a1: () => this.mano(L),
      am: () => this.mano(R).add(this.mano(L)).multiplyScalar(0.5),
      f0: () => wp(B[R + 'Foot']), f1: () => wp(B[L + 'Foot']),
      k0: () => wp(B[R + 'Leg']), k1: () => wp(B[L + 'Leg']),
      h: () => wp(B.Hips), s: () => wp(B.RightArm).add(wp(B.LeftArm)).multiplyScalar(0.5), hd: () => wp(B.Head)
    }[k];
    return pos ? pos() : null;
  }
  mano(sd) {
    const B = this.B;
    const h = wp(B[sd + 'Hand']), m = B[sd + 'HandMiddle1'] ? wp(B[sd + 'HandMiddle1']) : h;
    return h.lerp(m, 0.75);
  }
}

// ---------- aparatos ----------
function montarProps(an, per, scene, view, cx) {
  const g = new THREE.Group(); scene.add(g);
  const s = per.s, ank = per.ankle;
  const map = q => view === 'f' ? V((q[0] - cx) * s, (FLOOR - q[1]) * s + ank * 0.0, 0) : V(0, (FLOOR - q[1]) * s, (q[0] - cx) * s);
  const dyn = [];
  const fixY = v => { v.y = Math.max(0, v.y); return v; };
  for (const it of an.props || []) {
    const mat = colorMat(it.c);
    if (it.k === 'rect' && view !== 'arriba') {
      const [x, y, w, h] = it.r;
      const a = map([x, y + h]), b = map([x + w, y]);
      const ancho = h > 15 && w > 15 ? 0.5 : (h <= 8 ? 0.32 : 0.4);
      const c = a.clone().add(b).multiplyScalar(0.5);
      let sz = view === 'f' ? V(Math.abs(b.x - a.x), Math.abs(b.y - a.y), ancho) : V(ancho, Math.abs(b.y - a.y), Math.abs(b.z - a.z));
      if (view === 'f') {
        if ((it.z || 'back') === 'front') { // asiento: por debajo de la cadera y hacia delante
          const top = per._hipY - 0.13; sz = V(sz.x, top, 0.45); c.set(c.x, top / 2, 0.1);
        } else { sz.z = 0.1; c.z = -0.2; } // respaldo: detrás de la espalda
      }
      const mesh = caja(fixY(c), sz, h <= 8 ? MAT.pad : mat);
      if (it.rot) mesh.rotation.x = -it.rot * Math.PI / 180;
      g.add(mesh);
    } else if (it.k === 'rect' && view === 'arriba') {
      const [x, y, w, h] = it.r;
      const benchH = 0.44;
      const c = V((x + w / 2 - cx) * s, benchH / 2, 0);
      g.add(caja(V(c.x, benchH - 0.04, 0.1), V(Math.min(w * s, 0.34), 0.08, 1.25), MAT.pad));
      g.add(caja(V(c.x, (benchH - 0.08) / 2, -0.35), V(0.06, benchH - 0.08, 0.06), MAT.eq2));
      g.add(caja(V(c.x, (benchH - 0.08) / 2, 0.5), V(0.06, benchH - 0.08, 0.06), MAT.eq2));
    } else if (it.k === 'line' && it.wall) {
      const a = map([it.l[0], it.l[1]]), b2 = map([it.l[2], it.l[3]]);
      g.add(caja(V(0, Math.abs(a.y - b2.y) / 2, a.z - 0.05), V(2.2, Math.abs(a.y - b2.y), 0.1), new THREE.MeshStandardMaterial({ color: '#2c3242', roughness: 0.9 })));
    } else if (it.k === 'line') {
      const l = it.l, r = Math.max(0.012, (it.w || 4) * s * 0.5);
      for (let i = 0; i + 3 < l.length; i += 2) {
        const a = map([l[i], l[i + 1]]), b = map([l[i + 2], l[i + 3]]);
        const horiz = Math.abs(l[i + 1] - l[i + 3]) < 1 && view === 's';
        if (horiz && (it.w || 4) <= 5 && Math.abs(l[i] - l[i + 2]) > 20) {
          // barra horizontal (paralelas, barra de dominadas vista de lado): dos barras a los lados
          [-0.27, 0.27].forEach(z => g.add(cilindro(V(z, a.y, a.z), V(z, b.y, b.z), r, MAT.metal)));
        } else if (view === 's' && Math.abs(l[i] - l[i + 2]) < 1 && l[i + 3] >= 149) {
          // patas: una a cada lado
          [-0.14, 0.14].forEach(z => g.add(cilindro(V(z, a.y, a.z), V(z, b.y, b.z), r, mat)));
        } else g.add(cilindro(a, b, r, mat));
      }
    } else if (it.k === 'circle') {
      const c = map(it.p), r = it.r * s;
      if (it.r <= 6) g.add(cilindro(V(-0.6, c.y, c.z), V(0.6, c.y, c.z), Math.max(0.015, r), MAT.metal));
      else { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.02, 10, 32), mat); t.position.copy(c); t.rotation.y = Math.PI / 2; g.add(t); }
    } else if (it.k === 'bb') {
      const o = barra(); g.add(o); dyn.push({ o, f: () => { const ref = it.at; if (ref && ref.at === 's') { const p = per.punto('s'); const back = per._back || V(0, 0, -1); return p.add(back.multiplyScalar(0.06)).add(V(0, 0.03, 0)); } return per.punto('am'); }, bar: true });
    } else if (it.k === 'db' || it.k === 'kb' || it.k === 'bag' || it.k === 'bottle') {
      const o = it.k === 'db' ? mancuerna() : it.k === 'kb' ? pesaRusa() : it.k === 'bag' ? caja(V(), V(0.22, 0.28, 0.14), MAT.green) : caja(V(), V(0.07, 0.2, 0.07), MAT.blue);
      g.add(o);
      const k = typeof it.at === 'string' ? it.at : it.at.at;
      dyn.push({ o, f: () => per.punto(k), hand: it.k === 'db' && (k === 'a0' || k === 'a1') ? (k === 'a0' ? 'Right' : 'Left') : null });
    } else if (it.k === 'cable' || it.k === 'band') {
      const from = Array.isArray(it.from) ? map(it.from) : null;
      const line = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6), it.k === 'band' ? MAT.red : MAT.metal);
      line.castShadow = true; g.add(line);
      if (from && it.k === 'cable') { const pu = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), MAT.eq2); pu.position.copy(from); g.add(pu); }
      const k = typeof it.to === 'string' ? it.to : it.to.at;
      dyn.push({ o: line, cable: true, from, f: () => per.punto(k), r: it.k === 'band' ? 0.012 : 0.006 });
    } else if (it.k === 'pad') {
      const o = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 14), MAT.pad); o.rotation.z = Math.PI / 2; o.castShadow = true; g.add(o);
      const k = typeof it.at === 'string' ? it.at : it.at.at; dyn.push({ o, f: () => per.punto(k) });
    } else if (it.k === 'plat') {
      const o = caja(V(), V(0.5, 0.04, 0.4), MAT.eq); g.add(o);
      const ang = (it.ang || -45);
      dyn.push({ o, f: () => per.punto('f0').add(per.punto('f1')).multiplyScalar(0.5), rotX: (90 + ang) * Math.PI / 180, plat: true });
    } else if (it.k === 'wheel') {
      const o = new THREE.Group();
      const w = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.03, 10, 24), MAT.plate); w.rotation.y = Math.PI / 2; o.add(w);
      o.add(cilindro(V(-0.18, 0, 0), V(0.18, 0, 0), 0.012, MAT.metal)); g.add(o);
      dyn.push({ o, f: () => { const p = per.punto('am'); p.y = 0.12; return p; } });
    } else if (it.k === 'towel') {
      const o = caja(V(), V(0.3, 0.02, 0.4), MAT.towel); g.add(o);
      const k = typeof it.at === 'string' ? it.at : it.at.at;
      dyn.push({ o, f: () => { const p = per.punto(k); p.y = 0.01; return p; } });
    } else if (it.k === 'rope') {
      const o = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.008, 6, 40), MAT.red); g.add(o);
      dyn.push({ o, f: () => per.punto('am'), rope: true });
    }
  }
  return {
    g,
    update() {
      for (const d of dyn) {
        const p = d.f(); if (!p) continue;
        if (d.cable) {
          const from = d.from || p.clone().add(V(0, 0.5, 0));
          const dv = p.clone().sub(from), len = dv.length();
          d.o.position.copy(from).add(p).multiplyScalar(0.5);
          d.o.scale.set(d.r, len, d.r);
          d.o.quaternion.setFromUnitVectors(V(0, 1, 0), dv.normalize());
        } else if (d.rope) {
          d.o.position.set(0, p.y - 0.15, wp(per.B.Hips).z); d.o.scale.set(1, 1.6, 1); d.o.rotation.set(0, Math.PI / 2, 0);
        } else {
          d.o.position.copy(p);
          if (d.plat) d.o.rotation.x = d.rotX;
          if (d.hand) d.o.quaternion.setFromUnitVectors(V(1, 0, 0), per.ejeAgarre(d.hand));
        }
      }
    }
  };
}

// ---------- reproductor ----------
export function montar(el, an, opts = {}) {
  const sexo = opts.sexo === 'h' ? 'h' : 'm';
  el.classList.add('st3d');
  const wrap = document.createElement('div'); wrap.className = 'c3d'; el.appendChild(wrap);
  const msg = document.createElement('div'); msg.className = 'cargando'; msg.textContent = 'Cargando persona 3D…'; el.appendChild(msg);
  const E = crearEscena(wrap);
  const ctl = { speed: 1, t0: performance.now(), paused: false, dead: false, listo: null };
  const resize = () => {
    const w = wrap.clientWidth || 320, h = Math.round(w / 1.35);
    wrap.style.height = h + 'px';
    E.renderer.setSize(w, h, false);
    E.renderer.domElement.style.width = '100%'; E.renderer.domElement.style.height = h + 'px';
    E.cam.aspect = w / h; E.cam.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize); ro.observe(wrap);
  let per = null, props = null, raf = 0;
  const view = an.view === 'arriba' ? 'arriba' : (an.k[0].v === 'f' ? 'f' : 's');
  // centro horizontal del movimiento (para centrar a la persona)
  let x0 = 1e9, x1 = -1e9;
  for (let i = 0; i <= 12; i++) { const P = window.Muneco.solve(window.Muneco.frame(an, i / 12)); x0 = Math.min(x0, P.H[0], P.S[0]); x1 = Math.max(x1, P.H[0], P.S[0]); }
  an._cx = (x0 + x1) / 2;

  ctl.listo = cargar(sexo).then(gltf => {
    if (ctl.dead) return;
    per = new Persona(gltf);
    E.scene.add(per.root);
    per.poner(window.Muneco.frame(an, 0), an); per._hipY = wp(per.B.LeftUpLeg).y;
    props = montarProps(an, per, E.scene, view, an._cx);
    msg.remove();
    // encuadre: recorre la animación y mira dónde está el cuerpo
    const box = new THREE.Box3();
    for (let i = 0; i <= 16; i++) {
      per.poner(window.Muneco.frame(an, i / 16), an);
      ['Head', 'HeadTop_End', 'Hips', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'LeftLeg', 'RightLeg', 'LeftToeBase'].forEach(n => per.B[n] && box.expandByPoint(wp(per.B[n])));
    }
    props.g.traverse(o => { if (o.isMesh && !o.geometry.boundingBox) o.geometry.computeBoundingBox(); });
    box.expandByPoint(V(box.min.x, 0, box.min.z));
    const c = box.getCenter(V()), sz = box.getSize(V());
    const r = Math.max(sz.y * 0.62, Math.hypot(sz.x, sz.z) * 0.55, 0.75);
    let dirc;
    if (view === 's') dirc = V(-1, 0.28, 0.62);
    else if (view === 'f') dirc = V(0.55, 0.22, 1);
    else dirc = V(-1.05, 0.95, 0.55);
    dirc.normalize();
    // incluye también los aparatos que se mueven con las manos (barra, mancuernas)
    for (let i = 0; i <= 8; i++) { per.poner(window.Muneco.frame(an, i / 8), an); props.update(); props.g.updateMatrixWorld(true); props.g.traverse(o => { if (o.isMesh && o.geometry.boundingBox) { const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); if (bb.max.y < 3) { box.expandByPoint(bb.min); box.expandByPoint(bb.max); } } }); }
    const c2 = box.getCenter(V()), sz2 = box.getSize(V()); c.copy(c2); sz.copy(sz2);
    const r2 = Math.max(sz.y * 0.56, Math.hypot(sz.x, sz.z) * 0.46, 0.7);
    const dist = r2 / Math.tan(THREE.MathUtils.degToRad(E.cam.fov / 2)) * 0.98;
    E.controls.target.copy(c);
    E.cam.position.copy(c).add(dirc.multiplyScalar(dist));
    E.cam.updateProjectionMatrix(); E.controls.update();
    E.sun.target.position.copy(c);
    loop(performance.now());
  }).catch(err => { msg.textContent = 'No se ha podido cargar la persona 3D.'; console.error(err); throw err; });

  const durOf = () => (an.dur || (an.k.length === 2 ? 2.8 : an.k.length * 1.1)) * 1000;
  function dibujar(t) {
    const p = window.Muneco.frame(an, t);
    per.poner(p, an);
    props.update();
    E.controls.update();
    E.renderer.render(E.scene, E.cam);
  }
  ctl.dibujar = t => { if (per) dibujar(t); };
  ctl.info = () => per && { hips: wp(per.B.Hips).toArray(), cam: E.cam.position.toArray(), hand: wp(per.B.RightHand).toArray() };
  function loop(now) {
    if (ctl.dead) return;
    if (!el.isConnected) { ctl.destroy(); return; }
    if (!ctl.paused && !window.__QA3D) {
      const dur = durOf() / ctl.speed;
      const t = (((now - ctl.t0) % dur) + dur) % dur / dur;
      dibujar(t);
    }
    raf = requestAnimationFrame(loop);
  }
  ctl.destroy = () => {
    if (ctl.dead) return; ctl.dead = true;
    cancelAnimationFrame(raf); ro.disconnect();
    E.controls.dispose();
    E.scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) o.geometry.dispose(); });
    E.renderer.dispose(); E.renderer.forceContextLoss && E.renderer.forceContextLoss();
  };
  return ctl;
}

export function soporta() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
window.Anim3D = { montar, soporta };
