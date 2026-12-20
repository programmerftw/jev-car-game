'use client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { SimulationManager } from '@/engine/simulation/SimulationManager';
import { roadCenter, signalAt } from '@/engine/world/RoadNetwork';
import { lerp } from '@/engine/math';
import { bottleneckPosition } from '@/engine/traffic/TrafficSimulation';
import CityEnvironment from './CityEnvironment';
import { EgoVehicle, TrafficVehicles } from './Vehicles';
export type CameraMode = 'chase' | 'aerial' | 'hood';

function Skyline() {
  const sky = useRef<THREE.Mesh>(null);
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 8;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, '#2772c6');
    gradient.addColorStop(0.77, '#62b4ed');
    gradient.addColorStop(0.94, '#bfe4f6');
    gradient.addColorStop(1, '#fff3dc');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 8, 512);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(({ camera }) => sky.current?.position.copy(camera.position));
  return <mesh ref={sky} renderOrder={-1}>
    <sphereGeometry args={[500, 32, 32]} />
    <meshBasicMaterial map={texture} side={THREE.BackSide} depthWrite={false} fog={false} toneMapped={false} />
  </mesh>;
}

function Scene({ engine, cameraMode, quality }: { engine: SimulationManager; cameraMode: CameraMode; quality: 'high' | 'low' }) {
  const [chunk, setChunk] = useState(0);
  const light = useRef<THREE.DirectionalLight>(null), signal = useRef<THREE.Group>(null), red = useRef<THREE.MeshStandardMaterial>(null), green = useRef<THREE.MeshStandardMaterial>(null), cones = useRef<THREE.Group>(null);
  const cameraTarget = useMemo(() => new THREE.Vector3(), []), cameraPosition = useMemo(() => new THREE.Vector3(), []);
  const initialized = useRef(false), priorMode = useRef(cameraMode), priorSession = useRef(engine.session);
  const invalidate = useThree(state => state.invalidate);
  const playing = useRef(false);
  useEffect(() => { invalidate(); }, [cameraMode, quality, invalidate]);
  useEffect(() => engine.subscribe(invalidate), [engine, invalidate]);
  // Run before all vehicle meshes, even when React mounts their effects first.
  // At 2× a single stale frame can put the chase camera metres inside the car.
  useFrame(({ camera, size }, delta) => {
    // Only render continuously during playback. A wake-up frame must not
    // advance physics by the time spent paused.
    if (engine.running) {
      engine.advance(playing.current ? delta : 0);
      invalidate();
    }
    playing.current = engine.running;
    const ego = engine.physics.state, currentChunk = Math.floor(ego.s / 100);
    if (currentChunk !== chunk) setChunk(currentChunk);
    const prev = engine.physics.previous, a = engine.running ? engine.alpha : 1;
    const x = lerp(prev.x, ego.x, a), s = lerp(prev.s, ego.s, a), h = lerp(prev.heading, ego.heading, a);
    const dx = Math.sin(h), dz = Math.cos(h);
    const aspect = size.width / Math.max(size.height, 1);
    if (camera instanceof THREE.PerspectiveCamera) {
      // Three.js FOV is vertical, so a tall canvas otherwise crops the road.
      const horizontal = THREE.MathUtils.degToRad(cameraMode === 'aerial' ? 64 : cameraMode === 'hood' ? 72 : 70);
      const vertical = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(horizontal / 2) / aspect));
      const fov = THREE.MathUtils.clamp(vertical, cameraMode === 'aerial' ? 38 : 46, 82);
      if (Math.abs(camera.fov - fov) > 0.15) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }
    if (cameraMode === 'aerial') {
      const lift = Math.max(0, 1.15 - aspect) * 10;
      cameraPosition.set(x + 12 + lift * 0.3, 32 + lift, -s + 20 + lift * 0.4);
      cameraTarget.set(x, 0, -s - 19);
    } else if (cameraMode === 'hood') {
      cameraPosition.set(x + dx * 1.55, 1.5, -s - dz * 1.55);
      cameraTarget.set(x + dx * 50, 0.3, -s - dz * 50);
    } else {
      const narrow = Math.max(0, 1.35 - aspect);
      const distance = 8.4 + narrow * 7.5;
      cameraPosition.set(x - dx * distance, 3.38 + narrow * 1.8, -s + dz * distance);
      cameraTarget.set(x + dx * 16, -0.25 - narrow * 0.4, -s - dz * 16);
    }
    const snap = !initialized.current || priorMode.current !== cameraMode || priorSession.current !== engine.session;
    // Interpolate the same pose as the car. World-space smoothing alone lets
    // the vehicle pull away from its camera at higher simulation speeds.
    if (snap || cameraMode === 'hood') camera.position.copy(cameraPosition);
    else {
      camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraPosition.x, 8, delta);
      camera.position.z = cameraPosition.z;
    }
    camera.lookAt(cameraTarget); initialized.current = true; priorMode.current = cameraMode; priorSession.current = engine.session;
    if (light.current) { light.current.position.set(x + 42, 48, -s - 5); light.current.target.position.set(x, 0, -s - 28); light.current.target.updateMatrixWorld(); }
    const sig = signalAt(s - 38, engine.clock.time);
    if (signal.current) signal.current.position.set(roadCenter(sig.position + 21), 0, -sig.position - 21);
    if (red.current) { red.current.emissiveIntensity = sig.state === 'red' ? 3 : 0; red.current.color.set(sig.state === 'red' ? '#ff493a' : '#402d2b'); }
    if (green.current) { green.current.emissiveIntensity = sig.state === 'green' ? 3 : 0; green.current.color.set(sig.state === 'green' ? '#8be6b1' : '#2c423a'); }
    if (cones.current) { const barrier = bottleneckPosition(s - 18); cones.current.visible = engine.density === 'bottleneck'; cones.current.position.set(roadCenter(barrier) + 3.8, 0, -barrier); }
  }, -1);
  return <>
    <color attach="background" args={['#c5dfea']} /><fog attach="fog" args={['#c5dfea', 55, 290]} />
    <Skyline />
    <hemisphereLight args={['#d2e7ff', '#bba495', 1.9]} />
    <directionalLight ref={light} position={[42, 48, -5]} intensity={3.15} color="#ffedd0" castShadow={quality === 'high'} shadow-mapSize={[2048, 2048]} shadow-camera-left={-45} shadow-camera-right={45} shadow-camera-top={48} shadow-camera-bottom={-48} shadow-camera-near={0.5} shadow-camera-far={155} shadow-bias={-0.0002} shadow-normalBias={0.035} />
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
export default memo(function GameCanvas(props: { engine: SimulationManager; cameraMode: CameraMode; quality: 'high' | 'low' }) {
  return <Canvas aria-label="3D autonomous urban driving simulation" frameloop="demand" shadows={props.quality === 'high'} dpr={props.quality === 'high' ? [1, 1.5] : 1} camera={{ fov: 54, near: 0.1, far: 650, position: [0, 3.38, 8.4] }} gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1 }}><Scene {...props} /></Canvas>;
});
