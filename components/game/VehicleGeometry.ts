import * as THREE from 'three';

type Point = [number, number, number];
type Vertex = [...Point, string];

// Bake the panels and trim into one indexed, vertex-coloured mesh per finish.
// Each row runs across a section; successive rows head towards the rear (+Z).
export class Panels {
  private positions: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];
  private tint = new THREE.Color();

  private vertex([x, y, z, color]: Vertex) {
    const n = this.positions.length / 3;
    this.positions.push(x, y, z);
    this.colors.push(...this.tint.set(color).toArray());
    return n;
  }

  grid(rows: Vertex[][], reverse = false) {
    const stride = rows[0].length;
    rows.forEach((row, j) => row.forEach((point, i) => {
      const n = this.vertex(point);
      if (!i || !j) return;
      const a = n - stride - 1, b = n - stride, c = n - 1;
      if (reverse) this.indices.push(a, b, c, c, b, n);
      else this.indices.push(a, c, b, c, n, b);
    }));
  }

  cap(row: Vertex[], rear: boolean) {
    const [, top, z, color] = row[Math.floor(row.length / 2)];
    const center = this.vertex([0, (top + row[0][1]) / 2, z, color]);
    const ring = row.map(point => this.vertex(point));
    if (rear) ring.reverse();
    ring.forEach((index, i) => this.indices.push(center, index, ring[(i + 1) % ring.length]));
  }

  // A vertical ribbon following a 3D path, useful for wraparound light lenses.
  strip(path: Point[], height: number, color: string, reverse = false) {
    this.grid(path.map(([x, y, z]) => [
      [x, y - height / 2, z, color], [x, y + height / 2, z, color],
    ]), reverse);
  }

  add(shape: THREE.BufferGeometry, color: string) {
    const start = this.positions.length / 3;
    const p = shape.getAttribute('position');
    this.tint.set(color);
    for (let i = 0; i < p.count; i++) {
      this.positions.push(p.getX(i), p.getY(i), p.getZ(i));
      this.colors.push(this.tint.r, this.tint.g, this.tint.b);
    }
    const index = shape.index;
    for (let i = 0; i < (index?.count ?? p.count); i++) {
      this.indices.push(start + (index ? index.getX(i) : i));
    }
    shape.dispose();
  }

  box(color: string, size: Point, position: Point, angle = 0) {
    this.add(new THREE.BoxGeometry(...size).rotateX(angle).translate(...position), color);
  }

  line(color: string, width: number, ...points: Point[]) {
    for (let i = 1; i < points.length; i++) {
      const a = new THREE.Vector3(...points[i - 1]), b = new THREE.Vector3(...points[i]);
      const length = a.distanceTo(b), middle = a.clone().lerp(b, 0.5);
      const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), b.sub(a).normalize());
      this.add(new THREE.BoxGeometry(width, width, length + width * 0.3)
        .applyQuaternion(rotation).translate(middle.x, middle.y, middle.z), color);
    }
  }

  geometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return geometry;
  }
}

