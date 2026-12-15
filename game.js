// Muat Three.js dari beberapa CDN agar game tidak langsung kosong
// jika salah satu server CDN gagal diakses.
let THREE;
try {
  THREE = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
} catch (primaryError) {
  try {
    THREE = await import('https://unpkg.com/three@0.170.0/build/three.module.js');
  } catch (fallbackError) {
    const errorPanel = document.createElement('div');
    errorPanel.style.cssText = 'position:fixed;inset:20px;z-index:999999;background:#172033;color:white;padding:24px;border-radius:14px;font:16px Arial;overflow:auto';
    errorPanel.innerHTML = '<h2>Game 3D gagal dimuat</h2><p>Library Three.js tidak berhasil diunduh dari CDN. Pastikan internet aktif, lalu jalankan ulang dengan Live Server.</p><p>Jika masih gagal, buka F12 → Console dan kirimkan pesan error berwarna merah.</p>';
    document.body.appendChild(errorPanel);
    throw fallbackError;
  }
}

let gameStarted = false;

// ===============================
// SETUP
// ===============================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 80, 240);

const camera = new THREE.PerspectiveCamera(
  65, window.innerWidth / window.innerHeight, 0.1, 300
);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.domElement.style.position = 'fixed';
renderer.domElement.style.inset = '0';
renderer.domElement.style.zIndex = '0';
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff, 0x668855, 2));

const sunLight = new THREE.DirectionalLight(0xffffff, 2.5);
sunLight.position.set(40, 70, 30);
sunLight.castShadow = true;
scene.add(sunLight);

// ===============================
// MATERIAL HELPER
// ===============================
function material(color) {
  return new THREE.MeshStandardMaterial({ color });
}

function box(w, h, d, color, x, y, z) {
  const obj = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    material(color)
  );
  obj.position.set(x, y, z);
  obj.castShadow = true;
  obj.receiveShadow = true;
  scene.add(obj);
  return obj;
}

// ===============================
// GROUND & CAMPUS
// ===============================
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(220, 220),
  material(0x65c96d)
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Jalan utama
box(18, 0.08, 150, 0xb9b9b9, 0, 0.04, 0);
box(70, 0.08, 12, 0xb9b9b9, 0, 0.05, 0);

// Jalur menuju gedung
box(8, 0.1, 42, 0xd8c5a0, 0, 0.08, -30);
box(8, 0.1, 35, 0xd8c5a0, 0, 0.08, 30);

// ===============================
// BUILDINGS WITH WALK-IN INTERIORS
// ===============================
// Dinding depan sengaja memiliki bukaan pintu. Pemain dapat berjalan
// masuk/keluar tanpa teleport; interior memiliki lantai dan dinding sendiri.
const buildingAreas = [];
// Collider dunia untuk benda padat selain gedung. Radius pemain diperhitungkan
// agar karakter berhenti sebelum menyentuh batang pohon, lampu, bangku, dan properti.
const worldColliders = [];
function addWorldCircle(x, z, radius, tag = "object") {
  worldColliders.push({ type: "circle", x, z, radius, tag });
}
function addWorldRect(x, z, halfX, halfZ, tag = "object") {
  worldColliders.push({ type: "rect", x, z, halfX, halfZ, tag });
}

function createWalkableBuilding({name, x, z, width, depth, height, wallColor, roofColor, labelColor}) {
  // Ruang dibuat lebih lega agar kamera dan pemain tidak mudah terdorong keluar.
  width *= 1.32;
  depth *= 1.32;
  const frontZ = z + depth / 2;
  const backZ = z - depth / 2;
  const wall = 0.8;
  const doorWidth = 6.2;

  // Lantai interior dan teras ambang pintu
  box(width - 1.2, 0.25, depth - 1.2, 0xd8cbb5, x, 0.12, z);
  box(doorWidth + 1.4, 0.18, 2.2, 0xc8b99e, x, 0.12, frontZ + 0.9);

  // Dinding dibuat dua sisi agar bagian dalam tetap terlihat dari kamera.
  const interiorWalls = [
    box(wall, height, depth, wallColor, x - width/2 + wall/2, height/2, z),
    box(wall, height, depth, wallColor, x + width/2 - wall/2, height/2, z),
    box(width, height, wall, wallColor, x, height/2, backZ + wall/2)
  ];

  // Dinding depan kiri/kanan, menyisakan bukaan pintu di tengah
  const segmentWidth = (width - doorWidth) / 2;
  interiorWalls.push(
    box(segmentWidth, height, wall, wallColor,
      x - (doorWidth/2 + segmentWidth/2), height/2, frontZ - wall/2),
    box(segmentWidth, height, wall, wallColor,
      x + (doorWidth/2 + segmentWidth/2), height/2, frontZ - wall/2)
  );
  interiorWalls.forEach(part => { part.material.side = THREE.DoubleSide; });

  // Arsitektur gedung: atap pelana miring, lis tepi, dan bidang segitiga
  // agar siluet bangunan tidak lagi tampak seperti kotak polos.
  const roof = new THREE.Group();
  roof.position.set(x, height, z);
  const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.78, transparent: true });
  const roofAngle = Math.atan2(3.2, depth / 2 + 1.2);
  const roofLength = Math.sqrt((depth / 2 + 1.2) ** 2 + 3.2 ** 2);
  const roofFront = new THREE.Mesh(new THREE.BoxGeometry(width + 2.8, 0.62, roofLength), roofMat.clone());
  roofFront.position.set(0, 1.6, depth / 4);
  roofFront.rotation.x = -roofAngle;
  roofFront.castShadow = true; roofFront.receiveShadow = true;
  roof.add(roofFront);
  const roofBack = new THREE.Mesh(new THREE.BoxGeometry(width + 2.8, 0.62, roofLength), roofMat.clone());
  roofBack.position.set(0, 1.6, -depth / 4);
  roofBack.rotation.x = roofAngle;
  roofBack.castShadow = true; roofBack.receiveShadow = true;
  roof.add(roofBack);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(width + 3.1, 0.42, 0.55), roofMat.clone());
  ridge.position.set(0, 3.18, 0);
  roof.add(ridge);
  // Lis warna terang di tepi atap
  const trimMat = material(0xf4d69a);
  for (const side of [-1, 1]) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(width + 3.0, 0.28, 0.32), trimMat);
    trim.position.set(0, 0.18, side * (depth / 2 + 1.1));
    roof.add(trim);
  }
  scene.add(roof);
  roof.userData.solidOpacity = 1;

  // Segitiga gevel depan dan belakang, memberi bentuk khas bangunan kampus.
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-width/2, 0);
  gableShape.lineTo(width/2, 0);
  gableShape.lineTo(0, 3.05);
  gableShape.closePath();
  const gableGeo = new THREE.ShapeGeometry(gableShape);
  const gableMat = material(wallColor);
  const gableFront = new THREE.Mesh(gableGeo, gableMat);
  gableFront.position.set(x, height - 0.05, frontZ - 0.02);
  gableFront.castShadow = true; scene.add(gableFront);
  const gableBack = new THREE.Mesh(gableGeo, gableMat);
  gableBack.position.set(x, height - 0.05, backZ + 0.02);
  gableBack.rotation.y = Math.PI;
  gableBack.castShadow = true; scene.add(gableBack);

  // Teras beratap dan pilar depan agar pintu masuk terasa seperti bangunan sungguhan.
  const porchRoof = box(doorWidth + 5.5, 0.55, 3.8, roofColor, x, height * 0.72, frontZ + 1.45);
  porchRoof.rotation.x = -0.08;
  for (const px of [x - doorWidth/2 - 1.8, x + doorWidth/2 + 1.8]) {
    box(0.65, height * 0.7, 0.65, 0xf4e4c7, px, height * 0.35, frontZ + 2.75);
    box(1.0, 0.28, 1.0, 0xc8a978, px, 0.14, frontZ + 2.75);
  }

  // Jendela besar dengan bingkai kontras pada kedua sisi bangunan.
  const windowMat = new THREE.MeshStandardMaterial({ color: 0x31516c, metalness: 0.12, roughness: 0.25 });
  const windowFrame = material(0xf5e6c8);
  for (const side of [-1, 1]) {
    for (const wz of [z - depth * 0.25, z + depth * 0.25]) {
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.7, 3.8), windowMat);
      pane.position.set(x + side * (width/2 + 0.015), height * 0.56, wz);
      scene.add(pane);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.0, 4.1), windowFrame);
      frame.position.copy(pane.position); frame.position.x += side * 0.04;
      frame.material = windowFrame; scene.add(frame);
      // panel kaca tetap di depan bingkai agar tampak seperti jendela berbingkai
      pane.position.x = x + side * (width/2 + 0.14);
    }
  }

  // Kusen dan pintu kayu dua daun. Daun pintu dibiarkan terbuka ke dalam,
  // tetapi tetap terlihat jelas sebagai pintu masuk gedung.
  const frameColor = 0x71482d;
  box(0.35, 6.4, 0.45, frameColor, x - doorWidth/2, 3.2, frontZ - 0.35);
  box(0.35, 6.4, 0.45, frameColor, x + doorWidth/2, 3.2, frontZ - 0.35);
  box(doorWidth + 0.35, 0.35, 0.45, frameColor, x, 6.45, frontZ - 0.35);

  const doorLeaves = [];
  const leafWidth = doorWidth / 2 - 0.08;
  const doorMaterial = new THREE.MeshStandardMaterial({ color: 0x8b5738, roughness: 0.72 });
  const knobMaterial = new THREE.MeshStandardMaterial({ color: 0xf3c969, metalness: 0.65, roughness: 0.3 });
  const leftDoor = new THREE.Group();
  leftDoor.position.set(x - doorWidth/2 + 0.08, 0, frontZ - 0.38);
  const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(leafWidth, 5.8, 0.22), doorMaterial);
  leftLeaf.position.set(leafWidth/2, 2.9, 0);
  leftDoor.add(leftLeaf);
  const leftKnob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), knobMaterial);
  leftKnob.position.set(leafWidth - 0.32, 2.8, 0.17);
  leftDoor.add(leftKnob);
  leftDoor.rotation.y = 0;
  scene.add(leftDoor);
  doorLeaves.push(leftDoor);

  const rightDoor = new THREE.Group();
  rightDoor.position.set(x + doorWidth/2 - 0.08, 0, frontZ - 0.38);
  const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(leafWidth, 5.8, 0.22), doorMaterial);
  rightLeaf.position.set(-leafWidth/2, 2.9, 0);
  rightDoor.add(rightLeaf);
  const rightKnob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), knobMaterial);
  rightKnob.position.set(-leafWidth + 0.32, 2.8, 0.17);
  rightDoor.add(rightKnob);
  rightDoor.rotation.y = 0;
  scene.add(rightDoor);
  doorLeaves.push(rightDoor);

  // Papan nama menghadap area kampus
  box(Math.min(width - 2, 18), 3.8, 0.45, 0x263b68, x, height - 1.2, frontZ + 0.05);
  createText(name, x, height - 1.2, frontZ + 0.32, 1.45, labelColor);

  buildingAreas.push({
    name, x, z, width, depth,
    doorsOpen: false, doorTarget: 0,
    minX: x - width/2 + 0.9, maxX: x + width/2 - 0.9,
    minZ: backZ + 1, maxZ: frontZ - 1,
    frontZ, doorWidth, wall, roof, interiorWalls, doorLeaves,
    frontWalls: interiorWalls.slice(-2)
  });
}

// SEKOLAH
function createSchool() {
  createWalkableBuilding({
    name: "BALAI ARITMETIKA", x: 0, z: -65, width: 36, depth: 22,
    height: 13, wallColor: 0xf0e6d5, roofColor: 0x334c82, labelColor: 0xffe66d
  });
  // Meja belajar sederhana di dalam ruang utama
  for (const x of [-9, 0, 9]) {
    for (const z of [-70, -62]) {
      box(3.2, 0.35, 1.8, 0x9b633c, x, 1.15, z);
      box(0.22, 1.1, 0.22, 0x47392c, x - 1.2, 0.55, z - 0.55);
      box(0.22, 1.1, 0.22, 0x47392c, x + 1.2, 0.55, z - 0.55);
      addWorldRect(x, z, 1.8, 1.15, "meja kelas");
    }
  }
}
createSchool();

