'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { SimulationManager } from '@/engine/simulation/SimulationManager';
import { lerp } from '@/engine/math';
import { TRAFFIC } from '@/config/simulation';

export function EgoVehicle({ engine }: { engine: SimulationManager }) {
  const group = useRef<THREE.Group>(null), bodyGroup = useRef<THREE.Group>(null);
  const wheels = useRef<(THREE.Group | null)[]>([]), brake = useRef<THREE.MeshStandardMaterial>(null);
  const [model, setModel] = useState<THREE.Group | null>(null);
  useEffect(() => {
    let alive = true, loaded: THREE.Group | undefined;
    new GLTFLoader().load('/models/jev-sedan.glb', gltf => {
      loaded = gltf.scene;
      loaded.traverse(o => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; } });
      if (alive) setModel(loaded); else disposeModel(loaded);
    }, undefined, () => { /* The complete procedural body remains visible if the optional GLB cannot load. */ });
    return () => { alive = false; if (loaded) disposeModel(loaded); };
  }, []);
  useFrame(() => {
    if (!group.current) return;
    const s = engine.physics.state, p = engine.physics.previous, a = engine.running ? engine.alpha : 1;
    group.current.position.set(lerp(p.x, s.x, a), lerp(p.y, s.y, a) - 0.43, -lerp(p.s, s.s, a)); group.current.rotation.y = -lerp(p.heading, s.heading, a);
    if (bodyGroup.current) { bodyGroup.current.rotation.x = THREE.MathUtils.damp(bodyGroup.current.rotation.x, -s.acceleration * 0.006, 5, 1 / 60); bodyGroup.current.rotation.z = THREE.MathUtils.damp(bodyGroup.current.rotation.z, s.yawRate * s.speed * 0.008, 5, 1 / 60); }
    wheels.current.forEach((w, i) => { if (w) { w.rotation.y = i < 2 ? -s.steer : 0; const tire = w.children[0]; if (tire) tire.rotation.x = -s.wheelSpin; } });
    if (brake.current) brake.current.emissiveIntensity = s.brake > 0.08 ? 3 : 0.25;
  });
  return <group ref={group}>
    <group ref={bodyGroup}>{model ? <primitive object={model} /> : <group>
      <mesh position={[0, 0.53, 0]} castShadow><boxGeometry args={[1.82, 0.6, 4.5]} /><meshStandardMaterial color="#81dac3" metalness={0.45} roughness={0.3} /></mesh>
      <mesh position={[0, 1.01, 0.1]} castShadow><boxGeometry args={[1.55, 0.65, 2.25]} /><meshStandardMaterial color="#314b50" metalness={0.45} roughness={0.22} /></mesh>
    </group>}</group>
    {[-1, 1].flatMap(side => [-1.28, 1.28].map((z, j) => ({ side, z, front: j === 0 }))).sort((a, b) => Number(b.front) - Number(a.front)).map((w, i) => <group key={i} ref={el => { wheels.current[i] = el; }} position={[w.side * 0.87, 0.03, w.z]}>
      <group><mesh rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.34, 0.34, 0.24, 16]} /><meshStandardMaterial color="#202b2d" roughness={0.95} /></mesh><mesh position={[w.side * 0.135, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.23, 0.23, 0.02, 12]} /><meshStandardMaterial color="#b5c1bf" metalness={0.8} roughness={0.3} /></mesh><mesh position={[w.side * 0.151, 0, 0]}><boxGeometry args={[0.02, 0.4, 0.06]} /><meshStandardMaterial color="#546764" metalness={0.8} /></mesh></group>
    </group>)}
    <mesh position={[0, 0.57, 2.258]}><boxGeometry args={[1.5, 0.055, 0.025]} /><meshStandardMaterial ref={brake} color="#f54735" emissive="#ff3420" emissiveIntensity={0.25} /></mesh>
    <mesh position={[0, 1.42, 0]}><cylinderGeometry args={[0.13, 0.18, 0.13, 16]} /><meshStandardMaterial color="#d0ebe2" metalness={0.7} roughness={0.25} /></mesh>
  </group>;
}
function disposeModel(group: THREE.Group) { group.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const mats = Array.isArray(o.material) ? o.material : [o.material]; mats.forEach(m => m.dispose()); } }); }

