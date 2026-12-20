'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimulationManager } from '@/engine/simulation/SimulationManager';
import { laneOffset } from '@/engine/world/RoadNetwork';
import { lerp } from '@/engine/math';
import { PHYSICS, TRAFFIC } from '@/config/simulation';
import { axles, buildFastback } from './VehicleGeometry';
import { buildTraffic, vehicleKinds } from './TrafficGeometry';

const wheelLocations = axles.flatMap(z => [-1, 1].map(side => ({ z, side })));
const batches = [...vehicleKinds, 'shadow', 'lamp'] as const;
const ground = .043;

export function EgoVehicle({ engine }: { engine: SimulationManager }) {
  const car = useMemo(() => buildFastback(), []);
  useEffect(() => () => Object.values(car).forEach(g => g.dispose()), [car]);
  const group = useRef<THREE.Group>(null), body = useRef<THREE.Group>(null);
  const wheels = useRef<(THREE.Mesh | null)[]>([]);
  const brake = useRef<THREE.MeshBasicMaterial>(null), glow = useRef<THREE.MeshBasicMaterial>(null);
  const left = useRef<THREE.Mesh>(null), right = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    if (!group.current || !body.current) return;
    const s = engine.physics.state, p = engine.physics.previous, a = engine.running ? engine.alpha : 1;
    group.current.position.set(lerp(p.x, s.x, a), 0, -lerp(p.s, s.s, a));
    group.current.rotation.y = -lerp(p.heading, s.heading, a);
    body.current.position.y = lerp(p.y, s.y, a) - PHYSICS.suspensionHeight;
    const r = body.current.rotation;
    r.x = THREE.MathUtils.damp(r.x, THREE.MathUtils.clamp(s.acceleration * .003, -.025, .025), 6, dt);
    r.z = THREE.MathUtils.damp(r.z, THREE.MathUtils.clamp(s.yawRate * s.speed * .006, -.04, .04), 6, dt);
    wheels.current.forEach((wheel, i) => {
      if (wheel) wheel.rotation.set(-lerp(p.wheelSpin, s.wheelSpin, a), i < 2 ? -s.steer : 0, 0, 'YXZ');
    });
    const braking = s.brake > .08;
    if (brake.current) brake.current.color.set(braking ? '#ff4c4e' : '#ac0427');
    if (glow.current) glow.current.opacity = braking ? .36 : .14;
    const move = engine.controller.maneuver;
    const signal = move && engine.clock.time % .8 < .42 ? laneOffset(move.targetLane) - move.fromOffset : 0;
    if (left.current) left.current.visible = signal < 0;
    if (right.current) right.current.visible = signal > 0;
  });
  return <group ref={group}>
    <mesh geometry={car.patch} position={[0, ground, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[2.94, 5.87, 1]}>
      <meshBasicMaterial vertexColors color="#06101b" transparent opacity={.81} depthWrite={false} />
    </mesh>
    <group ref={body}>
      <mesh geometry={car.paint} castShadow receiveShadow>
        <meshPhysicalMaterial vertexColors metalness={.19} roughness={.27} clearcoat={.9} clearcoatRoughness={.16} />
      </mesh>
      <mesh geometry={car.glass} castShadow>
        <meshStandardMaterial vertexColors roughness={.14} metalness={.27} />
      </mesh>
      <mesh geometry={car.trim}><meshStandardMaterial vertexColors roughness={.47} metalness={.25} /></mesh>
      <mesh geometry={car.running}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
      <mesh geometry={car.stop}><meshBasicMaterial ref={brake} toneMapped={false} /></mesh>
      <mesh geometry={car.patch} position={[0, .829, 2.261]} scale={[2.08, .389, 1]}>
        <meshBasicMaterial ref={glow} color="#ff0732" transparent vertexColors depthWrite={false}
          blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh ref={left} geometry={car.signal} scale={[-1, 1, 1]}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
      <mesh ref={right} geometry={car.signal}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
    </group>
    {wheelLocations.map(({ side, z }, i) =>
      <mesh key={i} geometry={car.wheel} ref={el => { wheels.current[i] = el; }}
        position={[side * .781, PHYSICS.wheelRadius + .015, z]} scale={[side, 1, 1]} castShadow>
        <meshStandardMaterial vertexColors metalness={.24} roughness={.52} />
      </mesh>)}
  </group>;
}

export function TrafficVehicles({ engine }: { engine: SimulationManager }) {
  const fleet = useMemo(() => buildTraffic(), []);
  useEffect(() => () => Object.values(fleet).forEach(g => g.dispose()), [fleet]);
  const refs = useRef<Partial<Record<keyof typeof fleet, THREE.InstancedMesh | null>>>({});
  const temp = useMemo(() => ({
    root: new THREE.Matrix4(), local: new THREE.Matrix4(), color: new THREE.Color(),
    tail: new THREE.Color('#c0152e'), stop: new THREE.Color('#ff3734'), amber: new THREE.Color('#ffad13'),
  }), []);
  useFrame(() => {
    const meshes = refs.current;
    for (const key of batches) {
      const mesh = meshes[key];
      if (!mesh) return;
      mesh.count = 0;
    }
    const { root, local } = temp;
    for (const v of engine.traffic.vehicles) {
      const body = meshes[v.kind]!, lamp = meshes.lamp!, shadow = meshes.shadow!;
      root.makeRotationY(-v.heading).setPosition(v.x, 0, -v.s);
      body.setMatrixAt(body.count, root);
      body.setColorAt(body.count++, temp.color.set(v.color));
      local.makeScale(v.width * 1.51, 1, v.length * 1.282).setPosition(0, ground, 0).premultiply(root);
      shadow.setMatrixAt(shadow.count++, local);
      const turning = (engine.clock.time - v.changeStarted) % .8 < .42 ? Math.sign(v.targetLane - v.lane) : 0;
      const red = v.acceleration < -.6 || v.speed < .15 ? temp.stop : temp.tail;
      for (let side = -1; side <= 1; side += 2) {
        local.makeScale(v.width, 1, 1).setPosition(side * v.width * .315, .852, v.length / 2 + .029).premultiply(root);
        lamp.setMatrixAt(lamp.count, local);
        lamp.setColorAt(lamp.count++, turning === side ? temp.amber : red);
      }
    }
    for (const key of batches) {
      const mesh = meshes[key]!;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  });
  return <group>
    {vehicleKinds.map(kind => <instancedMesh key={kind} ref={el => { refs.current[kind] = el; }}
      args={[fleet[kind], undefined, TRAFFIC.maxVehicles]} frustumCulled={false} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={.39} metalness={.19} />
    </instancedMesh>)}
    <instancedMesh ref={el => { refs.current.lamp = el; }} args={[fleet.lamp, undefined, TRAFFIC.maxVehicles * 2]} frustumCulled={false}>
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
    <instancedMesh ref={el => { refs.current.shadow = el; }} args={[fleet.shadow, undefined, TRAFFIC.maxVehicles]} frustumCulled={false}>
      <meshBasicMaterial vertexColors color="#070e1a" transparent opacity={.77} depthWrite={false} />
    </instancedMesh>
  </group>;
}