// PERPUSTAKAAN
function createLibrary() {
  createWalkableBuilding({
    name: "PUSAT NUMERASI", x: -45, z: -30, width: 22, depth: 18,
    height: 10, wallColor: 0xe6b77c, roofColor: 0x8d523b, labelColor: 0xffe66d
  });
  for (const z of [-35, -29, -23]) {
    box(1.2, 4.2, 4.2, 0x8d523b, -52.8, 2.25, z);
    box(1.2, 4.2, 4.2, 0x8d523b, -37.2, 2.25, z);
  }
}
createLibrary();
// Rak dan buku interaktif visual di Pojok Baca Numerasi
for (const z of [-34, -29, -24]) {
  box(0.55, 3.1, 4.8, 0x805334, -52.0, 1.65, z);
  for (let i = 0; i < 6; i++) {
    const colors = [0xe76f51, 0x3a86a8, 0xf4c95d, 0x6a994e, 0x9b5de5, 0xf28482];
    box(0.48, 1.55 + (i%2)*0.25, 0.48, colors[i], -52.0, 1.9, z - 1.8 + i*0.62);
  }
  addWorldRect(-52.0, z, 0.55, 2.55, "rak buku");
}

// GEDUNG SAINS
function createScienceBuilding() {
  createWalkableBuilding({
    name: "LABORATORIUM ALJABAR", x: 45, z: -30, width: 24, depth: 18,
    height: 11, wallColor: 0x91c8e8, roofColor: 0x375e88, labelColor: 0xffffff
  });
  box(7, 1.1, 2.2, 0x6d8798, 45, 1.2, -29);
  box(0.35, 2.4, 0.35, 0x496879, 42, 1.2, -29);
  box(0.35, 2.4, 0.35, 0x496879, 48, 1.2, -29);
  addWorldRect(45, -29, 3.8, 1.5, "meja laboratorium");
}
createScienceBuilding();

// RUANG KELAS
function createClassroom() {
  createWalkableBuilding({
    name: "STUDIO GEOMETRI", x: -45, z: 30, width: 25, depth: 18,
    height: 10, wallColor: 0xf3c878, roofColor: 0x8d523b, labelColor: 0xffffff
  });
  // Papan tulis dan meja guru berada di sisi belakang interior
  box(9, 3.2, 0.25, 0x263b68, -45, 5.1, 20.9);
  box(4, 0.35, 1.8, 0x9b633c, -45, 1.1, 25);
  addWorldRect(-45, 25, 2.2, 1.2, "meja guru");
  for (const x of [-51, -45, -39]) {
    box(2.2, 0.3, 1.5, 0x9b633c, x, 1.05, 32);
    addWorldRect(x, 32, 1.25, 0.95, "meja kelas");
  }
}
createClassroom();

// Titik aktivitas yang benar-benar bisa digunakan di setiap ruangan.
const roomStations = [];
function createRoomStation({x, z, color, title, description}) {
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 0.28, 24), material(0x34445a));
  base.position.set(x, 0.42, z); base.castShadow = true; scene.add(base);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.09, 8, 24),
    new THREE.MeshStandardMaterial({color, emissive:color, emissiveIntensity:0.45}));
  ring.rotation.x = Math.PI/2; ring.position.set(x, 0.65, z); scene.add(ring);
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 14),
    new THREE.MeshStandardMaterial({color, emissive:color, emissiveIntensity:0.8}));
  marker.position.set(x, 1.35, z); scene.add(marker);
  roomStations.push({x, z, title, description, marker});
  addWorldCircle(x, z, 1.18, "stasiun belajar");
}
createRoomStation({x:0,z:-72,color:0xffd34e,title:"Papan Aritmetika",description:"Papan Aritmetika: gunakan ruangan ini untuk latihan tambah, kurang, kali, dan bagi. Cocokkan langkah hitungmu sebelum menemui guru."});
createRoomStation({x:-45,z:-29,color:0x65d6ff,title:"Pojok Baca Numerasi",description:"Pojok Baca Numerasi: rak buku menyimpan ringkasan pecahan, desimal, persen, dan perbandingan. Pilih satu topik lalu lanjutkan tantangan bersama Pak Fadhil."});
createRoomStation({x:45,z:-29,color:0x9cff91,title:"Meja Eksperimen Aljabar",description:"Meja Eksperimen Aljabar: ubah nilai variabel dan amati bagaimana kedua sisi persamaan harus tetap seimbang."});
createRoomStation({x:-45,z:35,color:0xffa6d9,title:"Meja Geometri",description:"Meja Geometri: amati bentuk, sudut, keliling, dan luas. Gunakan model bangun datar di ruangan ini sebelum mengerjakan soal."});

// ===============================
// 3D TEXT
// ===============================
function createText(text, x, y, z, size, color) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgba(12, 28, 55, 0.98)";
  ctx.beginPath();
  ctx.roundRect(18, 18, 988, 220, 34);
  ctx.fill();
  ctx.strokeStyle = "#f7d66b";
  ctx.lineWidth = 12;
  ctx.stroke();

  let fontSize = 86;
  ctx.font = `900 ${fontSize}px Arial`;
  while (ctx.measureText(text).width > 900 && fontSize > 34) {
    fontSize -= 4;
    ctx.font = `900 ${fontSize}px Arial`;
  }
  ctx.fillStyle = "#" + color.toString(16).padStart(6, "0");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 512, 128, 900);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Plane, bukan Sprite: papan tidak billboard dan tidak berputar mengikuti kamera.
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(15.5, 3.4),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide })
  );
  sign.position.set(x, y, z);
  sign.renderOrder = 3;
  scene.add(sign);
  return sign;
}

// ===============================
// TREES
// ===============================
const treePositions = [];
function createTree(x, z) {
  const tree = new THREE.Group();

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.7, 4, 8),
    material(0x81512e)
  );
  trunk.position.y = 2;
  tree.add(trunk);

  for (let i = 0; i < 3; i++) {
    const leaves = new THREE.Mesh(
      new THREE.SphereGeometry(2.8 - i * 0.4, 10, 10),
      material([0x298c48, 0x38a85b, 0x55bd62][i])
    );

    leaves.position.y = 4 + i * 1.5;
    leaves.position.x = (Math.random() - 0.5) * 1.2;
    tree.add(leaves);
  }

  tree.position.set(x, 0, z);
  tree.traverse(obj => {
    if (obj.isMesh) obj.castShadow = true;
  });

  scene.add(tree);
  treePositions.push({x,z});
  addWorldCircle(x, z, 0.95, "pohon");
}

// ===============================
// CAMPUS DECORATIONS
// ===============================
// Pohon ditempatkan dengan jarak aman; area jalan, gedung, taman tengah,
// air mancur, dan taman bermain sengaja dikosongkan agar tidak bertumpuk.
const reservedTreeZones = [
  {x:0,z:-30,rx:64,rz:17}, {x:0,z:0,rx:17,rz:100},
  {x:0,z:30,rx:64,rz:17}, {x:30,z:15,rx:13,rz:13},
  {x:-65,z:62,rx:17,rz:15}, {x:0,z:70,rx:22,rz:12},
  {x:-45,z:-30,rx:17,rz:17}, {x:45,z:-30,rx:17,rz:17},
  {x:0,z:-65,rx:19,rz:17}, {x:-45,z:30,rx:17,rz:17}
];
let placedTrees = 0;
for (let attempt = 0; attempt < 900 && placedTrees < 38; attempt++) {
  const x = (Math.random() - 0.5) * 178;
  const z = (Math.random() - 0.5) * 178;
  if (reservedTreeZones.some(a => Math.abs(x-a.x)<a.rx && Math.abs(z-a.z)<a.rz)) continue;
  if (treePositions.some(t => Math.hypot(x-t.x,z-t.z)<10.5)) continue;
  createTree(x,z); placedTrees++;
}

// ===============================
// FLOWERS
// ===============================
function createFlowers() {
  for (let i = 0; i < 150; i++) {
    const x = (Math.random() - 0.5) * 180;
    const z = (Math.random() - 0.5) * 180;

    // Bunga hanya di hamparan rumput yang lapang, bukan di bawah tajuk pohon,
    // jalur pejalan kaki, atau area aktivitas agar tidak tampak menumpuk.
    if (Math.abs(x) < 12 || Math.abs(x) < 10 || Math.abs(z) < 7) continue;
    if (treePositions.some(t => Math.hypot(x-t.x,z-t.z)<5.4)) continue;
    if (Math.abs(x+65)<18 && Math.abs(z-62)<16) continue;
    if (Math.abs(x)<48 && z>-48 && z<48) continue;

    const flower = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 7, 6),
      material([0xffe66d, 0xff80b5, 0xffffff, 0x9c83ff][i % 4])
    );

    flower.position.set(x, 0.2, z);
    scene.add(flower);
  }
}

createFlowers();

// Daftar bangku harus tersedia sebelum createBench() dipanggil.
const benchList = [];

// ===============================
// BENCHES
// ===============================
function createBench(x, z) {
  box(3, 0.3, 1, 0x9b633c, x, 1, z);
  box(3, 1.5, 0.3, 0x9b633c, x, 2, z + 0.4);
  box(0.3, 1, 0.3, 0x47392c, x - 1.2, 0.5, z);
  box(0.3, 1, 0.3, 0x47392c, x + 1.2, 0.5, z);
  benchList.push({ x, z, sitX: x, sitZ: z - 0.45, rotation: 0 });
  addWorldRect(x, z, 1.8, 0.85, "bangku");
}

createBench(-15, -10);
createBench(15, -10);
createBench(-15, 10);
createBench(15, 10);
createBench(-65, 0);
createBench(65, 0);



// =====================================
// TAMBAHAN SUASANA KAMPUS MATEMATIKA
function createLampPost(x, z) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13,0.18,5.5,10), material(0x34445a));
  pole.position.set(x,2.75,z); pole.castShadow=true; scene.add(pole);
  box(1.3,0.16,0.16,0x34445a,x+0.5,5.25,z);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42,12,12),
    new THREE.MeshStandardMaterial({color:0xfff1b0,emissive:0xffd36a,emissiveIntensity:0.65}));
  lamp.position.set(x+1.05,5.05,z); scene.add(lamp);
  addWorldCircle(x, z, 0.48, "tiang lampu");
}
[[-11,-28],[11,-28],[-11,8],[11,8],[-11,48],[11,48],[-62,-8],[62,-8]].forEach(v=>createLampPost(v[0],v[1]));

// Taman tematik, papan petunjuk, pot besar, dan monumen angka agar area kampus
// terasa lebih hidup. Properti padat didaftarkan ke sistem tabrakan.
function createPlanter(x, z, length = 7) {
  box(length, 0.65, 1.8, 0x9b7651, x, 0.34, z);
  box(length-0.45, 0.22, 1.35, 0x4b8a45, x, 0.78, z);
  for (let i=0;i<Math.floor(length/1.1);i++) {
    const px=x-length/2+0.65+i*1.1;
    const bloom=new THREE.Mesh(new THREE.SphereGeometry(0.42,10,8),material([0xff80b5,0xffdf65,0xffffff,0x9c83ff][i%4]));
    bloom.position.set(px,1.22,z); scene.add(bloom);
  }
  addWorldRect(x,z,length/2,1.0,"pot taman");
}
function createInfoBoard(x,z,title,color=0x294b72) {
  box(3.8,2.6,0.28,color,x,2.6,z);
  box(4.2,0.22,0.5,0x76502f,x,1.25,z);
  createText(title,x,2.75,z+0.18,0.58,0xffffff);
  addWorldRect(x,z,2.0,0.65,"papan informasi");
}
function createMathMonument(x,z) {
  const base= new THREE.Mesh(new THREE.CylinderGeometry(2.2,2.6,0.8,8),material(0xd6b36b));
  base.position.set(x,0.4,z); base.castShadow=true; scene.add(base);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.35,0.22,12,32),material(0x3d76a8));
  ring.position.set(x,2.0,z); ring.rotation.x=Math.PI/2.5; scene.add(ring);
  const sphere=new THREE.Mesh(new THREE.SphereGeometry(0.72,18,14),material(0xffd45e));
  sphere.position.set(x,2.1,z); sphere.castShadow=true; scene.add(sphere);
  addWorldCircle(x,z,2.5,"monumen matematika");
}
[[-24,-38],[24,-38],[-24,2],[24,2],[-24,58],[24,58]].forEach(v=>createPlanter(v[0],v[1],6));
// Dekorasi baru tanpa papan bertuliskan nama zona agar lingkungan terasa alami.
createMathMonument(27,18);

