'use client';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
export interface Part { position: [number, number, number]; scale: [number, number, number]; color?: string; rotation?: number }
export function InstancedParts({ parts, geometry = 'box', color = '#ffffff', roughness = 0.75, metalness = 0, castShadow = true }: { parts: Part[]; geometry?: 'box' | 'sphere' | 'cylinder' | THREE.BufferGeometry; color?: string; roughness?: number; metalness?: number; castShadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const shape = useMemo(() => typeof geometry !== 'string' ? geometry : geometry === 'sphere' ? new THREE.IcosahedronGeometry(1, 1) : geometry === 'cylinder' ? new THREE.CylinderGeometry(1, 1, 1, 8) : new THREE.BoxGeometry(1, 1, 1), [geometry]);
  useLayoutEffect(() => {
    const mesh = ref.current; if (!mesh) return;
    const dummy = new THREE.Object3D(), c = new THREE.Color();
    parts.forEach((p, i) => { dummy.position.set(...p.position); dummy.scale.set(...p.scale); dummy.rotation.set(0, p.rotation ?? 0, 0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, c.set(p.color ?? color)); });
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; mesh.computeBoundingSphere();
  }, [parts, color, shape]);
  useEffect(() => () => { if (typeof geometry === 'string') shape.dispose(); }, [geometry, shape]);
  return <instancedMesh key={parts.length} ref={ref} args={[shape, undefined, Math.max(1, parts.length)]} count={parts.length} castShadow={castShadow} receiveShadow><meshStandardMaterial vertexColors={!!shape.getAttribute('color')} side={typeof geometry === 'string' ? THREE.FrontSide : THREE.DoubleSide} color="white" roughness={roughness} metalness={metalness} /></instancedMesh>;
}
