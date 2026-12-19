'use client';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { seededRandom } from '@/engine/math';
import { laneX, roadCenter, roadHeading } from '@/engine/world/RoadNetwork';
import { ROAD } from '@/config/simulation';
import { InstancedParts, type Part } from './InstancedParts';

function makeRibbon(start: number, end: number, inner: number, outer: number, height: number) {
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let s = start; s <= end; s += 4) {
    positions.push(roadCenter(s) + inner, height, -s, roadCenter(s) + outer, height, -s);
    uvs.push(0, s / 10, 1, s / 10);
    const i = positions.length / 3 - 2;
    if (i >= 2) indices.push(i - 2, i - 1, i, i - 1, i + 1, i);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(indices); g.computeVertexNormals(); return g;
}
function Surface({ start, end, inner, outer, y, color, texture }: { start: number; end: number; inner: number; outer: number; y: number; color: string; texture?: THREE.Texture }) {
  const geometry = useMemo(() => makeRibbon(start, end, inner, outer, y), [start, end, inner, outer, y]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} receiveShadow><meshStandardMaterial color={color} map={texture} roughness={0.95} side={THREE.DoubleSide} /></mesh>;
}
function Sign({ position, text, color = '#275b51', width = 5 }: { position: [number, number, number]; text: string; color?: string; width?: number }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d')!; ctx.fillStyle = color; ctx.fillRect(0, 0, 512, 128); ctx.strokeStyle = '#ffffff70'; ctx.lineWidth = 4; ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#fff'; ctx.font = '600 38px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 256, 64);
    const result = new THREE.CanvasTexture(canvas); result.colorSpace = THREE.SRGBColorSpace; return result;
  }, [text, color]);
  useEffect(() => () => texture.dispose(), [texture]);
  return <mesh position={position}><boxGeometry args={[width, width / 4, 0.08]} /><meshStandardMaterial map={texture} roughness={0.7} /></mesh>;
}
export default function CityEnvironment({ chunk }: { chunk: number }) {
  const start = chunk * 100 - 140, end = chunk * 100 + 540;
  const asphalt = useMemo(() => {
    const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
    const ctx = canvas.getContext('2d')!, data = ctx.createImageData(128, 128), random = seededRandom(81);
    for (let i = 0; i < data.data.length; i += 4) { const c = 170 + random() * 45; data.data[i] = c; data.data[i + 1] = c; data.data[i + 2] = c; data.data[i + 3] = 255; } ctx.putImageData(data, 0, 0);
    const tex = new THREE.CanvasTexture(canvas); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(4, 3); tex.colorSpace = THREE.SRGBColorSpace; return tex;
  }, []);
  useEffect(() => () => asphalt.dispose(), [asphalt]);
  const parts = useMemo(() => {
    const buildings: Part[] = [], windows: Part[] = [], darkGlass: Part[] = [], trims: Part[] = [], trees: Part[] = [], trunks: Part[] = [], markings: Part[] = [], poles: Part[] = [], lamps: Part[] = [], crossRoads: Part[] = [], parked: Part[] = [];
    const facades = ['#c4bdad', '#d0cabe', '#a8b8b6', '#b7aca0', '#dad3c2', '#a2adb0'];
    for (let block = Math.floor(start / 42); block <= Math.ceil(end / 42); block++) {
      const rand = seededRandom(block * 93 + 1672);
      const s = block * 42;
      const intersection = Math.abs(((s - ROAD.firstSignal + 160) % 320 + 320) % 320 - 160) < 20;
      for (const side of [-1, 1]) {
        const center = roadCenter(s), streetX = center + side * 6.9;
        for (let n = 0; n < 2; n++) {
          const bs = s + n * 19, width = 9 + rand() * 7, depth = 12 + rand() * 6, h = 10 + Math.pow(rand(), 1.6) * 49;
          const x = roadCenter(bs) + side * (16 + width / 2), z = -bs;
          if (!intersection) {
            buildings.push({ position: [x, h / 2, z], scale: [width, h, depth], color: facades[Math.floor(rand() * facades.length)] });
            buildings.push({ position: [x + side * 2, h + 1, z], scale: [width * 0.48, 2, depth * 0.55], color: '#8c9594' });
            trims.push({ position: [x, h, z], scale: [width + 0.4, 0.3, depth + 0.4], color: '#e0ddd4' });
            const glass = h > 30;
            for (let floor = 3.7; floor < h - 1; floor += glass ? 2.7 : 3.1) {
              for (let col = -depth / 2 + 1.5; col < depth / 2 - 0.7; col += 2.6) {
                (glass ? darkGlass : windows).push({ position: [x - side * (width / 2 + 0.025), floor, z + col], scale: [0.07, glass ? 2.2 : 1.6, glass ? 2.35 : 1.4], color: glass ? (floor % 5 < 2.5 ? '#688f9e' : '#5a7d8c') : '#546a70' });
              }
              if (glass) trims.push({ position: [x - side * (width / 2 + 0.06), floor + 1.2, z], scale: [0.16, 0.15, depth], color: '#c1cac8' });
              for (let col = -width / 2 + 1.4; col < width / 2 - 0.8; col += 2.6) windows.push({ position: [x + col, floor, z + depth / 2 + 0.025], scale: [1.5, 1.6, 0.06], color: '#647d85' });
            }
            darkGlass.push({ position: [x - side * (width / 2 + 0.04), 1.7, z], scale: [0.1, 2.7, depth - 1], color: '#32464c' });
            trims.push({ position: [x - side * (width / 2 + 0.6), 3.3, z], scale: [1.5, 0.25, depth], color: n === 0 ? '#356a60' : '#b98966' });
          }
        }
        if (!intersection) for (const offset of [-12, 5, 18]) {
          trunks.push({ position: [streetX + side * 3.4, 1.7, -(s + offset)], scale: [0.16, 3.4, 0.16], color: '#6e6553' });
          trees.push({ position: [streetX + side * 3.4, 4.4, -(s + offset)], scale: [1.8, 2.5, 1.8], color: ['#5e7953', '#6f875c', '#7e9564'][Math.floor(rand() * 3)] });
          trims.push({ position: [streetX + side * 3.4, 0.35, -(s + offset)], scale: [2.4, 0.65, 2.4], color: '#acb1a5' });
        }
        poles.push({ position: [streetX, 4.4, -s], scale: [0.12, 8.8, 0.12], color: '#626c6a' });
        poles.push({ position: [streetX - side * 1.2, 8.7, -s], scale: [2.5, 0.12, 0.12], color: '#626c6a' });
        lamps.push({ position: [streetX - side * 2.3, 8.6, -s], scale: [0.7, 0.12, 0.35], color: '#e0ded2' });
        if (!intersection && block % 2 === 0) parked.push({ position: [streetX + side * 5.7, 0.8, -s + 8], scale: [1.9, 1.1, 4.3], color: '#858e8b' });
      }
    }
    for (let s = Math.ceil(start / 8) * 8; s < end; s += 8) {
      const nearJunction = Math.abs(((s - ROAD.firstSignal + 160) % 320 + 320) % 320 - 160) < 10;
      if (!nearJunction) for (const offset of [-ROAD.laneWidth / 2, ROAD.laneWidth / 2]) markings.push({ position: [roadCenter(s) + offset, 0.025, -s], scale: [0.1, 0.012, 3.8], color: '#dddcd2', rotation: -roadHeading(s) });
    }
    for (let i = Math.floor((start - ROAD.firstSignal) / 320); i < Math.ceil((end - ROAD.firstSignal) / 320); i++) {
      const s = ROAD.firstSignal + i * 320;
      crossRoads.push({ position: [roadCenter(s), 0.009, -s], scale: [170, 0.012, 15], color: '#626b6b' });
      for (const shift of [-10, 10]) for (let x = -5.3; x < 5.5; x += 1.25) markings.push({ position: [roadCenter(s) + x, 0.03, -(s + shift)], scale: [0.65, 0.012, 3], color: '#e2dfd5' });
      markings.push({ position: [roadCenter(s - 14), 0.03, -(s - 14)], scale: [11.2, 0.012, 0.25], color: '#eee9dc' });
    }
    return { buildings, windows, darkGlass, trims, trees, trunks, markings, poles, lamps, crossRoads, parked };
  }, [start, end]);
  const half = ROAD.lanes * ROAD.laneWidth / 2;
  return <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.025, -(start + end) / 2]} receiveShadow><planeGeometry args={[2000, 2000]} /><meshStandardMaterial color="#b5b5a3" roughness={1} /></mesh>
    <Surface start={start} end={end} inner={-half - 1.1} outer={half + 1.1} y={0.012} color="#525d61" texture={asphalt} />
    {[-1, 1].map(side => <group key={side}>
      <Surface start={start} end={end} inner={side * (half + 1.1)} outer={side * (half + 9.5)} y={0.12} color="#c5c5b7" />
      <Surface start={start} end={end} inner={side * (half + 0.65)} outer={side * (half + 0.76)} y={0.025} color="#e1d9a9" />
      <Surface start={start} end={end} inner={side * (half + 1.1)} outer={side * (half + 1.3)} y={0.22} color="#e1dfcf" />
    </group>)}
    <InstancedParts parts={parts.crossRoads} castShadow={false} /><InstancedParts parts={parts.buildings} /><InstancedParts parts={parts.windows} roughness={0.35} metalness={0.35} castShadow={false} />
    <InstancedParts parts={parts.darkGlass} roughness={0.26} metalness={0.45} castShadow={false} /><InstancedParts parts={parts.trims} />
    <InstancedParts parts={parts.trunks} geometry="cylinder" /><InstancedParts parts={parts.trees} geometry="sphere" />
    <InstancedParts parts={parts.markings} castShadow={false} /><InstancedParts parts={parts.poles} /><InstancedParts parts={parts.lamps} /><InstancedParts parts={parts.parked} />
    <Sign position={[roadCenter(chunk * 100 + 82) + 13, 5.8, -(chunk * 100 + 82)]} text="NORTH DISTRICT" color="#48645c" width={6} />
    <Sign position={[roadCenter(chunk * 100 + 28) - 18, 4.6, -(chunk * 100 + 28)]} text="STUDIO / 26" color="#ae9471" width={7} />
    <Sign position={[laneX(2, chunk * 100 + 140) + 3.5, 3.2, -(chunk * 100 + 140)]} text="60" color="#485f59" width={1.8} />
  </group>;
}