function createFountain(x,z) {
  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.0,3.3,0.65,24), material(0xb9c8d3));
  base.position.set(x,0.34,z); base.castShadow=true; scene.add(base);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.55,2.7,0.35,24), material(0x6f9fb5));
  basin.position.set(x,0.78,z); scene.add(basin);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(2.35,2.35,0.08,24), new THREE.MeshStandardMaterial({color:0x55c8e8, transparent:true, opacity:0.82, metalness:0.25, roughness:0.18}));
  water.position.set(x,0.98,z); scene.add(water);
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.22,1.7,10), material(0xe6edf2));
  jet.position.set(x,1.75,z); scene.add(jet);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.42,14,12), new THREE.MeshStandardMaterial({color:0x8be8ff, emissive:0x2785a0, emissiveIntensity:0.35}));
  orb.position.set(x,2.72,z); scene.add(orb);
  addWorldCircle(x,z,3.35,"air mancur");
}
function createTrashBin(x,z,color=0x347b70) {
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.48,0.58,1.35,12), material(color));
  body.position.set(x,0.68,z); body.castShadow=true; scene.add(body);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.55,0.55,0.16,12), material(0x34495e));
  lid.position.set(x,1.42,z); scene.add(lid);
  addWorldCircle(x,z,0.68,"tempat sampah");
}
function createBanner(x,z,color) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.12,5.8,8),material(0x795333));
  pole.position.set(x,2.9,z); scene.add(pole);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(1.9,1.15,0.08),material(color));
  flag.position.set(x+0.95,4.65,z); flag.castShadow=true; scene.add(flag);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.34),material(0xffe28a));
  star.position.set(x+0.95,4.65,z+0.08); scene.add(star);
  addWorldCircle(x,z,0.35,"tiang bendera");
}
function createDecorativeArch(x,z,color=0x8d6ac8) {
  const left = box(0.42,3.8,0.42,color,x-2.1,1.9,z);
  const right = box(0.42,3.8,0.42,color,x+2.1,1.9,z);
  box(4.65,0.48,0.48,color,x,3.75,z);
  addWorldRect(x,z,2.5,0.55,"gapura dekorasi");
}
createFountain(30,15);
[[-31,-8],[31,-8],[-31,38],[31,38],[-72,18],[72,18]].forEach((v,i)=>createTrashBin(v[0],v[1],[0x347b70,0x4778a8,0xb56a55][i%3]));
createBanner(-18,-43,0xe76f91);
createBanner(18,-43,0x4d9bd1);
createBanner(-72,43,0x7dba70);
createDecorativeArch(72,0,0x8c6ac8);
// Batu hias dan semak berbentuk bola kecil di tepi jalur, tidak menutup jalan.
for (const [x,z] of [[-29,-49],[29,-49],[-29,49],[29,49],[-75,-42],[75,-42],[-75,42],[75,42]]) {
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9,0),material(0x9aa5a8));
  rock.position.set(x,0.65,z); rock.scale.set(1.25,0.75,0.9); rock.castShadow=true; scene.add(rock);
  const shrub = new THREE.Mesh(new THREE.SphereGeometry(1.25,10,8),material(0x3c9b57));
  shrub.position.set(x+1.7,1.0,z+0.4); shrub.castShadow=true; scene.add(shrub);
  addWorldCircle(x+1.7,z+0.4,0.85,"semak hias");
}


// PAGAR KELILING SEKOLAH: pagar besi berpilar batu dengan gerbang utama.
// Gerbang berada di sisi depan (z positif), menyisakan jalur masuk yang lebar.
function createSchoolFence() {
  const edge = 96;
  const fenceH = 3.15;
  const postMat = material(0xd8d5cb);
  const railMat = material(0x263e59);
  const capMat = material(0xe6b84f);
  const gateMat = material(0x345a78);
  const post = (x, z, gate = false) => {
    box(gate ? 1.35 : 0.72, gate ? 5.4 : 3.75, gate ? 1.35 : 0.72, postMat, x, gate ? 2.7 : 1.87, z);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(gate ? 0.9 : 0.52, 0.7, 4), capMat);
    cap.position.set(x, gate ? 5.75 : 4.0, z); cap.rotation.y = Math.PI / 4; cap.castShadow = true; scene.add(cap);
    addWorldCircle(x, z, gate ? 0.9 : 0.48, 'pilar pagar');
  };
  const panel = (x1, z1, x2, z2, horizontal) => {
    const length = Math.hypot(x2-x1, z2-z1);
    const cx=(x1+x2)/2, cz=(z1+z2)/2;
    // Dua palang horizontal dan deretan jeruji vertikal.
    box(horizontal ? length : 0.22, 0.22, horizontal ? 0.22 : length, railMat, cx, 2.45, cz);
    box(horizontal ? length : 0.22, 0.22, horizontal ? 0.22 : length, railMat, cx, 0.62, cz);
    const count=Math.max(2,Math.floor(length/1.65));
    for(let i=0;i<=count;i++) {
      const t=i/count, px=x1+(x2-x1)*t, pz=z1+(z2-z1)*t;
      box(horizontal ? 0.12 : 0.16, 1.72, horizontal ? 0.16 : 0.12, railMat, px, 1.52, pz);
      const tip=new THREE.Mesh(new THREE.ConeGeometry(0.11,0.28,4),capMat);
      tip.position.set(px,2.52,pz); tip.rotation.y=Math.PI/4; scene.add(tip);
    }
    if(horizontal) addWorldRect(cx,cz,length/2,0.55,'pagar sekolah');
    else addWorldRect(cx,cz,0.55,length/2,'pagar sekolah');
  };
  // Sisi kiri, kanan, dan belakang.
  for(let x=-edge;x<edge;x+=6) {
    const nx=Math.min(edge,x+6);
    panel(x,-edge,nx,-edge,true);
    // Sisakan bukaan 20 meter di tengah sisi depan untuk gerbang utama.
    if (nx <= -10 || x >= 10) panel(x,edge,nx,edge,true);
  }
  for(let z=-edge;z<edge;z+=6) {
    const nz=Math.min(edge,z+6); panel(-edge,z,-edge,nz,false); panel(edge,z,edge,nz,false);
  }
  // Pilar pagar berkala agar tampak rapi dan konsisten.
  for(let x=-edge;x<=edge;x+=12) { post(x,-edge); if(Math.abs(x)>10) post(x,edge); }
  for(let z=-edge+12;z<edge;z+=12) { post(-edge,z); post(edge,z); }
  // Gerbang utama terbuka di tengah sisi depan, dengan gapura identitas sekolah.
  post(-10,edge,true); post(10,edge,true);
  box(22,0.75,1.1,gateMat,0,5.0,edge);
  box(17,0.22,1.2,capMat,0,5.48,edge);
  createText('SELAMAT DATANG',0,5.05,edge+0.62,0.8,0xffffff);
  // Dua daun gerbang dekoratif dibuat terbuka ke arah dalam sehingga jalur masuk lega.
  const gateLeft=box(7.2,2.8,0.28,gateMat,-6.4,1.55,edge-1.0); gateLeft.rotation.y=-0.48;
  const gateRight=box(7.2,2.8,0.28,gateMat,6.4,1.55,edge-1.0); gateRight.rotation.y=0.48;
}
createSchoolFence();

// =====================================
// TAMAN BERMAIN SEKOLAH - bisa digunakan pemain
// Lokasi khusus di sudut barat daya, jauh dari pohon dan bangunan.
const playgroundStations = [];
const playgroundAnimations = [];
function createPlayground() {
  const cx=-65, cz=62;
  // Alas taman dan jalur masuk
  box(25,0.12,22,0xd9c7a5,cx,0.08,cz);
  box(5,0.1,12,0xc6b18d,cx,0.07,cz+16);
  // Pagar rendah dekoratif di tiga sisi; bagian depan terbuka
  for(let x=cx-12;x<=cx+12;x+=4){
    box(0.22,1.15,0.22,0x4c7890,x,0.62,cz-10.5);
    box(0.22,1.15,0.22,0x4c7890,x,0.62,cz+10.5);
  }
  for(const x of [cx-12,cx+12]) for(let z=cz-10.5;z<=cz+10.5;z+=3.5) box(0.22,1.15,0.22,0x4c7890,x,0.62,z);
  box(25,0.16,0.18,0xf4d06f,cx,1.12,cz-10.5);
  box(25,0.16,0.18,0xf4d06f,cx,1.12,cz+10.5);
  // Perosotan: tangga, platform, dan bidang luncur miring
  const slideX=cx-6, slideZ=cz-3;
  box(0.25,3.4,0.25,0x3b607c,slideX-1,1.7,slideZ-1.2);
  box(0.25,3.4,0.25,0x3b607c,slideX+1,1.7,slideZ-1.2);
  for(let i=0;i<6;i++) box(2.0,0.13,0.38,0xd9a441,slideX,0.35+i*0.48,slideZ-1.2);
  box(2.6,0.25,2.2,0x3f7898,slideX,3.25,slideZ-1.1);
  const slide=new THREE.Mesh(new THREE.BoxGeometry(2.0,0.18,5.2),material(0xe97858));
  slide.position.set(slideX,1.65,slideZ+2.2); slide.rotation.x=-0.48; slide.castShadow=true; scene.add(slide);
  box(0.18,0.7,5.2,0xf4b39a,slideX-1.0,1.95,slideZ+2.2);
  box(0.18,0.7,5.2,0xf4b39a,slideX+1.0,1.95,slideZ+2.2);
  addWorldRect(slideX,slideZ+1.0,2.0,4.0,'perosotan');
  // Titik interaksi ditempatkan di samping area luncur, bukan di dalam collider perosotan.
  playgroundStations.push({x:slideX-3.5,z:slideZ+1.0,label:'Perosotan'});
  // Ayunan dengan rangka A dan kursi yang berayun
  const swingX=cx+5, swingZ=cz-3;
  for(const x of [swingX-3,swingX+3]){
    const leg1=new THREE.Mesh(new THREE.CylinderGeometry(0.13,0.17,5.2,8),material(0x3d6684));
    leg1.position.set(x,2.6,swingZ-1.8); leg1.rotation.z=x<swingX?0.38:-0.38; scene.add(leg1);
    const leg2=leg1.clone(); leg2.position.z=swingZ+1.8; scene.add(leg2);
  }
  box(0.22,0.22,4.2,0xf0c35b,swingX,5.1,swingZ);
  const swingPivot=new THREE.Group(); swingPivot.position.set(swingX,5.0,swingZ); scene.add(swingPivot);
  for(const dx of [-0.75,0.75]){
    const chain=new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.035,3.2,6),material(0x596b79));
    chain.position.set(dx,-1.55,0); swingPivot.add(chain);
  }
  const swingSeat=new THREE.Mesh(new THREE.BoxGeometry(1.9,0.22,0.65),material(0xe7a94c));
  swingSeat.position.y=-3.15; swingPivot.add(swingSeat);
  playgroundAnimations.push({type:'swing',object:swingPivot,phase:0,boostUntil:0});
  // Titik interaksi berada di sisi ayunan agar pemain tidak perlu menembus rangkanya.
  playgroundStations.push({x:swingX+2.5,z:swingZ+2.3,label:'Ayunan'});
  // Jungkat-jungkit dengan titik tumpu
  const seeX=cx, seeZ=cz+6;
  const fulcrum=new THREE.Mesh(new THREE.ConeGeometry(1.0,1.8,4),material(0x557f9b));
  fulcrum.position.set(seeX,0.95,seeZ); fulcrum.rotation.y=Math.PI/4; scene.add(fulcrum);
  const beam=new THREE.Group(); beam.position.set(seeX,1.8,seeZ); scene.add(beam);
  const plank=new THREE.Mesh(new THREE.BoxGeometry(8,0.28,0.75),material(0xe4a64b)); plank.castShadow=true; beam.add(plank);
  for(const side of [-1,1]){
    const seat=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.22,1.0),material(side<0?0x4e91b4:0xd66f59));
    seat.position.set(side*3.1,0.28,0); beam.add(seat);
    const handle=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.07,1.0,8),material(0x3d5265));
    handle.position.set(side*3.6,0.75,0); beam.add(handle);
  }
  playgroundAnimations.push({type:'seesaw',object:beam,phase:1.2,boostUntil:0});
  // Titik interaksi diletakkan di samping jungkat-jungkit, di luar collider titik tumpu.
  playgroundStations.push({x:seeX,z:seeZ+2.5,label:'Jungkat-jungkit'});
  addWorldCircle(swingX,swingZ,0.9,'tiang ayunan');
  addWorldCircle(seeX,seeZ,0.8,'jungkat-jungkit');
  // Papan nama kecil
  box(5.2,1.1,0.2,0x345a78,cx,2.0,cz-11.4);
  createText('TAMAN BERMAIN',cx,2.05,cz-11.25,0.42,0xffffff);
}
createPlayground();

