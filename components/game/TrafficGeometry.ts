import * as THREE from 'three';
import { VEHICLE_TYPES } from '@/engine/traffic/IDMController';
import type { VehicleKind } from '@/types/simulation';
import { Panels, softPatch } from './VehicleGeometry';

const black = '#18212d', glass = '#384c60', white = '#ffffff';

// Cross sections for the hood, cabin and roof. Use flatter, longer rear
// quarters on the SUV and a short, upright backlight on the hatchback.
function passengerCar(p: Panels, kind: VehicleKind, w: number, l: number) {
  const suv = kind === 'suv', sedan = kind === 'sedan';
  const belt = suv ? 1.139 : .996, roof = suv ? 1.832 : 1.54;
  const front = -.218 * l, back = (sedan ? .43 : .72) * l, end = (sedan ? .78 : .957) * l;
  p.box(white, [1.85 * w, belt - .29, 2 * l], [0, (belt + .29) / 2, 0]);
  p.box(black, [1.8 * w, .13, 1.99 * l], [0, .265, 0]);
  p.box('#d9e5ee', [1.91 * w, .19, 1.85 * l], [0, belt - .117, 0]);
  p.grid([
    [-.595 * l, belt, .88], [front, roof - .064, .736],
    [back, roof - .064, .736], [end, belt, .88],
  ].map(([z, y, extent]) => [
    [-.89 * w, belt - .018, z, black], [-extent * w, y, z, glass],
    [extent * w, y, z, glass], [.89 * w, belt - .018, z, black],
  ]));
  p.box(white, [1.536 * w, .085, back - front + .06], [0, roof - .039, (front + back) / 2]);
  for (const side of [-1, 1]) {
    p.line(black, .053, [side * .9 * w, belt, .09], [side * .749 * w, roof - .06, .09]);
    p.line(white, sedan ? .105 : .078, [side * .88 * w, belt, end], [side * .736 * w, roof - .076, back]);
    p.box(black, [.515 * w, .167, .02], [side * .631 * w, .852, l]);
    p.box('#d6f4ff', [.54 * w, .101, .02], [side * .62 * w, .817, -l]);
    p.box(black, [.15, .077, .115], [side * w, belt + .089, -.408 * l]);
  }
}

function commercialVehicle(p: Panels, bus: boolean, w: number, l: number) {
  p.box(black, [w * 1.82, .32, l * 1.976], [0, .536, 0]);
  p.box(white, [w * 1.98, .886, 2 * l], [0, 1.061, 0]);
  if (bus) {
    p.box(glass, [w * 1.974, 1.083, l * 1.993], [0, 2.04, 0]);
    p.box(white, [w * 1.963, .358, l * 1.99], [0, 2.753, 0]);
    p.box('#c5d3dc', [w * 1.28, .104, l * 1.2], [0, 2.97, .3]);
    for (let i = -3; i <= 3; i++) p.box(black, [w * 1.98, 1.071, .067], [0, 2.04, i * l * .286]);
    p.box(black, [w, .239, .025], [0, 2.683, l]);
    p.box('#ffc561', [.65 * w, .068, .024], [0, 2.689, l + .016]);
  } else {
    p.box(glass, [w * 1.86, .81, .515 * l], [0, 1.89, -.738 * l]);
    p.box(white, [w * 1.9, .198, .526 * l], [0, 2.375, -.734 * l]);
    p.box('#e0e8ec', [w * 1.995, 2.191, 1.44 * l], [0, 1.884, .28 * l]);
    p.box('#657585', [.025, 2.154, .029], [0, 1.884, l]);
    for (const side of [-1, 1]) p.box('#84909b', [.04, 2.11, .03], [side * .527 * w, 1.874, l]);
  }
  for (const side of [-1, 1]) {
    p.box(black, [.485 * w, .225, .044], [side * .631 * w, .851, l]);
    p.box('#c6e2f4', [.518 * w, .141, .026], [side * .626 * w, .87, -l]);
  }
}

// One opaque draw per class: the wheel, glass and trim colours are baked
// into the vertices and the paint tint is applied once per instance.
function vehicle(kind: VehicleKind) {
  const p = new Panels(), spec = VEHICLE_TYPES[kind];
  const w = spec.width / 2, l = spec.length / 2;
  const large = kind === 'bus' || kind === 'truck';
  if (large) commercialVehicle(p, kind === 'bus', w, l);
  else passengerCar(p, kind, w, l);
  p.box(black, [.51, .157, .039], [0, .615, l]);
  p.box('#e0eaf4', [.431, .107, .026], [0, .615, l + .017]);
  const r = large ? .47 : kind === 'suv' ? .375 : .34;
  for (const side of [-1, 1]) {
    for (const z of [-.62 * l, .62 * l]) {
      p.add(new THREE.CylinderGeometry(r, r, .249, 12).rotateZ(Math.PI / 2)
        .translate(side * (w - .102), r + .013, z), '#121720');
      p.add(new THREE.CircleGeometry(r * .65, 10).rotateY(side * Math.PI / 2)
        .translate(side * (w + .024), r + .013, z), '#a7b7c7');
    }
  }
  return p.geometry();
}

export const vehicleKinds = Object.keys(VEHICLE_TYPES) as VehicleKind[];

export function buildTraffic() {
  const fleet = Object.fromEntries(vehicleKinds.map(kind => [kind, vehicle(kind)])) as Record<VehicleKind, THREE.BufferGeometry>;
  return {
    ...fleet,
    shadow: softPatch(6).rotateX(-Math.PI / 2),
    lamp: new THREE.PlaneGeometry(.219, .1),
  };
}
