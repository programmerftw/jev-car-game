'use client';
import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { ROAD } from '@/config/simulation';
import { seededRandom } from '@/engine/math';
import { roadCenter, roadHeading } from '@/engine/world/RoadNetwork';
import { InstancedParts, type Part } from './InstancedParts';

const curb = ROAD.laneWidth * ROAD.lanes / 2 + ROAD.shoulder;
const intersection = ROAD.firstSignal + 14;
const junctionDistance = (s: number) => Math.abs(s - intersection - Math.round((s - intersection) / ROAD.signalSpacing) * ROAD.signalSpacing);

function ribbon(start: number, end: number, left: number, right: number, y: number) {
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let s = start; s <= end; s += 4) {
    positions.push(roadCenter(s) + left, y, -s, roadCenter(s) + right, y, -s);
    uvs.push(0, s / 16, 1, s / 16);
    const i = positions.length / 3 - 2;
    if (i >= 2) indices.push(i - 2, i - 1, i, i - 1, i + 1, i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function surfaceMap(water: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!, random = seededRandom(81);
  if (water) {
    ctx.fillStyle = '#479faf';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2800; i++) {
      ctx.fillStyle = random() < 0.58 ? '#15577926' : '#bcffff38';
      ctx.fillRect(random() * 512, random() * 512, 2 + random() * 30, 1 + random() * 1.5);
    }
  } else {
    const data = ctx.createImageData(512, 512);
    for (let i = 0; i < data.data.length; i += 4) {
      const x = ((i / 4) % 512 / 512 - 0.5) * curb * 2;
      const track = Math.cos(x * Math.PI * 4 / ROAD.laneWidth);
      const c = 67 + track * 2.8 + (random() - 0.5) * 25 - Math.max(0, Math.abs(x) - 5.6) * 10;
      data.data.set([c, c + 5, c + 13, 255], i);
    }
    ctx.putImageData(data, 0, 0);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  if (water) map.repeat.set(10, 16);
  return map;
}

// Each palm is a single folded, two-sided canopy with a golden-angle leaf spiral.
function palmGeometry() {
  const vertices: number[] = [], colors: number[] = [], indices: number[] = [];
  for (let leaf = 0; leaf < 17; leaf++) {
    const angle = leaf * 2.4, x = Math.cos(angle), z = Math.sin(angle);
    const length = 3.4 - leaf * 0.085, lift = 0.6 + leaf * 0.11;
    const tint = new THREE.Color(['#528338', '#699333', '#89ad41', '#407846'][leaf % 4]);
    for (let k = 0; k <= 10; k++) {
      const t = k / 10, w = (k % 2 ? 0.5 : 0.34) * Math.sin(Math.PI * t);
      const h = lift * Math.sin(t * 2.4) - (2.3 - leaf * 0.13) * t * t;
      for (const side of [-1, 0, 1]) {
        vertices.push(x * length * t + z * w * side, h - Math.abs(side) * w * 0.65, z * length * t - x * w * side);
        colors.push(tint.r, tint.g, tint.b);
      }
      const i = vertices.length / 3 - 3;
      if (k) indices.push(i - 3, i, i + 1, i - 3, i + 1, i - 2, i - 2, i + 1, i + 2, i - 2, i + 2, i - 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function district(start: number, end: number) {
  const blocks: Part[] = [], glass: Part[] = [], details: Part[] = [], paint: Part[] = [];
  const greenery: Part[] = [], trunks: Part[] = [], palms: Part[] = [], hills: Part[] = [];
  const add = (batch: Part[], x: number, y: number, s: number, w: number, h: number, d: number, color: string, rotation = 0) =>
    batch.push({ position: [x, y, -s], scale: [w, h, d], color, rotation });
  const chalk = '#f5f2de', steel = '#344454';
  const accents = ['#d95a35', '#128676', '#dca334', '#245886'];
  for (let n = Math.floor(start / 20); n <= Math.ceil(end / 20); n++) {
    const s = n * 20 + 6, rand = seededRandom(n * 419 + 738);
    const center = roadCenter(s);
    if (junctionDistance(s) > 17) {
      const width = 13, depth = 16 + rand() * 3, face = center - 13.4 - rand() * 2;
      const floors = 3 + Math.floor(rand() ** 2 * 12);
      const h = 4 + floors * 3, x = face - width / 2;
      const accent = accents[Math.abs(n) % 4];
      const wall = ['#eee2cb', '#cf8b69', '#fbefdc', '#b6cad0'][Math.abs(n) % 4];
      add(blocks, x, h / 2, s, width, h, depth, wall);
      add(blocks, x - 2, h + 1, s, 7, 2, 9, '#9aa3a6');
      add(blocks, x, h, s, width + 1, 0.36, depth + 0.7, chalk);
      add(glass, face, 1.8, s, 0.2, 3.4, depth - 0.4, '#203e50');
      add(blocks, face + 0.8, 3.5, s, 2.2, 0.38, depth - 0.5, accent);
      for (let j = -2; j <= 2; j++) add(details, face + 0.2, 1.8, s + j * 3.8, 0.32, 3.4, 0.32, wall);
      for (let f = 0; f < floors; f++) {
        const y = 5.5 + f * 3, tint = f % 3 === 0 ? '#577f96' : '#709caf';
        add(glass, face, y, s, 0.12, 2.25, depth - 1, tint);
        add(glass, x, y, s - depth / 2, width - 1.3, 2.25, 0.14, tint);
        if (n % 3 !== 0) {
          add(details, face + 0.5, y - 0.9, s, 1.2, 0.32, depth, chalk);
          add(glass, face + 1.02, y - 0.52, s, 0.14, 0.63, depth, '#80abaf');
        }
      }
      for (let j = -2; j <= 2; j++) {
        add(details, face + 0.1, h / 2 + 2, s + j * 3, 0.24, h - 4, 0.28, wall);
        add(details, x + j * 2.4, h / 2 + 2, s - depth / 2 - 0.1, 0.26, h - 4, 0.26, wall);
      }
    }
    // A second skyline across the inlet gives parallax without distant window meshes.
    const height = 14 + rand() ** 2 * 63, farX = 116 + rand() * 36;
    add(details, farX, height / 2, s, 15, height, 18, '#839eaf');
    add(details, farX, height, s, 10, 5, 12, '#abc1cb');
    add(hills, 192, -10, s, 57, 45 + rand() * 48, 63, '#699096');
    add(hills, -93, -12, s, 41, 54 + rand() * 36, 55, '#6a8f88');
    if (junctionDistance(s) < 11) continue;
    const palmX = center + 8.8, palmH = 5.3 + rand() * 2.8, scale = 0.88 + rand() * 0.35;
    add(trunks, palmX, palmH / 2, s, 0.16, palmH, 0.16, '#806046');
    add(palms, palmX, palmH, s, scale, scale, scale, '#ffffff', rand() * 6);
    add(blocks, palmX, 0.36, s, 2, 0.42, 3.2, chalk);
    for (const side of [-1, 1]) add(greenery, palmX, 0.56, s + side * 0.78, 0.88, 0.55, 0.8, '#719838');
    const treeX = center - 9.6;
    add(trunks, treeX, 1.9, s, 0.21, 3.8, 0.21, '#674930');
    for (let k = 0; k < 7; k++) {
      add(greenery, treeX + Math.cos(k) * 1.3, 4 + rand() * 1.8, s + Math.sin(k) * 1.65, 1.7, 2.1, 1.8, ['#639044', '#47783c', '#88a641'][k % 3]);
    }
    const pole = roadCenter(s - 3) - curb - 0.5;
    add(details, pole, 3.75, s - 3, 0.12, 7.5, 0.12, steel);
    add(details, pole + 1.05, 7.5, s - 3, 2.25, 0.12, 0.13, steel);
    add(details, pole + 2.1, 7.46, s - 3, 1, 0.14, 0.35, steel);
    add(details, pole + 2.12, 7.37, s - 3, 0.9, 0.06, 0.31, chalk);
    add(details, pole - 0.52, 5.8, s - 3, 0.92, 2.3, 0.04, n % 2 ? '#e55d31' : '#008f92');
    add(details, pole - 0.52, 5.12, s - 3.03, 0.92, 0.14, 0.05, chalk);
  }
  for (let s = Math.ceil(start / 4) * 4; s < end; s += 4) {
    const center = roadCenter(s), rot = -roadHeading(s);
    const rail = center + 12.7;
    add(details, rail, 0.7, s, 0.09, 1.25, 0.09, steel);
    for (const y of [0.64, 1.28]) add(details, rail, y, s, 0.08, 0.08, 4.04, steel, rot);
    if (junctionDistance(s) < 11) continue;
    for (const side of [-1, 1]) {
      add(details, center + side * curb, 0.11, s, 0.3, 0.22, 4.02, chalk, rot);
      add(paint, center + side * (curb - 0.6), 0.026, s, 0.13, 0.012, 4.02, '#ffcd6b', rot);
      if (s % 8 === 0 && junctionDistance(s) > 16) {
        add(paint, center + side * ROAD.laneWidth / 2, 0.026, s, 0.14, 0.012, 3.6, chalk, rot);
      }
    }
  }
  const first = Math.max(0, Math.ceil((start - 32 - ROAD.firstSignal) / ROAD.signalSpacing));
  for (let line = ROAD.firstSignal + first * ROAD.signalSpacing; line < end; line += ROAD.signalSpacing) {
    const s = line + 14;
    add(paint, roadCenter(s) - 36, 0.167, s, 59.5, 0.026, 15, '#4e5561');
    for (const shift of [-10, 10]) for (let x = -5.3; x < 5.5; x += 1.18) {
      add(paint, roadCenter(s + shift) + x, 0.03, s + shift, 0.62, 0.012, 3, chalk);
    }
    add(paint, roadCenter(line), 0.03, line, 11.5, 0.015, 0.36, chalk);
  }
  return { blocks, glass, details, paint, greenery, trunks, palms, hills };
}

function Bay({ start, end }: { start: number; end: number }) {
  const sails = [];
  for (let n = Math.ceil(start / 74); n * 74 < end; n++) {
    const s = n * 74 + 31;
    sails.push(<group key={n} position={[roadCenter(s) + 36 + Math.abs(n % 3) * 15, -0.5, -s]} rotation-y={0.6 + n}>
      <mesh scale={[1, 1, 3.8]}><cylinderGeometry args={[1, 0.72, 1.6, 8]} /><meshStandardMaterial color="#f6edda" /></mesh>
      <mesh position={[0, 5, 0]}><cylinderGeometry args={[0.055, 0.09, 10, 6]} /><meshStandardMaterial color="#66564e" /></mesh>
      <mesh scale={[0.16, 1, 1]} position={[0, 5.25, 0]}><coneGeometry args={[2.9, 8.1, 4]} /><meshStandardMaterial color={n % 3 ? '#fffbec' : '#ed714e'} /></mesh>
    </group>);
  }
  return sails;
}

export default memo(function CityEnvironment({ chunk }: { chunk: number }) {
  const start = chunk * 100 - 100, end = chunk * 100 + 400;
  const parts = useMemo(() => district(start, end), [start, end]);
  const asphalt = useMemo(() => surfaceMap(false), []), water = useMemo(() => surfaceMap(true), []);
  const crown = useMemo(() => palmGeometry(), []);
  const surfaces = useMemo(() => [
    { mesh: ribbon(start, end, -curb, curb, 0.012), map: asphalt },
    { mesh: ribbon(start, end, -90, -curb, 0.15), color: '#d6cbbc' },
    { mesh: ribbon(start, end, curb, 13, 0.15), color: '#e9dbc3' },
    { mesh: ribbon(start, end, 11, 220, -0.55), map: water },
  ], [start, end, asphalt, water]);
  useEffect(() => () => surfaces.forEach(s => s.mesh.dispose()), [surfaces]);
  useEffect(() => () => { asphalt.dispose(); water.dispose(); crown.dispose(); }, [asphalt, water, crown]);
  return <group>
    {surfaces.map(({ mesh, color, map }, i) => <mesh key={i} geometry={mesh} receiveShadow>
      <meshStandardMaterial color={color} map={map} roughness={map === water ? 0.32 : 0.95} />
    </mesh>)}
    <InstancedParts parts={parts.blocks} />
    <InstancedParts parts={parts.details} castShadow={false} />
    <InstancedParts parts={parts.glass} roughness={0.28} metalness={0.12} castShadow={false} />
    <InstancedParts parts={parts.trunks} geometry="cylinder" />
    <InstancedParts parts={parts.greenery} geometry="sphere" />
    <InstancedParts parts={parts.palms} geometry={crown} />
    <InstancedParts parts={parts.paint} castShadow={false} />
    <InstancedParts parts={parts.hills} geometry="sphere" castShadow={false} />
    <Bay start={start} end={end} />
  </group>;
});