// PLAYER - KARAKTER SEMI REALISTIS
// =====================================

const player = new THREE.Group();

// MATERIAL KARAKTER
const skinMaterial = material(0xffd2a0);
const hairMaterial = material(0x493321);
const shirtMaterial = material(0x2878e8);
const pantsMaterial = material(0x333c65);
const shoeMaterial = material(0x252525);
const eyeMaterial = material(0x222222);

// BADAN / TORSO
const body = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.48, 0.85, 6, 16),
  shirtMaterial
);
body.position.y = 1.95;
body.scale.set(1.05, 1, 0.72);
body.castShadow = true;
player.add(body);
// Atribut seragam: dasi dan emblem sekolah tetap di atas kemeja putih.
const tieMaterial = material(0xc62828);
const playerTie = new THREE.Mesh(new THREE.BoxGeometry(0.13,0.48,0.055), tieMaterial);
playerTie.position.set(0,2.36,0.365); player.add(playerTie);
const tieKnot = new THREE.Mesh(new THREE.BoxGeometry(0.16,0.12,0.07), tieMaterial);
tieKnot.position.set(0,2.62,0.37); player.add(tieKnot);
const uniformBadge = new THREE.Mesh(new THREE.BoxGeometry(0.2,0.24,0.045), material(0xf0c94d));
uniformBadge.position.set(-0.29,2.38,0.34); player.add(uniformBadge);

// LEHER
const neck = new THREE.Mesh(
  new THREE.CylinderGeometry(0.17, 0.19, 0.3, 16),
  skinMaterial
);
neck.position.y = 2.78;
player.add(neck);

// KEPALA
const head = new THREE.Mesh(
  new THREE.SphereGeometry(0.5, 24, 24),
  skinMaterial
);
head.scale.set(0.9, 1.1, 0.85);
head.position.y = 3.22;
head.castShadow = true;
player.add(head);

// RAMBUT
const hair = new THREE.Mesh(
  new THREE.SphereGeometry(0.51, 24, 16),
  hairMaterial
);
hair.scale.set(0.95, 0.58, 0.9);
hair.position.set(0, 3.57, -0.04);
player.add(hair);

// RAMBUT BAGIAN BELAKANG
const backHair = new THREE.Mesh(
  new THREE.SphereGeometry(0.4, 16, 16),
  hairMaterial
);
backHair.scale.set(1, 1.1, 0.7);
backHair.position.set(0, 3.2, -0.25);
player.add(backHair);

// MATA
for (const x of [-0.19, 0.19]) {
  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 16, 16),
    eyeMaterial
  );

  eye.position.set(x, 3.25, 0.405);
  player.add(eye);
}

// HIDUNG
const nose = new THREE.Mesh(
  new THREE.SphereGeometry(0.075, 12, 12),
  skinMaterial
);
nose.scale.set(0.75, 1, 0.8);
nose.position.set(0, 3.12, 0.46);
player.add(nose);

// MULUT
const mouth = new THREE.Mesh(
  new THREE.BoxGeometry(0.15, 0.025, 0.025),
  material(0x8d4545)
);
mouth.position.set(0, 2.99, 0.43);
player.add(mouth);

// TELINGA
for (const x of [-0.45, 0.45]) {
  const ear = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 12, 12),
    skinMaterial
  );

  ear.position.set(x, 3.2, 0);
  ear.scale.set(0.65, 1, 0.8);
  player.add(ear);
}

// KERAH BAJU
const collar = new THREE.Mesh(
  new THREE.TorusGeometry(0.2, 0.045, 8, 20),
  material(0xffffff)
);
collar.position.set(0, 2.66, 0);
collar.rotation.x = Math.PI / 2;
player.add(collar);

// KANCING BAJU
for (const y of [2.35, 2.12, 1.9]) {
  const button = new THREE.Mesh(
    new THREE.SphereGeometry(0.035, 8, 8),
    material(0xffffff)
  );

  button.position.set(0, y, 0.35);
  player.add(button);
}

// =====================================
// TANGAN KIRI
// =====================================

const leftArmPivot = new THREE.Group();
leftArmPivot.position.set(-0.57, 2.45, 0);
player.add(leftArmPivot);

// LENGAN BAJU
const leftSleeve = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.19, 0.38, 4, 12),
  shirtMaterial
);
leftSleeve.rotation.z = -0.12;
leftSleeve.position.y = -0.22;
leftArmPivot.add(leftSleeve);

// LENGAN BAWAH
const leftArm = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.13, 0.42, 4, 12),
  skinMaterial
);
leftArm.position.y = -0.62;
leftArmPivot.add(leftArm);

// TELAPAK TANGAN
const leftHand = new THREE.Mesh(
  new THREE.SphereGeometry(0.17, 16, 16),
  skinMaterial
);
leftHand.position.y = -0.95;
leftArmPivot.add(leftHand);

// =====================================
// TANGAN KANAN
// =====================================

const rightArmPivot = new THREE.Group();
rightArmPivot.position.set(0.57, 2.45, 0);
player.add(rightArmPivot);

// LENGAN BAJU
const rightSleeve = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.19, 0.38, 4, 12),
  shirtMaterial
);
rightSleeve.rotation.z = 0.12;
rightSleeve.position.y = -0.22;
rightArmPivot.add(rightSleeve);

// LENGAN BAWAH
const rightArm = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.13, 0.42, 4, 12),
  skinMaterial
);
rightArm.position.y = -0.62;
rightArmPivot.add(rightArm);

// TELAPAK TANGAN
const rightHand = new THREE.Mesh(
  new THREE.SphereGeometry(0.17, 16, 16),
  skinMaterial
);
rightHand.position.y = -0.95;
rightArmPivot.add(rightHand);

// =====================================
// KAKI KIRI
// =====================================

const leftLegPivot = new THREE.Group();
leftLegPivot.position.set(-0.27, 1.05, 0);
player.add(leftLegPivot);

const leftLeg = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.19, 0.55, 4, 12),
  pantsMaterial
);
leftLeg.position.y = -0.4;
leftLegPivot.add(leftLeg);

// SEPATU KIRI
const leftShoe = new THREE.Mesh(
  new THREE.SphereGeometry(0.22, 16, 12),
  shoeMaterial
);
leftShoe.scale.set(1, 0.55, 1.5);
leftShoe.position.set(0, -0.83, 0.1);
leftLegPivot.add(leftShoe);

// =====================================
// KAKI KANAN
// =====================================

const rightLegPivot = new THREE.Group();
rightLegPivot.position.set(0.27, 1.05, 0);
player.add(rightLegPivot);

const rightLeg = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.19, 0.55, 4, 12),
  pantsMaterial
);
rightLeg.position.y = -0.4;
rightLegPivot.add(rightLeg);

// SEPATU KANAN
const rightShoe = new THREE.Mesh(
  new THREE.SphereGeometry(0.22, 16, 12),
  shoeMaterial
);
rightShoe.scale.set(1, 0.55, 1.5);
rightShoe.position.set(0, -0.83, 0.1);
rightLegPivot.add(rightShoe);

// =====================================
// POSISI AWAL PEMAIN
// =====================================

player.position.set(0, 0, -28);
player.rotation.y = Math.PI;

scene.add(player);

// Seragam pemain mengikuti jenjang level: SD merah, SMP biru, SMA abu-abu.
// Kemeja putih khas seragam sekolah Indonesia, dengan bawahan dan dasi sesuai jenjang.
function updatePlayerUniform(levelIndex = currentLevelIndex) {
  const grade = levelIndex <= 1 ? 'SD' : levelIndex <= 3 ? 'SMP' : 'SMA';
  const palette = {
    SD:  { bottom: 0xd62828, tie: 0xc62828, badge: 0xd62828 },
    SMP: { bottom: 0x244d91, tie: 0x244d91, badge: 0x244d91 },
    SMA: { bottom: 0x555b65, tie: 0x555b65, badge: 0x555b65 }
  }[grade];
  shirtMaterial.color.setHex(0xf7f7f2);
  pantsMaterial.color.setHex(palette.bottom);
  tieMaterial.color.setHex(palette.tie);
  uniformBadge.material.color.setHex(0xf0c94d);
  // Garis kecil pada emblem memberi penanda warna jenjang.
  uniformBadge.scale.set(1,1,1);
  player.userData.uniformGrade = grade;
  player.userData.uniformColors = palette;
}
updatePlayerUniform(0);

// ===============================
// NPC CHARACTERS
// ===============================
const npcList = [];
let seatedBench = null;

function createNPC(name, x, z, shirtColor, hairColor, role, level) {
  const npc = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xe9b995, roughness: 0.82 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.78 });
  const darkCloth = material(0x26364f);
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.92 });
  const shoeMat = material(0x242b35);
  const white = material(0xf8f5ec);
  // Penampilan mengikuti sapaan nama: "Bu" untuk guru perempuan, "Pak" untuk guru laki-laki.
  const gender = name.startsWith("Bu ") ? "female" : "male";
  const makePart = (geometry, mat, parent, pos, scale) => {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(...pos);
    if (scale) mesh.scale.set(...scale);
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh); return mesh;
  };

  // Siluet pakaian dibedakan dengan halus: rok dan rambut lebih panjang untuk Bu,
  // celana panjang dan potongan rambut pendek untuk Pak.
  for (const side of [-1, 1]) {
    makePart(new THREE.CapsuleGeometry(0.22, 0.72, 4, 8), darkCloth, npc, [side*0.25, 0.78, 0], [1,1,0.9]);
    makePart(new THREE.BoxGeometry(0.42,0.2,0.62), shoeMat, npc, [side*0.25,0.14,0.12]);
  }
  if (gender === "female") {
    const skirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.82 });
    makePart(new THREE.CylinderGeometry(0.43,0.62,0.72,16), skirtMat, npc, [0,1.32,0], [1,1,0.82]);
  }
  makePart(new THREE.CapsuleGeometry(0.56,0.75,5,12), shirtMat, npc, [0,1.92,0], [1,1,0.78]);
  makePart(new THREE.CylinderGeometry(0.17,0.18,0.28,12), skin, npc, [0,2.55,0]);
  makePart(new THREE.SphereGeometry(0.49,24,20), skin, npc, [0,3.05,0], [0.88,1.08,0.82]);
  // Telinga, hidung, mata, alis, dan senyum.
  for (const side of [-1,1]) {
    makePart(new THREE.SphereGeometry(0.105,12,10), skin, npc, [side*0.43,3.03,0]);
    makePart(new THREE.SphereGeometry(0.055,10,8), white, npc, [side*0.18,3.12,0.405]);
    makePart(new THREE.SphereGeometry(0.028,8,8), material(0x20232a), npc, [side*0.18,3.12,0.452]);
    makePart(new THREE.BoxGeometry(0.15,0.035,0.045), hairMat, npc, [side*0.18,3.24,0.41]);
  }
  makePart(new THREE.SphereGeometry(0.09,10,8), skin, npc, [0,2.99,0.45], [0.75,0.75,1.2]);
  const smile = makePart(new THREE.TorusGeometry(0.105,0.018,6,14,Math.PI), material(0x8d4c48), npc, [0,2.83,0.415]);
  smile.rotation.z = Math.PI;
  // Rambut: Bu memiliki rambut sebahu, Pak memiliki potongan pendek rapi.
  makePart(new THREE.SphereGeometry(0.49,18,12), hairMat, npc, [0,3.37,-0.035], gender === "female" ? [1.02,0.55,0.9] : [1.02,0.43,0.82]);
  makePart(new THREE.SphereGeometry(0.42,16,12), hairMat, npc, [0,3.13,-0.31], gender === "female" ? [1,0.9,0.45] : [1,0.72,0.34]);
  if (gender === "female") {
    makePart(new THREE.CapsuleGeometry(0.13,0.42,4,8), hairMat, npc, [-0.39,2.98,-0.04], [1,1.25,1]);
    makePart(new THREE.CapsuleGeometry(0.13,0.42,4,8), hairMat, npc, [0.39,2.98,-0.04], [1,1.25,1]);
    makePart(new THREE.SphereGeometry(0.12,12,10), material(0xffd166), npc, [0.18,2.49,0.42], [1,1,0.45]);
  } else {
    makePart(new THREE.BoxGeometry(0.48,0.13,0.34), hairMat, npc, [0,3.27,-0.02]);
    makePart(new THREE.ConeGeometry(0.13,0.34,4), white, npc, [0,2.47,0.39], [0.8,1,0.45]);
    makePart(new THREE.BoxGeometry(0.11,0.35,0.055), material(0xe9c46a), npc, [0,2.18,0.44]);
  }

  const leftArm = new THREE.Group(); leftArm.position.set(-0.55,2.28,0);
  const rightArm = new THREE.Group(); rightArm.position.set(0.55,2.28,0);
  for (const [arm, side] of [[leftArm,-1],[rightArm,1]]) {
    makePart(new THREE.CapsuleGeometry(0.16,0.62,4,8), shirtMat, arm, [0,-0.38,0], [1,1,0.95]);
    makePart(new THREE.SphereGeometry(0.15,12,10), skin, arm, [0,-0.78,0.02]);
    npc.add(arm);
  }
  // Penanda nama/ajakan bicara tetap mudah terlihat.
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.22,14,12), new THREE.MeshStandardMaterial({color:0xffe66d, emissive:0x8a6410, emissiveIntensity:0.35}));
  marker.position.y = 4.05; npc.add(marker);
  npc.position.set(x,0,z);
  npc.userData.name = name; npc.userData.gender = gender; npc.userData.role = role; npc.userData.marker = marker;
  npc.userData.level = level; npc.userData.leftArm = leftArm; npc.userData.rightArm = rightArm;
  npc.userData.lastGreeting = 0; npc.userData.greetUntil = 0;
  npc.userData.levelTitle = ["Aritmetika Dasar · SD", "Numerasi & Operasi · SD", "Aljabar · SMP", "Geometri · SMP", "Statistika & Logika · SMA"][level];
  scene.add(npc); npcList.push(npc);
  addWorldCircle(x,z,0.82,"guru");
}

