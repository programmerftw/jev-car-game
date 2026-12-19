'use client';
import { Canvas, useFrame } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { SimulationManager } from '@/engine/simulation/SimulationManager';
import { roadCenter, signalAt } from '@/engine/world/RoadNetwork';
import { bottleneckPosition } from '@/engine/traffic/TrafficSimulation';
import CityEnvironment from './CityEnvironment';
import { EgoVehicle, TrafficVehicles } from './Vehicles';
export type CameraMode = 'chase' | 'aerial' | 'hood';
function Scene({ engine, cameraMode, quality }: { engine: SimulationManager; cameraMode: CameraMode; quality: 'high' | 'low' }) {
  const [chunk, setChunk] = useState(0);
  const light = useRef<THREE.DirectionalLight>(null), signal = useRef<THREE.Group>(null), red = useRef<THREE.MeshStandardMaterial>(null), green = useRef<THREE.MeshStandardMaterial>(null), cones = useRef<THREE.Group>(null);
  const cameraTarget = useMemo(() => new THREE.Vector3(), []), cameraPosition = useMemo(() => new THREE.Vector3(), []);
  const initialized = useRef(false), priorMode = useRef(cameraMode), priorSession = useRef(engine.session);
  useFrame(({ camera }, delta) => {
    engine.advance(delta);
    const ego = engine.physics.state, currentChunk = Math.floor(ego.s / 100);
    if (currentChunk !== chunk) setChunk(currentChunk);
    const h = ego.heading;
    if (cameraMode === 'aerial') { cameraPosition.set(ego.x + 15, 36, -ego.s + 24); cameraTarget.set(ego.x, 0, -ego.s - 35); }
    else if (cameraMode === 'hood') { cameraPosition.set(ego.x + Math.sin(h) * 0.6, 1.45, -ego.s - Math.cos(h) * 0.6); cameraTarget.set(ego.x + Math.sin(h) * 50, 1.3, -ego.s - Math.cos(h) * 50); }
    else { cameraPosition.set(ego.x - Math.sin(h) * 15 + 2.6, 7.7, -ego.s + Math.cos(h) * 15); cameraTarget.set(ego.x + Math.sin(h) * 25, 1.8, -ego.s - Math.cos(h) * 25); }
    const snap = !initialized.current || priorMode.current !== cameraMode || priorSession.current !== engine.session;
    if (snap) camera.position.copy(cameraPosition); else camera.position.lerp(cameraPosition, 1 - Math.exp(-delta * 5));
    camera.lookAt(cameraTarget); initialized.current = true; priorMode.current = cameraMode; priorSession.current = engine.session;
    if (light.current) { light.current.position.set(ego.x - 35, 65, -ego.s - 25); light.current.target.position.set(ego.x, 0, -ego.s - 70); light.current.target.updateMatrixWorld(); }
    const sig = signalAt(ego.s, engine.clock.time);
    if (signal.current) signal.current.position.set(roadCenter(sig.position), 0, -sig.position);
    if (red.current) { red.current.emissiveIntensity = sig.state === 'red' ? 3 : 0; red.current.color.set(sig.state === 'red' ? '#ff493a' : '#402d2b'); }
    if (green.current) { green.current.emissiveIntensity = sig.state === 'green' ? 3 : 0; green.current.color.set(sig.state === 'green' ? '#8be6b1' : '#2c423a'); }
    if (cones.current) { const s = bottleneckPosition(ego.s); cones.current.visible = engine.density === 'bottleneck'; cones.current.position.set(roadCenter(s) + 3.8, 0, -s); }
  });
  return <>
    <color attach="background" args={['#c7d5d9']} /><fog attach="fog" args={['#c7d5d9', 100, 410]} />
    <Sky distance={10000} sunPosition={[-35, 40, -30]} turbidity={6} rayleigh={0.65} mieCoefficient={0.008} mieDirectionalG={0.8} />
    <hemisphereLight args={['#d2e7ef', '#9d957f', 2.3]} />
    <directionalLight ref={light} position={[-35, 65, -25]} intensity={3.2} color="#fff0d5" castShadow={quality === 'high'} shadow-mapSize={[2048, 2048]} shadow-camera-left={-70} shadow-camera-right={70} shadow-camera-top={100} shadow-camera-bottom={-70} shadow-camera-near={1} shadow-camera-far={220} shadow-bias={-0.0004} shadow-normalBias={0.06} />
    <CityEnvironment chunk={chunk} /><TrafficVehicles engine={engine} /><EgoVehicle engine={engine} />
    <group ref={signal}>
      <mesh position={[6.5, 4, 0]} castShadow><cylinderGeometry args={[0.09, 0.12, 8, 8]} /><meshStandardMaterial color="#657473" /></mesh>
      <mesh position={[1, 7.6, 0]} castShadow><boxGeometry args={[11, 0.16, 0.16]} /><meshStandardMaterial color="#657473" /></mesh>
      <mesh position={[0, 6.95, 0]}><boxGeometry args={[0.6, 1.7, 0.5]} /><meshStandardMaterial color="#263232" /></mesh>
      <mesh position={[0, 7.48, 0.26]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.18, 0.18, 0.05, 16]} /><meshStandardMaterial ref={red} color="#402d2b" emissive="#ff2916" /></mesh>
      <mesh position={[0, 6.95, 0.26]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.18, 0.18, 0.05, 16]} /><meshStandardMaterial color="#514932" /></mesh>
      <mesh position={[0, 6.42, 0.26]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.18, 0.18, 0.05, 16]} /><meshStandardMaterial ref={green} color="#8be6b1" emissive="#3deb8c" /></mesh>
    </group>
    <group ref={cones}>{[-1.3, -0.65, 0, 0.65, 1.3].map(x => <group key={x} position={[x, 0, 0]}><mesh position={[0, 0.1, 0]}><boxGeometry args={[0.46, 0.2, 0.46]} /><meshStandardMaterial color="#3d403d" /></mesh><mesh position={[0, 0.5, 0]}><coneGeometry args={[0.2, 0.85, 8]} /><meshStandardMaterial color="#e99342" /></mesh><mesh position={[0, 0.52, 0]}><cylinderGeometry args={[0.12, 0.15, 0.14, 8]} /><meshStandardMaterial color="#f3edda" /></mesh></group>)}</group>
  </>;
}
export default function GameCanvas(props: { engine: SimulationManager; cameraMode: CameraMode; quality: 'high' | 'low' }) {
  return <Canvas aria-label="3D autonomous urban driving simulation" shadows={props.quality === 'high'} dpr={props.quality === 'high' ? [1, 1.5] : 1} camera={{ fov: 55, near: 0.1, far: 650, position: [2.6, 7.7, 15] }} gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1 }}><Scene {...props} /></Canvas>;
}