export function TrafficVehicles({ engine }: { engine: SimulationManager }) {
  const bodies = useRef<THREE.InstancedMesh>(null), cabins = useRef<THREE.InstancedMesh>(null), roofs = useRef<THREE.InstancedMesh>(null), tires = useRef<THREE.InstancedMesh>(null), hubs = useRef<THREE.InstancedMesh>(null), lights = useRef<THREE.InstancedMesh>(null);
  const temp = useMemo(() => ({ root: new THREE.Matrix4(), local: new THREE.Matrix4(), matrix: new THREE.Matrix4(), pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: new THREE.Vector3(), color: new THREE.Color(), yAxis: new THREE.Vector3(0, 1, 0), wheelQuat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)) }), []);
  useFrame(() => {
    if (!bodies.current || !cabins.current || !roofs.current || !tires.current || !lights.current || !hubs.current) return;
    const set = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, wheel = false) => {
      temp.pos.set(x, y, z); temp.scale.set(sx, sy, sz); temp.local.compose(temp.pos, wheel ? temp.wheelQuat : new THREE.Quaternion(), temp.scale); temp.matrix.multiplyMatrices(temp.root, temp.local); mesh.setMatrixAt(i, temp.matrix);
    };
    const vehicles = engine.traffic.vehicles;
    vehicles.forEach((v, i) => {
      temp.root.compose(temp.pos.set(v.x, 0, -v.s), temp.quat.setFromAxisAngle(temp.yAxis, -v.heading), temp.scale.set(1, 1, 1));
      const large = v.kind === 'bus' || v.kind === 'truck', h = large ? 2.7 : v.kind === 'suv' ? 1.35 : 1.05;
      set(bodies.current!, i, 0, large ? 1.6 : 0.8, 0, v.width, large ? 2.3 : 0.7, v.length); bodies.current!.setColorAt(i, temp.color.set(v.color));
      set(cabins.current!, i, 0, large ? 2.5 : h + 0.22, large ? -0.2 : 0.1, v.width * 0.87, large ? 0.65 : 0.65, v.length * (large ? 0.92 : 0.53));
      set(roofs.current!, i, 0, large ? 2.94 : h + 0.57, 0.13, v.width * 0.84, 0.08, v.length * (large ? 0.94 : 0.4)); roofs.current!.setColorAt(i, temp.color.set(v.color));
      for (let j = 0; j < 4; j++) {
        const side = j % 2 ? 1 : -1, z = j < 2 ? -v.length * 0.31 : v.length * 0.31, radius = large ? 0.47 : 0.34;
        set(tires.current!, i * 4 + j, side * v.width * 0.48, radius, z, radius, 0.25, radius, true);
        set(hubs.current!, i * 4 + j, side * (v.width * 0.48 + 0.13), radius, z, radius * 0.6, 0.025, radius * 0.6, true);
      }
      for (let j = 0; j < 2; j++) { set(lights.current!, i * 2 + j, (j ? 1 : -1) * v.width * 0.34, large ? 0.9 : 0.9, v.length / 2 + 0.015, v.width * 0.22, 0.13, 0.04); lights.current!.setColorAt(i * 2 + j, temp.color.set(v.acceleration < -0.6 ? '#ff2812' : '#862e24')); }
    });
    for (const [ref, multiplier] of [[bodies, 1], [cabins, 1], [roofs, 1], [tires, 4], [hubs, 4], [lights, 2]] as const) { const mesh = ref.current!; mesh.count = vehicles.length * multiplier; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
  });
  return <group>
    <instancedMesh ref={bodies} args={[undefined, undefined, TRAFFIC.maxVehicles]} frustumCulled={false} castShadow receiveShadow><boxGeometry /><meshStandardMaterial metalness={0.35} roughness={0.35} /></instancedMesh>
    <instancedMesh ref={cabins} args={[undefined, undefined, TRAFFIC.maxVehicles]} frustumCulled={false}><boxGeometry /><meshStandardMaterial color="#314850" metalness={0.5} roughness={0.22} /></instancedMesh>
    <instancedMesh ref={roofs} args={[undefined, undefined, TRAFFIC.maxVehicles]} frustumCulled={false} castShadow><boxGeometry /><meshStandardMaterial metalness={0.35} roughness={0.3} /></instancedMesh>
    <instancedMesh ref={tires} args={[undefined, undefined, TRAFFIC.maxVehicles * 4]} frustumCulled={false}><cylinderGeometry args={[1, 1, 1, 10]} /><meshStandardMaterial color="#263033" roughness={0.95} /></instancedMesh>
    <instancedMesh ref={hubs} args={[undefined, undefined, TRAFFIC.maxVehicles * 4]} frustumCulled={false}><cylinderGeometry args={[1, 1, 1, 8]} /><meshStandardMaterial color="#a5afae" metalness={0.65} roughness={0.3} /></instancedMesh>
    <instancedMesh ref={lights} args={[undefined, undefined, TRAFFIC.maxVehicles * 2]} frustumCulled={false}><boxGeometry /><meshStandardMaterial emissive="#f92716" emissiveIntensity={0.35} /></instancedMesh>
  </group>;
}