// LEVEL 1 - SD
createNPC("Bu Nisa", 14, -56, 0xe65c78, 0x543321, "matematika", 0);

// LEVEL 2 - SD
createNPC("Pak Fadhil", -36, -23, 0x298cbd, 0x282828, "matematika", 1);

// LEVEL 3 - SMP
createNPC("Pak Faiz", 57, -23, 0x8e62d9, 0x443322, "matematika", 2);

// LEVEL 4 - SMP
createNPC("Pak Zaky", -33, 22, 0x47a56c, 0x493321, "matematika", 3);

// LEVEL 5 - SMA
createNPC("Bu Aulia", -57, 39, 0xd89b36, 0x282828, "matematika", 4);

// ===============================
// SISWA-SISWI YANG BERLALU LALANG
// ===============================
const studentList = [];
const studentUniforms = {
  SD:  { bottom: 0xd52d35, tie: 0xc62828 },
  SMP: { bottom: 0x24518f, tie: 0x24518f },
  SMA: { bottom: 0x626873, tie: 0x626873 }
};

function createStudent({name, gender, grade, hair, route, speed, start = 0}) {
  const student = new THREE.Group();
  const skin = material(0xe9b995);
  const whiteShirt = material(0xf7f7f2);
  const bottomMat = material(studentUniforms[grade].bottom);
  const hairMat = material(hair);
  const shoeMat = material(0x27313c);
  const tieMat = material(studentUniforms[grade].tie);
  const part = (geo, mat, parent, x, y, z, scale) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x,y,z);
    if (scale) m.scale.set(...scale);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m); return m;
  };

  // Kaki dan sepatu dengan pivot agar gerakan berjalan terlihat jelas.
  const legs = [];
  for (const side of [-1,1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side*0.19,0.98,0);
    student.add(pivot); legs.push(pivot);
    if (gender === 'female') {
      part(new THREE.CapsuleGeometry(0.14,0.42,4,8), bottomMat, pivot, 0,-0.28,0, [1,1,0.9]);
    } else {
      part(new THREE.CapsuleGeometry(0.145,0.5,4,8), bottomMat, pivot, 0,-0.31,0, [1,1,0.9]);
    }
    part(new THREE.BoxGeometry(0.29,0.15,0.43), shoeMat, pivot, 0,-0.61,0.1);
  }
  if (gender === 'female') {
    part(new THREE.CylinderGeometry(0.28,0.39,0.43,14), bottomMat, student, 0,1.28,0, [1,1,0.82]);
  }
  part(new THREE.CapsuleGeometry(0.34,0.53,5,10), whiteShirt, student, 0,1.72,0, [1,1,0.78]);
  part(new THREE.CylinderGeometry(0.105,0.12,0.2,10), skin, student, 0,2.17,0);
  part(new THREE.SphereGeometry(0.34,18,16), skin, student, 0,2.53,0, [0.9,1.03,0.82]);
  // Rambut dan poni membedakan variasi karakter, bukan hanya warna seragam.
  part(new THREE.SphereGeometry(0.35,16,12), hairMat, student, 0,2.76,-0.035, gender==='female'?[1.05,0.62,0.95]:[1.03,0.48,0.9]);
  part(new THREE.SphereGeometry(0.3,14,10), hairMat, student, 0,2.55,0.22, [1,0.32,0.55]);
  if (gender === 'female') {
    part(new THREE.CapsuleGeometry(0.09,0.3,4,8), hairMat, student, -0.28,2.43,-0.02);
    part(new THREE.CapsuleGeometry(0.09,0.3,4,8), hairMat, student, 0.28,2.43,-0.02);
  } else {
    part(new THREE.BoxGeometry(0.38,0.12,0.25), hairMat, student, 0,2.72,0.03);
  }
  // Mata kecil dan dasi sekolah.
  for (const side of [-1,1]) {
    part(new THREE.SphereGeometry(0.035,8,8), material(0x20232a), student, side*0.115,2.54,0.286);
  }
  part(new THREE.BoxGeometry(0.085,0.31,0.045), tieMat, student, 0,1.78,0.27);
  part(new THREE.BoxGeometry(0.12,0.09,0.05), tieMat, student, 0,1.98,0.27);
  part(new THREE.BoxGeometry(0.13,0.16,0.04), material(0xe7c85a), student, -0.2,1.83,0.26);

  const arms=[];
  for (const side of [-1,1]) {
    const arm = new THREE.Group(); arm.position.set(side*0.37,1.94,0); student.add(arm); arms.push(arm);
    part(new THREE.CapsuleGeometry(0.105,0.42,4,8), whiteShirt, arm, 0,-0.25,0, [1,1,0.9]);
    part(new THREE.SphereGeometry(0.105,10,8), skin, arm, 0,-0.52,0.02);
  }

  student.position.set(route[0][0],0,route[0][1]);
  student.scale.setScalar(0.92);
  scene.add(student);
  studentList.push({
    object:student, name, gender, grade, route, speed, waypoint:1,
    legs, arms, phase:Math.random()*Math.PI*2, greetingUntil:0,
    nextGreeting:performance.now()+3000+Math.random()*7000,
    pauseUntil:0, lastX:0, lastZ:0
  });
}

// Jalur siswa berada di atas jalan utama dan jalan melintang, bukan di atas taman,
// pepohonan, area bermain, atau bagian dalam gedung.
const studentRoutes = [
  [[-5.8,-47],[-5.8,-30],[-5.8,-12],[-5.8,8],[-5.8,28],[-5.8,48]],
  [[5.8,48],[5.8,28],[5.8,8],[5.8,-12],[5.8,-30],[5.8,-47]],
  [[-31,-4.2],[-20,-4.2],[-8,-4.2],[8,-4.2],[20,-4.2],[31,-4.2]],
  [[31,4.2],[20,4.2],[8,4.2],[-8,4.2],[-20,4.2],[-31,4.2]],
  [[-2.8,-47],[-2.8,-28],[-2.8,-8],[-2.8,12],[-2.8,32],[-2.8,48]],
  [[2.8,48],[2.8,32],[2.8,12],[2.8,-8],[2.8,-28],[2.8,-47]]
];
const studentProfiles = [
  {name:'Rani',gender:'female',grade:'SD',hair:0x38271f,speed:1.15},
  {name:'Dimas',gender:'male',grade:'SD',hair:0x292321,speed:1.25},
  {name:'Nadia',gender:'female',grade:'SMP',hair:0x4a3026,speed:1.05},
  {name:'Rizky',gender:'male',grade:'SMP',hair:0x252321,speed:1.2},
  {name:'Alya',gender:'female',grade:'SMA',hair:0x30221e,speed:1.12},
  {name:'Fajar',gender:'male',grade:'SMA',hair:0x493326,speed:1.3}
];
studentProfiles.forEach((profile,i)=>createStudent({...profile,route:studentRoutes[i]}));

function chooseStudentDestination(s) {
  const obj = s.object;
  // Tujuan acak di berbagai bagian halaman, bukan mengikuti satu garis lurus.
  // Titik yang bertabrakan dengan gedung dilewati dan dicari ulang.
  for (let attempt = 0; attempt < 24; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 7 + Math.random() * 17;
    const x = THREE.MathUtils.clamp(obj.position.x + Math.cos(angle) * radius, -42, 42);
    const z = THREE.MathUtils.clamp(obj.position.z + Math.sin(angle) * radius, -53, 53);
    if (!collidesWithBuilding(x, z)) {
      s.target = new THREE.Vector3(x, 0, z);
      s.pauseUntil = performance.now() + 500 + Math.random() * 1100;
      return;
    }
  }
  // Jika area sekitar padat, pilih titik aman dari jalur kampus yang sudah ada.
  const safePoints = [[-5.8,-47],[-5.8,-12],[-5.8,28],[-5.8,48],[5.8,-30],[5.8,8],[5.8,48],[-31,-4.2],[31,4.2]];
  const point = safePoints[Math.floor(Math.random() * safePoints.length)];
  s.target = new THREE.Vector3(point[0], 0, point[1]);
}

function animateStudents() {
  const now = performance.now();
  const walkTime = now * 0.012; // ritme sama dengan animasi berjalan karakter utama
  const dt = 0.016; // langkah animasi stabil; tidak bergantung pada objek clock yang tidak didefinisikan

  // Saat berpapasan, siswa berhenti sejenak dan saling menyapa.
  for (let i=0;i<studentList.length;i++) {
    const a=studentList[i];
    for (let j=i+1;j<studentList.length;j++) {
      const b=studentList[j];
      const d=Math.hypot(a.object.position.x-b.object.position.x,a.object.position.z-b.object.position.z);
      if (d<2.25 && now>a.nextGreeting && now>b.nextGreeting) {
        a.greetingUntil=b.greetingUntil=now+1150;
        a.pauseUntil=b.pauseUntil=now+1250;
        a.nextGreeting=b.nextGreeting=now+9000+Math.random()*5000;
      }
    }
  }

  for (const s of studentList) {
    const obj=s.object;
    if (!s.target) chooseStudentDestination(s);
    const dx=s.target.x-obj.position.x;
    const dz=s.target.z-obj.position.z;
    const dist=Math.hypot(dx,dz);
    let walking=false;

    if (now >= s.pauseUntil && dist < 1.0) {
      chooseStudentDestination(s);
    } else if (now >= s.pauseUntil && dist >= 1.0) {
      const step=Math.min((s.speed || 1.15) * dt, dist);
      const nx=obj.position.x+(dx/dist)*step;
      const nz=obj.position.z+(dz/dist)*step;
      if (!collidesWithBuilding(nx,nz)) {
        obj.position.x=nx;
        obj.position.z=nz;
        const desiredYaw=Math.atan2(dx,dz);
        let angleDiff=((desiredYaw-obj.rotation.y+Math.PI*3)%(Math.PI*2))-Math.PI;
        obj.rotation.y += angleDiff * Math.min(1, dt*7.5);
        walking=true;
      } else {
        chooseStudentDestination(s);
      }
    }

    const waving=now<s.greetingUntil;
    // Gerakan tangan dan kaki disamakan dengan karakter utama: ayunan halus,
    // kaki bergantian, dan kembali rileks ketika berhenti.
    const swing=walking?Math.sin(walkTime+s.phase)*0.45:0;
    s.legs[0].rotation.x=swing;
    s.legs[1].rotation.x=-swing;
    s.arms[0].rotation.x=waving?-0.95+Math.sin(walkTime*1.5)*0.16:-swing*0.9;
    s.arms[1].rotation.x=waving?-0.95+Math.sin(walkTime*1.5+1)*0.16:swing*0.9;
    obj.position.y=walking?Math.abs(Math.sin(walkTime*0.5+s.phase))*0.035:0;
  }
}