// A soft-edged contact patch, also used vertically for the tail-light halo.
// Vertex alpha avoids textures, dynamic lights and postprocessing passes.
export function softPatch(segments = 12) {
  const geometry = new THREE.PlaneGeometry(1, 1, segments, segments);
  const p = geometry.getAttribute('position'), colors = [];
  for (let i = 0; i < p.count; i++) {
    const r = Math.pow((p.getX(i) * 2) ** 4 + (p.getY(i) * 2) ** 4, 0.25);
    colors.push(1, 1, 1, 1 - THREE.MathUtils.smoothstep(r, 0.36, 1));
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  return geometry;
}

const pearl = '#f0faff', ice = '#c1d6e6', carbon = '#101823', graphite = '#273342';
export const axles = [-1.36, 1.36];

function sculptBody(paint: Panels, trim: Panels) {
  // Station: distance along the car, half-width, deck height, sill height.
  const sections = [
    [-2.24, .65, .61, .19], [-2.19, .758, .68, .17], [-2.05, .84, .756, .16],
    [-1.79, .889, .86, .15], [-.92, .88, .94, .15], [-.6, .865, .95, .15],
    [0, .865, .96, .15], [.59, .88, .975, .15], [.92, .906, .987, .15],
    [1.8, .905, 1.004, .15], [2.01, .887, 1.008, .17], [2.15, .832, 1.015, .2],
    [2.22, .744, .96, .235],
  ];
  for (const axle of axles) {
    for (let i = 0; i <= 16; i++) {
      const angle = Math.PI * (i / 16 - .5), z = axle + .4 * Math.sin(angle);
      const width = (axle < 0 ? .889 : .904) + .006 * Math.cos(angle);
      sections.push([z, width, axle < 0 ? .91 + .068 * (z - axle) : 1.005 + .018 * (z - axle), .346 + .404 * Math.cos(angle)]);
    }
  }
  sections.sort(([a], [b]) => a - b);
  const rows = sections.map(([z, w, top, base]) => {
    const half: Vertex[] = [
      [w * .935, base, z, '#829bb4'],
      [w * .988, base + (top - base) * .12, z, ice],
      [w * .998, base + (top - base) * .43, z, '#dae9f5'],
      [w, top - (top - base) * .22, z, '#a8c2db'],
      [w * .993, top - Math.min(.083, (top - base) * .16), z, '#faffff'],
      [w * .964, top - Math.min(.031, (top - base) * .09), z, pearl],
      [w * .902, top + .004, z, '#ffffff'],
      [w * .798, top + .002, z, pearl],
      [w * .64, top - .023, z, '#d3e5f2'],
    ];
    const left = half.map(([x, y, z, c]): Vertex => [-x, y, z, c]);
    return [...left, [0, top, z, pearl] as Vertex, ...half.reverse()];
  });
  paint.grid(rows);
  paint.cap(rows[0], false);
  paint.cap(rows[rows.length - 1], true);
  trim.box(carbon, [1.48, .55, 3.94], [0, .434, .015]);
  for (const side of [-1, 1]) {
    trim.box(carbon, [.18, .085, 1.87], [side * .79, .157, 0]);
    trim.line('#657a91', .022, [side * .88, .19, -.92], [side * .885, .19, .88]);
    for (const axle of axles) {
      const arch = sections.filter(([z]) => Math.abs(z - axle) < .41);
      trim.grid(arch.map(([z, w, , base]) => [
        [side * .68, base, z, carbon], [side * w * .94, base, z, carbon],
      ]), side > 0);
    }
    trim.box(graphite, [.028, .023, .157], [side * .866, .803, .524]);
    trim.line(carbon, .047, [side * .818, .958, -.661], [side * .977, 1.01, -.626]);
    paint.add(new THREE.SphereGeometry(1, 12, 8).scale(.126, .052, .079).translate(side * .961, 1.039, -.646), pearl);
    trim.add(new THREE.SphereGeometry(1, 12, 8).scale(.107, .044, .035).translate(side * .969, 1.032, -.59), graphite);
  }
}

function fastback(paint: Panels, glass: Panels, trim: Panels) {
  // Continuous curved panoramic glass between painted rails. Narrow the
  // backlight at the foot to leave pronounced haunches either side.
  const canopy: [number, number, number, number, number, string][] = [
    // z, crown, glass half-width, outer rail, beltline, sky reflection
    [-1.2, .914, .68, .775, .89, '#18283a'],
    [-1.06, 1.001, .694, .785, .898, '#25394d'],
    [-.66, 1.256, .651, .725, .914, '#43637e'],
    [-.446, 1.38, .61, .684, .919, '#537490'],
    [-.261, 1.43, .588, .667, .92, '#273f56'],
    [.091, 1.446, .583, .669, .929, '#16283b'],
    [.47, 1.42, .583, .671, .94, '#193045'],
    [.675, 1.382, .58, .68, .95, '#354e67'],
    [.988, 1.276, .578, .725, .961, '#4b6986'],
    [1.368, 1.119, .575, .781, .964, '#253a50'],
    [1.576, 1.036, .538, .79, .96, '#142235'],
    [1.702, .982, .505, .8, .964, '#111c29'],
  ];
  const panes = canopy.map(([z, h, w, , , c]) =>
    [-1, -.91, -.63, 0, .63, .91, 1].map((t): Vertex => [w * t, h - t * t * .038, z, Math.abs(t) === 1 ? carbon : c]));
  glass.grid(panes.slice(0, 7));
  glass.grid(panes.slice(7, 11));
  const base = panes[10].map(([x, y, z]): Vertex => [x, y - .008, z + .032, carbon]);
  trim.grid([panes[10], base]);
  paint.grid([base, panes[11]].map(row => row.map(([x, y, z]) => [x, y, z, pearl])));
  paint.grid(panes.slice(6, 8).map(row => row.map(([x, y, z]) => [x, y, z, pearl])));
  for (const side of [-1, 1]) {
    paint.grid(canopy.map(([z, h, w, edge]) => [
      [side * w, h - .038, z, ice], [side * (w + .014), h - .026, z, pearl],
      [side * edge, h - .048, z, pearl], [side * (edge + .014), h - .075, z, ice],
    ]), side < 0);
    const sidePanels = canopy.map(([z, h, , edge, sill]): Vertex[] => [
      [side * (edge + .014), h - .075, z, carbon],
      [side * (edge + .032), h - .114, z, '#334a60'],
      [side * .815, sill, z, '#101f30'],
    ]);
    glass.grid(sidePanels.slice(1, 9), side < 0);
    paint.grid(sidePanels.slice(8).map(row => row.map(([x, y, z]) => [x, y, z, pearl])), side < 0);
    trim.line(carbon, .041, [side * .817, .933, .205], [side * .687, 1.37, .205]);
  }
  trim.line(carbon, .028, [-.562, 1.325, .743], [0, 1.36, .743], [.562, 1.325, .743]);
}

function fascias(trim: Panels, running: Panels, stop: Panels, signal: Panels) {
  // Single mirrored lamp housing with hooked outer blades and a fine bridge.
  for (const side of [-1, 1]) {
    const rear = side < 0, front = !rear;
    trim.strip([[0, .814, 2.224], [side * .48, .812, 2.224], [side * .744, .83, 2.224],
      [side * .843, .832, 2.15], [side * .894, .845, 2.009]], .2, '#11151e', rear);
    running.strip([[0, .834, 2.229], [side * .47, .834, 2.229], [side * .734, .876, 2.229],
      [side * .849, .881, 2.151], [side * .899, .893, 2.009]], .035, '#ff153c', rear);
    stop.strip([[side * .36, .803, 2.231], [side * .47, .803, 2.231], [side * .748, .842, 2.231],
      [side * .85, .85, 2.152], [side * .9, .864, 2.01]], .039, '#ffffff', rear);
    stop.strip([[side * .59, .767, 2.232], [side * .711, .77, 2.232], [side * .755, .843, 2.232]], .032, '#ffffff', rear);
    trim.line('#ccd8df', .019, [side * .075, .802, 2.233], [0, .759, 2.233]);
    trim.line('#ccd8df', .012, [side * .052, .818, 2.233], [0, .787, 2.233]);
    trim.line(graphite, .033, [0, 1.03, 2.15], [side * .519, 1.021, 2.15], [side * .777, 1.039, 2.126]);
    trim.line(carbon, .045, [side * .695, .38, 2.226], [side * .768, .617, 2.205]);
    trim.line('#ba243d', .026, [side * .57, .409, 2.228], [side * .707, .43, 2.228]);
    trim.strip([[0, .274, 2.225], [side * .44, .274, 2.225], [side * .745, .305, 2.225],
      [side * .831, .32, 2.148]], .165, carbon, rear);
    for (const x of [.16, .36, .51]) trim.box(graphite, [.027, .129, .283], [side * x, .206, 2.106], -.14);
    trim.box('#495767', [.182, .077, .052], [side * .622, .284, 2.224]);
    trim.box('#080d14', [.156, .055, .016], [side * .622, .284, 2.244]);
    trim.strip([[side * .32, .524, -2.243], [side * .65, .544, -2.243],
      [side * .77, .61, -2.19], [side * .858, .676, -2.04]], .105, graphite, front);
    running.strip([[side * .334, .544, -2.247], [side * .651, .568, -2.247],
      [side * .776, .633, -2.193], [side * .86, .701, -2.04]], .029, '#d2faff', front);
  }
  trim.box(carbon, [1.28, .208, .038], [0, .308, -2.224]);
  trim.box(carbon, [.487, .154, .024], [0, .561, 2.228]);
  // Inlaid registration mark, drawn geometrically to stay crisp without fonts.
  const ink = '#e2f4ff', z = 2.244;
  trim.line(ink, .012, [-.148, .543, z], [-.131, .523, z], [-.087, .523, z], [-.087, .6, z]);
  trim.line(ink, .012, [.033, .6, z], [-.03, .6, z], [-.03, .523, z], [.033, .523, z]);
  trim.line(ink, .012, [-.03, .563, z], [.024, .563, z]);
  trim.line(ink, .012, [.074, .6, z], [.11, .523, z], [.151, .6, z]);
  stop.box('#ffffff', [.413, .026, .022], [0, 1.367, .753]);
  signal.strip([[.446, .744, 2.236], [.738, .751, 2.236], [.85, .785, 2.157]], .043, '#ffad13');
  signal.strip([[.463, .481, -2.25], [.652, .51, -2.25], [.77, .587, -2.191]], .032, '#ffad13', true);
  signal.box('#ffad13', [.116, .018, .018], [.96, 1.022, -.551]);
}

function wheel() {
  const parts = new Panels();
  const disc = (r: number, depth: number, x: number, color: string) => parts.add(
    new THREE.CylinderGeometry(r, r, depth, 32).rotateZ(Math.PI / 2).translate(x, 0, 0), color);
  disc(.33, .215, 0, '#141921');
  disc(.269, .022, .105, '#080c13');
  disc(.208, .016, .114, '#485564');
  for (const r of [.247, .266]) {
    parts.add(new THREE.TorusGeometry(r, .009, 5, 32).rotateY(Math.PI / 2).translate(.122, 0, 0), '#afbecd');
  }
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * .4;
    for (const offset of [-.17, .17]) {
      parts.line('#a9baca', .023, [.125, .036 * Math.cos(a), .036 * Math.sin(a)],
        [.125, .244 * Math.cos(a + offset), .244 * Math.sin(a + offset)]);
    }
  }
  disc(.062, .034, .124, graphite);
  disc(.03, .012, .141, '#e0ebf1');
  return parts.geometry();
}

export function buildFastback() {
  const paint = new Panels(), trim = new Panels(), glass = new Panels();
  const running = new Panels(), stop = new Panels(), signal = new Panels();
  sculptBody(paint, trim);
  fastback(paint, glass, trim);
  fascias(trim, running, stop, signal);
  return {
    paint: paint.geometry(), trim: trim.geometry(), glass: glass.geometry(), wheel: wheel(),
    running: running.geometry(), stop: stop.geometry(), signal: signal.geometry(), patch: softPatch(),
  };
}