// ===============================
// QUESTIONS
// ===============================



const questionBank = [

  // =================================
  // LEVEL 1 - SD
  // PENJUMLAHAN DAN PENGURANGAN
  // =================================

  {
    q: "Berapakah hasil dari 5 + 3?",
    a: "8",
    o: ["6", "8", "10"]
  },
  {
    q: "Berapakah hasil dari 12 - 4?",
    a: "8",
    o: ["6", "8", "9"]
  },
  {
    q: "Berapakah hasil dari 15 + 10?",
    a: "25",
    o: ["20", "25", "30"]
  },
  {
    q: "Berapakah hasil dari 30 - 12?",
    a: "18",
    o: ["16", "18", "20"]
  },

  // =================================
  // LEVEL 2 - SD
  // PERKALIAN, PEMBAGIAN, PECAHAN
  // =================================

  {
    q: "Berapakah hasil dari 6 × 4?",
    a: "24",
    o: ["20", "24", "28"]
  },
  {
    q: "Berapakah hasil dari 20 ÷ 5?",
    a: "4",
    o: ["3", "4", "5"]
  },
  {
    q: "Berapakah hasil dari 7 × 5?",
    a: "35",
    o: ["30", "35", "40"]
  },
  {
    q: "Berapakah hasil dari 1/2 + 1/2?",
    a: "1",
    o: ["1/2", "1", "2"]
  },

  // =================================
  // LEVEL 3 - SMP
  // ALJABAR SEDERHANA
  // =================================

  {
    q: "Jika x + 5 = 9, berapakah nilai x?",
    a: "4",
    o: ["3", "4", "5"]
  },
  {
    q: "Jika 3x = 18, berapakah nilai x?",
    a: "6",
    o: ["5", "6", "7"]
  },
  {
    q: "Jika x - 4 = 8, berapakah nilai x?",
    a: "12",
    o: ["10", "12", "14"]
  },
  {
    q: "Jika 2x + 2 = 12, berapakah nilai x?",
    a: "5",
    o: ["4", "5", "6"]
  },

  // =================================
  // LEVEL 4 - SMP
  // GEOMETRI
  // =================================

  {
    q: "Persegi memiliki sisi 5 cm. Berapa luasnya?",
    a: "25 cm²",
    o: ["20 cm²", "25 cm²", "30 cm²"]
  },
  {
    q: "Persegi memiliki sisi 6 cm. Berapa kelilingnya?",
    a: "24 cm",
    o: ["12 cm", "24 cm", "36 cm"]
  },
  {
    q: "Persegi panjang memiliki panjang 8 cm dan lebar 5 cm. Berapa luasnya?",
    a: "40 cm²",
    o: ["30 cm²", "40 cm²", "45 cm²"]
  },
  {
    q: "Segitiga memiliki alas 10 cm dan tinggi 6 cm. Berapa luasnya?",
    a: "30 cm²",
    o: ["20 cm²", "30 cm²", "60 cm²"]
  },

  // =================================
  // LEVEL 5 - SMA
  // MATEMATIKA LANJUTAN DASAR
  // =================================

  {
    q: "Berapakah hasil dari 2³?",
    a: "8",
    o: ["6", "8", "9"]
  },
  {
    q: "Berapakah hasil dari √49?",
    a: "7",
    o: ["6", "7", "8"]
  },
  {
    q: "Berapakah hasil dari 3² + 2²?",
    a: "13",
    o: ["11", "13", "15"]
  },
  {
    q: "Jika 2x + 4 = 16, berapakah nilai x?",
    a: "6",
    o: ["5", "6", "7"]
  }

];

// ===============================
// LEVEL DATA
// ===============================
const levelData = [
  {
    name: "LEVEL 1 - ARITMETIKA DASAR",
    mission: "Misi: Selesaikan penjumlahan dan pengurangan.",
    start: 0,
    end: 4
  },
  {
    name: "LEVEL 2 - NUMERASI & OPERASI",
    mission: "Misi: Kuasai perkalian dan pembagian.",
    start: 4,
    end: 8
  },
  {
    name: "LEVEL 3 - ALJABAR",
    mission: "Misi: Pecahkan soal aljabar sederhana.",
    start: 8,
    end: 12
  },
  {
    name: "LEVEL 4 - GEOMETRI",
    mission: "Misi: Selesaikan tantangan geometri.",
    start: 12,
    end: 16
  },
  {
    name: "LEVEL 5 - STATISTIKA & LOGIKA",
    mission: "Misi: Hadapi tantangan matematika tingkat lanjut.",
    start: 16,
    end: 20
  }
];

let currentLevelIndex = 0;

// ===============================
// GAME STATE
// ===============================
let score = 0;
let questionIndex = 0;
let activeNPC = null;
let activeQuestion = null;
let busy = false;
let velocityY = 0;
let jumping = false;
const keys = {};

const questionEl = document.getElementById("question");
const scoreEl = document.getElementById("score");
const messageEl = document.getElementById("message");
const interactionEl = document.getElementById("interaction");
const interactionText = document.getElementById("interactionText");
const answersEl = document.getElementById("answers");

// Notifikasi interaksi yang sebelumnya dipanggil tetapi belum dibuat.
// Tanpa fungsi ini, E menimbulkan ReferenceError sehingga pintu/stasiun tampak tidak merespons.
let gameToastTimer = null;
function showGameToast(message) {
  let toast = document.getElementById("gameToast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "gameToast";
    toast.className = "game-toast hidden";
    toast.setAttribute("role", "status");
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(gameToastTimer);
  gameToastTimer = setTimeout(() => toast.classList.add("hidden"), 4200);
}

questionEl.innerText = "Jelajahi sekolah dan temui guru!";

// Panel level dapat dibuka kapan saja untuk melihat progres dan level yang terkunci.
const levelInfoEl = document.getElementById("levelInfo");
if (levelInfoEl) {
  levelInfoEl.style.cursor = "pointer";
  levelInfoEl.title = "Klik untuk melihat daftar level dan progres";
  levelInfoEl.setAttribute("role", "button");
  levelInfoEl.setAttribute("tabindex", "0");
  levelInfoEl.setAttribute("aria-label", "Buka daftar level");
  levelInfoEl.addEventListener("click", () => showLevelOverview());
  levelInfoEl.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); showLevelOverview(); } });
}

// ===============================
// NEAREST NPC
// ===============================

function getNearestNPC() {
  let nearest = null;
  let minDistance = Infinity;

  for (const npc of npcList) {

    const dist = Math.hypot(player.position.x - npc.position.x, player.position.z - npc.position.z);

    if (dist < minDistance) {
      minDistance = dist;
      nearest = npc;
    }
  }

  return minDistance < 11 ? nearest : null;
}

function getNearestRoomStation(room = getPlayerRoom()) {
  if (!room) return null;
  const stations = roomStations
    .map(st => ({ st, d: Math.hypot(player.position.x - st.x, player.position.z - st.z) }))
    .sort((a, b) => a.d - b.d);
  // Radius longgar agar interaksi tetap mudah meskipun posisi pemain tidak persis di atas penanda.
  // Selama pemain berada di dalam gedung, aktivitas ruangan selalu bisa dipanggil; tidak wajib berdiri tepat di atas penanda.
  return stations.length ? stations[0].st : null;
}

// ===============================
// INTERACTION
// ===============================
function interact() {
  if (!gameStarted || busy) return;
  // E digunakan untuk bangkit dari kursi.
  if (seatedBench) {
    player.rotation.y = seatedBench.previousRotation;
    const bench = seatedBench;
    seatedBench = null;
    // Bangkit di sisi depan bangku, di luar collider; coba beberapa jarak jika ada benda lain.
    const forward = new THREE.Vector3(Math.sin(player.rotation.y),0,Math.cos(player.rotation.y));
    const candidates = [2.15,2.7,3.25,3.8];
    let stood = false;
    for (const distance of candidates) {
      const px = bench.x - forward.x * distance;
      const pz = bench.z - forward.z * distance;
      if (!collidesWithBuilding(px,pz)) { player.position.set(px,0,pz); stood=true; break; }
    }
    if (!stood) {
      const safeSpots = [
        [bench.x,bench.z-2.2],[bench.x,bench.z+2.2],
        [bench.x-3.0,bench.z],[bench.x+3.0,bench.z]
      ];
      const safe = safeSpots.find(([px,pz]) => !collidesWithBuilding(px,pz));
      if (safe) player.position.set(safe[0],0,safe[1]);
      else player.position.set(bench.x,0,bench.z-2.2);
    }
    Object.keys(keys).forEach(k => keys[k] = false);
    player.position.y = 0;
    leftLegPivot.rotation.x = rightLegPivot.rotation.x = 0;
    leftArmPivot.rotation.x = rightArmPivot.rotation.x = 0;
    showGameToast("Kamu berdiri dari bangku.");
    return;
  }
  const nearbyBench = benchList.find(b => Math.hypot(player.position.x - b.x, player.position.z - b.sitZ) < 2.6);
  if (nearbyBench) {
    seatedBench = {...nearbyBench, previousRotation: player.rotation.y};
    Object.keys(keys).forEach(k => keys[k] = false);
    player.position.set(nearbyBench.sitX, 0, nearbyBench.sitZ);
    // Punggung menghadap sandaran, kaki mengarah ke depan bangku.
    player.rotation.y = Math.PI;
    leftLegPivot.rotation.x = rightLegPivot.rotation.x = 1.15;
    leftArmPivot.rotation.x = rightArmPivot.rotation.x = 0.2;
    showGameToast("Kamu duduk di bangku. Tekan E lagi untuk berdiri.");
    return;
  }
  const playStation = playgroundStations
    .map(st => ({st,d:Math.hypot(player.position.x-st.x,player.position.z-st.z)}))
    .sort((a,b)=>a.d-b.d)[0];
  if (playStation && playStation.d < 4.8) {
    const item=playStation.st.label;
    const now=performance.now();
    if (item === 'Ayunan') { const a=playgroundAnimations.find(a=>a.type==='swing'); a.phase += 1.8; a.boostUntil=now+3200; }
    if (item === 'Jungkat-jungkit') { const a=playgroundAnimations.find(a=>a.type==='seesaw'); a.phase += 1.8; a.boostUntil=now+3200; }
    if (item === 'Perosotan') { velocityY=0.18; jumping=true; }
    showGameToast(item === 'Perosotan' ? 'Wuuush! Kamu meluncur di perosotan!' : `Kamu bermain ${item.toLowerCase()}!`);
    return;
  }
  const currentRoom = getPlayerRoom();
  const npc = getNearestNPC();
  const npcDistance = npc ? Math.hypot(player.position.x - npc.position.x, player.position.z - npc.position.z) : Infinity;

  // Di dalam ruangan, NPC yang dekat dapat diajak bicara; jika tidak, gunakan stasiun ruangan.
  if (currentRoom && npc && npcDistance < 7.5) {
    // lanjut ke dialog NPC di bawah
  } else if (currentRoom) {
    const station = getNearestRoomStation(currentRoom);
    if (station) {
      showGameToast(station.description);
      return;
    }
    showGameToast(`Selamat datang di ${currentRoom.name}. Dekati pengajar atau aktivitas ruangan, lalu tekan E.`);
    return;
  } else {
    // Pintu hanya ditoggle saat pemain berada di sisi luar/dekat ambang.
    const nearbyDoor = getNearbyDoor();
    if (nearbyDoor) {
      nearbyDoor.doorsOpen = !nearbyDoor.doorsOpen;
      nearbyDoor.doorTarget = nearbyDoor.doorsOpen ? 1 : 0;
      showGameToast(nearbyDoor.doorsOpen
        ? `Pintu ${nearbyDoor.name} dibuka.`
        : `Pintu ${nearbyDoor.name} ditutup.`);
      return;
    }
    if (!npc) {
      showGameToast("Dekati pintu untuk membukanya, atau masuk ke gedung untuk memakai aktivitas di dalam.");
      return;
    }
  }

  if (!npc) {
    showGameToast("Dekati pengajar di dalam gedung, lalu tekan E untuk memulai tantangan.");
    return;
  }

  activeNPC = npc;
  busy = true;

  const currentLevel = levelData[currentLevelIndex];
  if (!currentLevel || questionIndex >= currentLevel.end) {
    showLevelOverview();
    busy = false;
    return;
  }
  const question = questionBank[questionIndex];

  // UPDATE PROGRES SOAL (jumlah soal mengikuti rentang level, mudah ditambah)
  const progressEl = document.getElementById("progressText");
  if (progressEl && currentLevel) {
    const nomorSoal = questionIndex - currentLevel.start + 1;
    const totalSoal = currentLevel.end - currentLevel.start;
    progressEl.innerText = `Soal ${nomorSoal}/${totalSoal}`;
  }

  activeQuestion = question;

  interactionEl.classList.remove("hidden");
  interactionText.innerText =
    npc.userData.name + " : " + question.q;

  answersEl.innerHTML = "";

  const shuffled = [...question.o].sort(() => Math.random() - 0.5);

  shuffled.forEach(answer => {
    const button = document.createElement("button");
    button.className = "answerButton";
    button.innerText = answer;

    button.onclick = () => answerQuestion(answer);
    answersEl.appendChild(button);
  });

  messageEl.innerText = "Pilih jawaban yang benar!";
  messageEl.style.display = "none";
}



let answering = false;


function answerQuestion(selectedAnswer) {
  if (answering || !activeQuestion) return;

  answering = true;

  const correctAnswer = activeQuestion.a;

  const isCorrect =
    String(selectedAnswer).trim() ===
    String(correctAnswer).trim();

  answersEl.querySelectorAll("button").forEach(button => {
    button.disabled = true;
  });

  if (isCorrect) {
    score += 20;

    messageEl.innerHTML = `
      <div class="result-card correct">
        <div style="font-size:50px">🎉</div>
        <h2>JAWABAN BENAR!</h2>
        <p>Selamat! Kamu mendapatkan 20 poin.</p>
      </div>
    `;
  } else {
    messageEl.innerHTML = `
      <div class="result-card incorrect">
        <div style="font-size:50px">❌</div>
        <h2>JAWABAN SALAH!</h2>
        <p>Jawaban yang benar adalah:</p>
        <h2>${correctAnswer}</h2>
      </div>
    `;
  }

  messageEl.style.display = "block";
  scoreEl.innerText = "⭐ Skor: " + score;

  setTimeout(() => {
    messageEl.style.display = "none";
    messageEl.innerHTML = "";

    interactionEl.classList.add("hidden");

    questionIndex++;

    activeQuestion = null;
    activeNPC = null;

    answering = false;
    busy = false;

    // Level tidak berpindah otomatis. Pemain menekan tombol lanjut pada tampilan level.
    const completedLevel = levelData[currentLevelIndex];
    if (completedLevel && questionIndex >= completedLevel.end) {
      showLevelOverview(true);
    } else if (completedLevel) {
      const progressEl = document.getElementById("progressText");
      if (progressEl) {
        progressEl.innerText = `Soal ${questionIndex - completedLevel.start + 1}/${completedLevel.end - completedLevel.start}`;
      }
    }

  }, 2500);
}

// ===============================
// TAMPILAN PILIHAN / PROGRES LEVEL
// ===============================
function showLevelOverview(levelCompleted = false) {
  let modal = document.getElementById("levelModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "levelModal";
    modal.className = "level-modal hidden";
    modal.innerHTML = '<div class="level-modal-card"><button class="level-close" aria-label="Tutup">×</button><div class="level-modal-kicker">MATH ADVENTURE</div><h2 id="levelModalTitle">Peta Level</h2><p id="levelModalDesc"></p><div id="levelCards" class="level-cards"></div><div id="levelModalAction"></div></div>';
    document.body.appendChild(modal);
    modal.querySelector(".level-close").addEventListener("click", () => modal.classList.add("hidden"));
    modal.addEventListener("click", e => { if (e.target === modal) modal.classList.add("hidden"); });
  }
  const cards = modal.querySelector("#levelCards");
  const action = modal.querySelector("#levelModalAction");
  const title = modal.querySelector("#levelModalTitle");
  const desc = modal.querySelector("#levelModalDesc");
  const current = levelData[currentLevelIndex];
  const total = current ? current.end - current.start : 0;
  const done = current ? Math.min(Math.max(questionIndex - current.start, 0), total) : 0;
  // Deteksi penyelesaian juga saat pemain membuka peta level secara manual.
  const isLevelCompleted = Boolean(current && (levelCompleted || questionIndex >= current.end));
  title.textContent = isLevelCompleted ? (currentLevelIndex === levelData.length - 1 ? "Semua Level Selesai!" : "Level Berhasil Diselesaikan!") : "Peta Perjalanan Level";
  desc.textContent = isLevelCompleted ? `Kamu menyelesaikan ${current?.name || "level ini"}. Pilih tombol untuk melanjutkan jika sudah siap.` : "Setiap guru dapat memberikan soal dari level yang sedang kamu jalani. Selesaikan soal untuk membuka level berikutnya.";
  cards.innerHTML = "";
  levelData.forEach((lv, i) => {
    const isDone = i < currentLevelIndex || (i === currentLevelIndex && isLevelCompleted);
    const isCurrent = i === currentLevelIndex && !isLevelCompleted;
    const isUnlocked = i <= currentLevelIndex;
    const count = lv.end - lv.start;
    const card = document.createElement("div");
    card.className = `level-card ${isDone ? "done" : ""} ${isCurrent ? "current" : ""} ${!isUnlocked ? "locked" : ""}`;
    card.innerHTML = `<div class="level-card-top"><span>LEVEL ${i + 1}</span><b>${isDone ? "✓ SELESAI" : isCurrent ? "SEDANG DIMAINKAN" : isUnlocked ? "TERBUKA" : "🔒 TERKUNCI"}</b></div><strong>${lv.name.replace(/^LEVEL \d+ - /, "")}</strong><small>${lv.mission}</small><div class="level-card-progress">${isDone ? count : isCurrent ? done : 0} / ${count} soal</div>`;
    cards.appendChild(card);
  });
  action.innerHTML = "";
  if (isLevelCompleted) {
    const btn = document.createElement("button");
    btn.className = "level-next-button";
    btn.textContent = currentLevelIndex === levelData.length - 1 ? "Lihat Hasil Akhir" : `Mulai ${levelData[currentLevelIndex + 1].name}`;
    btn.onclick = () => {
      modal.classList.add("hidden");
      if (currentLevelIndex === levelData.length - 1) { finishGame(); return; }
      currentLevelIndex++;
      updatePlayerUniform(currentLevelIndex);
      const next = levelData[currentLevelIndex];
      document.getElementById("levelName").textContent = next.name;
      document.getElementById("mission").textContent = next.mission;
      const progressEl = document.getElementById("progressText");
      if (progressEl) progressEl.textContent = `Soal 0/${next.end - next.start}`;
      showGameToast(`${next.name} terbuka! Temui guru mana saja untuk mulai menjawab.`);
    };
    action.appendChild(btn);
  } else {
    const btn = document.createElement("button");
    btn.className = "level-next-button secondary";
    btn.textContent = "Kembali ke Permainan";
    btn.onclick = () => modal.classList.add("hidden");
    action.appendChild(btn);
  }
  modal.classList.remove("hidden");
}

// ===============================
// BUILDING WALL COLLISION + ENTRY HINT
// ===============================
const buildingHintEl = document.getElementById("buildingHint");
const actionHintEl = document.getElementById("actionHint");
function getPlayerRoom() {
  return buildingAreas.find(b => player.position.x > b.minX && player.position.x < b.maxX &&
    player.position.z > b.minZ && player.position.z < b.maxZ) || null;
}
function getNearbyDoor() {
  return buildingAreas.find(b => Math.abs(player.position.x-b.x) < b.doorWidth/2 + 2.2 &&
    Math.abs(player.position.z-b.frontZ) < 4.8) || null;
}
function animateBuildingDoors() {
  for (const b of buildingAreas) {
    const target = b.doorsOpen ? Math.PI/2 : 0;
    b.doorLeaves[0].rotation.y = THREE.MathUtils.lerp(b.doorLeaves[0].rotation.y, -target, 0.18);
    b.doorLeaves[1].rotation.y = THREE.MathUtils.lerp(b.doorLeaves[1].rotation.y, target, 0.18);
  }
}
function updateActionHint() {
  if (!gameStarted || busy) { actionHintEl.classList.add("hidden"); return; }
  const room = getPlayerRoom();
  const npc = getNearestNPC();
  const npcDistance = npc ? Math.hypot(player.position.x - npc.position.x, player.position.z - npc.position.z) : Infinity;
  const bench = benchList.find(b => Math.hypot(player.position.x-b.x, player.position.z-b.sitZ) < 2.6);
  const door = room ? null : getNearbyDoor();
  const station = room ? getNearestRoomStation(room) : null;
  const playStation = !room ? playgroundStations.map(st=>({st,d:Math.hypot(player.position.x-st.x,player.position.z-st.z)})).sort((a,b)=>a.d-b.d)[0] : null;

  if (room && npc && npcDistance < 7.5) {
    actionHintEl.textContent = `E · Bicara dengan ${npc.userData.name}`;
    actionHintEl.classList.remove("hidden");
  } else if (room && station) {
    actionHintEl.textContent = `E · Gunakan ${station.title}`;
    actionHintEl.classList.remove("hidden");
  } else if (room) {
    actionHintEl.textContent = `E · Jelajahi ${room.name}`;
    actionHintEl.classList.remove("hidden");
  } else if (playStation && playStation.d < 4.8) {
    actionHintEl.textContent = `E · Main ${playStation.st.label}`;
    actionHintEl.classList.remove("hidden");
  } else if (door) {
    actionHintEl.textContent = `E · ${door.doorsOpen ? "Tutup" : "Buka"} pintu ${door.name}`;
    actionHintEl.classList.remove("hidden");
  } else if (npc) {
    actionHintEl.textContent = `E · Bicara dengan ${npc.userData.name}`;
    actionHintEl.classList.remove("hidden");
  } else if (bench) {
    actionHintEl.textContent = "E · Duduk";
    actionHintEl.classList.remove("hidden");
  } else actionHintEl.classList.add("hidden");
}

function isInsideRect(px, pz, minX, maxX, minZ, maxZ) {
  return px > minX && px < maxX && pz > minZ && pz < maxZ;
}

function collidesWithBuilding(px, pz) {
  const radius = 0.65;
  // Periksa semua objek padat yang terdaftar di area kampus.
  for (const c of worldColliders) {
    if (c.type === "circle") {
      const minDistance = radius + c.radius;
      if ((px-c.x)*(px-c.x) + (pz-c.z)*(pz-c.z) < minDistance*minDistance) return true;
    } else {
      const closestX = THREE.MathUtils.clamp(px, c.x-c.halfX, c.x+c.halfX);
      const closestZ = THREE.MathUtils.clamp(pz, c.z-c.halfZ, c.z+c.halfZ);
      const dx = px-closestX, dz = pz-closestZ;
      if (dx*dx + dz*dz < radius*radius) return true;
    }
  }
  for (const b of buildingAreas) {
    const left = b.x - b.width/2;
    const right = b.x + b.width/2;
    const back = b.z - b.depth/2;
    const front = b.frontZ;

    // Dinding kiri/kanan dan belakang
    if (isInsideRect(px, pz, left-radius, left+b.wall/2, back-radius, front+radius)) return true;
    if (isInsideRect(px, pz, right-b.wall/2, right+radius, back-radius, front+radius)) return true;
    if (isInsideRect(px, pz, left-radius, right+radius, back-radius, back+b.wall)) return true;

    // Dinding depan memiliki pintu tengah yang dapat dilewati
    const inFrontWall = pz > front-b.wall-radius && pz < front+radius;
    const outsideDoor = Math.abs(px-b.x) > b.doorWidth/2-radius;
    const doorwayBlocked = !b.doorsOpen && Math.abs(px-b.x) < b.doorWidth/2-radius;
    if (inFrontWall && (outsideDoor || doorwayBlocked) && px > left-radius && px < right+radius) return true;
  }
  return false;
}

function updateBuildingHint() {
  const near = buildingAreas.find(b =>
    Math.abs(player.position.x-b.x) < b.width/2 + 2 &&
    Math.abs(player.position.z-b.frontZ) < 5
  );
  const inside = buildingAreas.find(b =>
    player.position.x > b.minX && player.position.x < b.maxX &&
    player.position.z > b.minZ && player.position.z < b.maxZ
  );
  buildingAreas.forEach(b => {
    const isCurrent = b === inside;
    // Gedung tidak pernah dihilangkan. Hanya atap yang dibuat transparan
    // saat pemain di dalam; seluruh fasad dan dinding tetap tampak.
    b.roof.visible = true;
    b.roof.traverse(part => {
      if (part.isMesh && part.material) {
        part.material.transparent = isCurrent;
        part.material.opacity = isCurrent ? 0.22 : 1;
        part.material.depthWrite = !isCurrent;
      }
    });
    b.frontWalls.forEach(part => { part.visible = true; });
  });
  if (near || inside) {
    buildingHintEl.textContent = inside
      ? `Kamu berada di dalam ${inside.name}. Jelajahi interior, lalu keluar melalui pintu.`
      : `Pintu ${near.name} terbuka — berjalanlah melewati pintu untuk masuk.`;
    buildingHintEl.classList.remove("hidden");
  } else {
    buildingHintEl.classList.add("hidden");
  }
}

// ===============================
// MOVEMENT
// ===============================
window.addEventListener("keydown", e => {
  const key = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "shift"].includes(key)) e.preventDefault();
  keys[key] = true;

  // E selalu ditangkap dari window, jadi tidak bergantung pada fokus canvas.
  if ((e.code === "KeyE" || key === "e" || e.code === "Enter") && !e.repeat) {
    e.preventDefault();
    if (gameStarted) interact();
  }

  if ((e.code === "Space" || key === " ") && !jumping && !busy && gameStarted) {
    e.preventDefault();
    velocityY = 0.22;
    jumping = true;
  }
}, true);

document.addEventListener("keyup", e => { keys[e.key.toLowerCase()] = false; });

// Geser mouse secara horizontal untuk mengubah arah pandang karakter.
let draggingCamera = false;
let lastMouseX = 0;
let lastMouseY = 0;
let cameraPitch = 0.16;
renderer.domElement.style.cursor = "grab";
renderer.domElement.addEventListener("pointerdown", e => {
  if (!gameStarted || busy) return;
  draggingCamera = true;
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
  renderer.domElement.setPointerCapture(e.pointerId);
  renderer.domElement.style.cursor = "grabbing";
});
renderer.domElement.addEventListener("pointermove", e => {
  if (!draggingCamera || seatedBench) return;
  const deltaX = e.clientX - lastMouseX;
  const deltaY = e.clientY - lastMouseY;
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
  player.rotation.y -= deltaX * 0.006;
  cameraPitch = THREE.MathUtils.clamp(cameraPitch + deltaY * 0.003, -0.08, 0.48);
});
function stopCameraDrag() { draggingCamera = false; renderer.domElement.style.cursor = "grab"; }
renderer.domElement.addEventListener("pointerup", stopCameraDrag);
renderer.domElement.addEventListener("pointercancel", stopCameraDrag);
window.addEventListener("blur", () => { Object.keys(keys).forEach(k => keys[k] = false); });

function movePlayer() {
  if (!gameStarted) return;

  if (seatedBench) return;

  if (busy) {
    leftLegPivot.rotation.x = 0;
    rightLegPivot.rotation.x = 0;
    leftArmPivot.rotation.x = 0;
    rightArmPivot.rotation.x = 0;
    return;
  }

  const speed = 0.16;

  let moveX = 0;
  let moveZ = 0;

  // Shift untuk maju; tidak ada tombol mundur. Panah kiri/kanan untuk berbelok.
  if (keys["shift"]) moveZ = -1;
  if (keys["arrowleft"]) player.rotation.y += 0.045;
  if (keys["arrowright"]) player.rotation.y -= 0.045;

  const moving = moveZ !== 0;
  if (moving) {
    const forwardX = Math.sin(player.rotation.y);
    const forwardZ = Math.cos(player.rotation.y);
    const direction = moveZ < 0 ? 1 : -1;
    moveX = forwardX * direction;
    moveZ = forwardZ * direction;
  }

  // NORMALISASI GERAK DIAGONAL
  if (moving) {
    const length = Math.sqrt(moveX * moveX + moveZ * moveZ);
    moveX /= length;
    moveZ /= length;

    const nextX = player.position.x + moveX * speed;
    const nextZ = player.position.z + moveZ * speed;

    // Uji sumbu terpisah agar pemain tetap dapat menyusuri dinding.
    if (!collidesWithBuilding(nextX, player.position.z)) {
      player.position.x = nextX;
    }
    if (!collidesWithBuilding(player.position.x, nextZ)) {
      player.position.z = nextZ;
    }

  }

  // BATAS AREA
  player.position.x = THREE.MathUtils.clamp(
    player.position.x, -100, 100
  );

  player.position.z = THREE.MathUtils.clamp(
    player.position.z, -100, 100
  );

  // ANIMASI TANGAN DAN KAKI
  if (moving && !jumping) {
    const walkTime = performance.now() * 0.012;

    leftLegPivot.rotation.x =
      Math.sin(walkTime) * 0.45;

    rightLegPivot.rotation.x =
      Math.sin(walkTime + Math.PI) * 0.45;

    // TANGAN BERGERAK BERLAWANAN DENGAN KAKI
    leftArmPivot.rotation.x =
      Math.sin(walkTime + Math.PI) * 0.4;

    rightArmPivot.rotation.x =
      Math.sin(walkTime) * 0.4;

  } else {
    leftLegPivot.rotation.x = 0;
    rightLegPivot.rotation.x = 0;
    leftArmPivot.rotation.x = 0;
    rightArmPivot.rotation.x = 0;
  }

  // LOMPAT
  player.position.y += velocityY;

  if (jumping) {
    velocityY -= 0.008;

    if (player.position.y <= 0) {
      player.position.y = 0;
      velocityY = 0;
      jumping = false;
    }
  }

  updateBuildingHint();
}

// ===============================
// CAMERA
// ===============================
function updateCamera() {
  // Kamera selalu berada di belakang arah hadap karakter.
  const inside = buildingAreas.some(b =>
    player.position.x > b.minX && player.position.x < b.maxX &&
    player.position.z > b.minZ && player.position.z < b.maxZ
  );
  // Saat berada di dalam, kamera dipendekkan supaya tidak menembus dinding.
  const distance = seatedBench ? 7.2 : (inside ? 4.8 : 10.5);
  const cameraHeight = inside ? 2.2 : 3.2;
  const horizontal = Math.cos(cameraPitch) * distance;
  const behindX = -Math.sin(player.rotation.y) * horizontal;
  const behindZ = -Math.cos(player.rotation.y) * horizontal;
  let targetX = player.position.x + behindX;
  let targetZ = player.position.z + behindZ;
  let targetY = player.position.y + cameraHeight + Math.sin(cameraPitch) * distance;

  // Kamera tetap berada di dalam batas ruangan. Ini mencegah kamera
  // menembus dinding dan membuat karakter seolah menghilang di luar gedung.
  if (inside) {
    const room = buildingAreas.find(b =>
      player.position.x > b.minX && player.position.x < b.maxX &&
      player.position.z > b.minZ && player.position.z < b.maxZ
    );
    const margin = 1.15;
    targetX = THREE.MathUtils.clamp(targetX, room.minX + margin, room.maxX - margin);
    targetZ = THREE.MathUtils.clamp(targetZ, room.minZ + margin, room.maxZ - margin);
    targetY = Math.min(targetY, room.roof.position.y - 1.0);
  }
  const target = new THREE.Vector3(targetX, targetY, targetZ);
  camera.position.lerp(target, inside ? 0.28 : 0.2);
  if (inside) {
    // Koreksi akhir setelah lerp agar kamera tidak keluar dari ruangan.
    const room = buildingAreas.find(b =>
      player.position.x > b.minX && player.position.x < b.maxX &&
      player.position.z > b.minZ && player.position.z < b.maxZ
    );
    camera.position.x = THREE.MathUtils.clamp(camera.position.x, room.minX + 0.85, room.maxX - 0.85);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, room.minZ + 0.85, room.maxZ - 0.85);
  }
  camera.lookAt(player.position.x, player.position.y + 1.75, player.position.z);
}

// ===============================
// NPC MARKERS
// ===============================
function animateNPCs() {
  const t = Date.now() * 0.002;
  const now = performance.now();
  npcList.forEach((npc, i) => {
    npc.userData.marker.position.y = 4.05 + Math.sin(t + i) * 0.13;
    const distance = Math.hypot(player.position.x-npc.position.x, player.position.z-npc.position.z);
    if (gameStarted && !busy && distance < 8.5) {
      npc.rotation.y = THREE.MathUtils.lerp(npc.rotation.y, Math.atan2(player.position.x-npc.position.x, player.position.z-npc.position.z), 0.08);
      if (now - npc.userData.lastGreeting > 16000) {
        npc.userData.lastGreeting = now;
        npc.userData.greetUntil = now + 1700;
        showGameToast(`${npc.userData.name}: "Halo! Selamat datang. Yuk, belajar matematika bersama!"`);
      }
    }
    const waving = now < npc.userData.greetUntil;
    npc.userData.rightArm.rotation.x = waving ? -1.05 + Math.sin(t*8+i)*0.22 : 0.04;
    npc.userData.rightArm.rotation.z = waving ? -0.55 : -0.12;
    npc.userData.leftArm.rotation.x = 0.04;
    npc.userData.leftArm.rotation.z = 0.12;
  });
}


 // ===============================
 // FINISH DAN RESTART
 // ===============================

function finishGame() {
  busy = true;
  answering = false;

  messageEl.style.display = "none";
  interactionEl.classList.add("hidden");

  document.getElementById("finish").classList.remove("hidden");

  document.getElementById("finalScore").innerText =
    "Skor akhir kamu: " + score +
    " | Kamu telah menyelesaikan tantangan!";
}

window.restartGame = function () {
  score = 0;
  questionIndex = 0;
  currentLevelIndex = 0;
  updatePlayerUniform(0);
  busy = false;
  answering = false;
  jumping = false;
  velocityY = 0;

  activeQuestion = null;
  activeNPC = null;

  seatedBench = null;
  player.position.set(0, 0, -28);
  player.rotation.y = Math.PI;

  scoreEl.innerText = "⭐ Skor: 0";
  questionEl.innerText = "Jelajahi sekolah dan temui guru!";


  const levelNameEl = document.getElementById("levelName");
  const missionEl = document.getElementById("mission");

if (levelNameEl) {
  levelNameEl.innerText = levelData[0].name;
}

if (missionEl) {
  missionEl.innerText = levelData[0].mission;
}
  const progressReset = document.getElementById("progressText");
  if (progressReset) progressReset.innerText = `Soal 0/${levelData[0].end - levelData[0].start}`;
  const levelModalReset = document.getElementById("levelModal");
  if (levelModalReset) levelModalReset.classList.add("hidden");

  messageEl.innerText = "";
  messageEl.style.display = "none";

  interactionEl.classList.add("hidden");
  document.getElementById("finish").classList.add("hidden");
};

// ===============================
// ANIMATION
// ===============================
function animatePlayground() {
  const t=performance.now()*0.001;
  for(const item of playgroundAnimations){
    if(item.type==='swing') { const amp=performance.now()<item.boostUntil?0.62:0.34; item.object.rotation.x = Math.sin(t*2.2+item.phase)*amp; }
    if(item.type==='seesaw') { const amp=performance.now()<item.boostUntil?0.32:0.16; item.object.rotation.z = Math.sin(t*1.6+item.phase)*amp; }
  }
}

function animate() {
  requestAnimationFrame(animate);

  movePlayer();
  animatePlayground();
  animateBuildingDoors();
  updateCamera();
  animateNPCs();
  animateStudents();
  if (gameStarted) { updateBuildingHint(); updateActionHint(); }
  renderer.render(scene, camera);
}

camera.position.set(0, 6.2, -15.5);
camera.lookAt(0, 1.75, -28);

animate();

// ===============================
// RESIZE
// ===============================
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Mulai permainan melalui event yang dikirim handler sampul di index.html.
// Handler sampul dipasang sebagai script biasa agar tidak bergantung pada timing modul.
window.addEventListener("math-adventure-start", () => {
  if (gameStarted) return;
  gameStarted = true;
  renderer.domElement.focus();
});

// Pastikan canvas bisa menerima fokus keyboard
renderer.domElement.tabIndex = 0;
renderer.domElement.style.outline = "none";

renderer.domElement.addEventListener("click", () => {
  renderer.domElement.focus();
});
