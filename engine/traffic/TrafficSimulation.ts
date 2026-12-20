import { DENSITY_CONFIG, ROAD, TRAFFIC, type Density } from '@/config/simulation';
import { clamp, lerp, seededRandom, smooth5 } from '@/engine/math';
import { laneX, roadCenter, roadHeading, signalAt, validLane } from '@/engine/world/RoadNetwork';
import { idmAcceleration, VEHICLE_TYPES } from './IDMController';
import { neighbours, observeLane, trafficParticipants, type Participant } from './LaneChangeController';
import type { EgoState, TrafficVehicle, VehicleKind } from '@/types/simulation';

// Keep the physical barrier until the rear of even the longest vehicle is clear.
export function bottleneckPosition(s: number) { return Math.ceil((s - 155 - 8) / 480) * 480 + 155; }
export class TrafficSimulation {
  vehicles: TrafficVehicle[] = [];
  private random: () => number;
  private nextId = 0;
  private laneTimer = 0;
  private pool: TrafficVehicle[] = [];
  slowdownUntil = -1;
  constructor(public density: Density, public seed: number) { this.random = seededRandom(seed); }
  initialize(ego: EgoState) {
    this.vehicles = []; this.pool = []; this.nextId = 0; this.random = seededRandom(this.seed); this.laneTimer = 0; this.slowdownUntil = -1;
    const cfg = DENSITY_CONFIG[this.density];
    for (let row = 0; this.vehicles.length < cfg.count && row < 30; row++) {
      for (let lane = 0; lane < ROAD.lanes && this.vehicles.length < cfg.count; lane++) {
        const s = ego.s + 28 + row * cfg.spacing + lane * 6;
        if (s < ego.s + TRAFFIC.ahead) this.spawn(lane, s, ego);
      }
    }
  }
  private spawn(lane: number, s: number, ego: EgoState) {
    const r = this.random();
    const kind: VehicleKind = r < 0.1 ? 'bus' : r < 0.2 ? 'truck' : r < 0.42 ? 'suv' : r < 0.72 ? 'sedan' : 'hatchback';
    const p = VEHICLE_TYPES[kind];
    const actors = trafficParticipants(this.vehicles, ego);
    if (actors.some(v => (v.lane === lane || v.targetLane === lane) && Math.abs(v.s - s) < (v.length + p.length) / 2 + 10)) return false;
    if (this.density === 'bottleneck' && lane === 2 && Math.abs(s - bottleneckPosition(s)) < 12) return false;
    const desiredSpeed = p.maxSpeed * (0.8 + this.random() * 0.2);
    const colors = ['#d9d9d1', '#a5b8c0', '#d4a75b', '#515c66', '#a46c5e', '#e5e7e8', '#7c8885'];
    const values: TrafficVehicle = { id: this.nextId++, kind, lane, targetLane: lane, s, x: laneX(lane, s), y: 0.68,
      heading: roadHeading(s), speed: this.density === 'light' ? desiredSpeed * 0.75 : 5 + this.random() * 3,
      acceleration: 0, desiredSpeed, length: p.length, width: p.width, color: colors[Math.floor(this.random() * colors.length)],
      changeStarted: -100, changeFromX: 0, lastChange: -100, wheelSpin: 0 };
    const recycled = this.pool.pop();
    this.vehicles.push(recycled ? Object.assign(recycled, values) : values);
    return true;
  }
  private leader(v: Participant, lane: number, actors: Participant[], time: number) {
    const n = neighbours(v, lane, actors);
    let gap = n.frontGap, speed = n.front?.speed ?? v.speed;
    const add = (distance: number) => { if (distance > -0.5 && (gap === null || distance < gap)) { gap = Math.max(0.1, distance); speed = 0; } };
    const signal = signalAt(v.s, time, v.length);
    if (signal.state === 'red') add(signal.distance);
    if (this.density === 'bottleneck' && lane === 2) add(bottleneckPosition(v.s) - v.s - v.length / 2 - 2);
    if (this.density === 'stop-go' && lane === 1 && time % 28 < 13) {
      const stop = Math.floor((v.s + 20) / 260) * 260 + 125;
      add(stop - v.s - v.length / 2 - 2);
    }
    return { gap, speed };
  }
  update(dt: number, time: number, ego: EgoState) {
    this.laneTimer += dt;
    let actors = trafficParticipants(this.vehicles, ego);
    if (this.laneTimer >= 0.5) {
      this.laneTimer = 0;
      // Sequential reservations make each accepted move visible to the next driver.
      for (const v of this.vehicles) {
        if (v.lane !== v.targetLane || time - v.lastChange < TRAFFIC.laneChangeCooldown || v.speed < 2) continue;
        const p = VEHICLE_TYPES[v.kind], current = this.leader(v, v.lane, actors, time);
        const currentA = idmAcceleration(v.speed, v.desiredSpeed, current.gap, current.speed, p);
        let best = v.lane;
        let gain: number = TRAFFIC.mobilThreshold;
        for (const lane of [v.lane - 1, v.lane + 1]) {
          if (!validLane(lane) || !observeLane(v, lane, actors).safe) continue;
          const lead = this.leader(v, lane, actors, time);
          const n = neighbours(v, lane, actors);
          const newA = idmAcceleration(v.speed, v.desiredSpeed, lead.gap, lead.speed, p);
          let rearCost = 0;
          if (n.rear) {
            const rear = this.vehicles.find(t => t.id === n.rear!.id);
            const rp = rear ? VEHICLE_TYPES[rear.kind] : VEHICLE_TYPES.sedan;
            const rearAfter = idmAcceleration(n.rear.speed, rear?.desiredSpeed ?? ROAD.speedLimit, n.rearGap, v.speed, rp);
            if (rearAfter < -TRAFFIC.maxRearBrake) continue;
            rearCost = Math.max(0, (rear?.acceleration ?? 0) - rearAfter);
          }
          const incentive = newA - currentA - TRAFFIC.politeness * rearCost;
          if (incentive > gain) { gain = incentive; best = lane; }
        }
        if (best !== v.lane) {
          v.targetLane = best; v.changeStarted = time; v.changeFromX = v.x - roadCenter(v.s); v.lastChange = time;
          actors = trafficParticipants(this.vehicles, ego);
        }
      }
    }
    const plans = this.vehicles.map(v => {
      const p = VEHICLE_TYPES[v.kind];
      const a = this.leader(v, v.lane, actors, time), b = this.leader(v, v.targetLane, actors, time);
      const lead = (b.gap ?? Infinity) < (a.gap ?? Infinity) ? b : a;
      const desired = time < this.slowdownUntil && v.s > ego.s + 35 && v.s < ego.s + 95 ? 1.5 : v.desiredSpeed;
      const acceleration = idmAcceleration(v.speed, desired, lead.gap, lead.speed, p);
      const speed = Math.max(0, v.speed + acceleration * dt);
      // Ballistic stopping, followed by a nonpenetration cap against the leader's current rear bumper.
      const ds = Math.min(Math.max(0, (v.speed + speed) * 0.5 * dt), Math.max(0, (lead.gap ?? Infinity) - 0.4));
      return { v, speed: ds < (v.speed + speed) * 0.5 * dt ? 0 : speed, acceleration, ds };
    });
    for (const { v, speed, acceleration, ds } of plans) {
      const oldX = v.x;
      v.s += ds; v.speed = speed; v.acceleration = acceleration; v.wheelSpin += ds / 0.34;
      if (v.lane !== v.targetLane) {
        const t = (time - v.changeStarted) / TRAFFIC.laneChangeDuration;
        v.x = roadCenter(v.s) + lerp(v.changeFromX, laneX(v.targetLane, v.s) - roadCenter(v.s), smooth5(t));
        if (t >= 1) { v.lane = v.targetLane; v.lastChange = time; }
      } else v.x = laneX(v.lane, v.s);
      v.heading = ds > 0.001 ? clamp(Math.atan2(v.x - oldX, ds), -0.4, 0.4) : roadHeading(v.s);
    }
    this.vehicles = this.vehicles.filter(v => {
      const keep = v.s > ego.s - TRAFFIC.behind && v.s < ego.s + TRAFFIC.ahead + 90;
      if (!keep && this.pool.length < TRAFFIC.maxVehicles) this.pool.push(v);
      return keep;
    });
    const target = Math.min(TRAFFIC.maxVehicles, DENSITY_CONFIG[this.density].count);
    for (let i = 0; i < 3 && this.vehicles.length < target; i++) {
      const lane = Math.floor(this.random() * ROAD.lanes);
      const frontMost = Math.max(ego.s + 160, ...this.vehicles.filter(v => v.targetLane === lane).map(v => v.s));
      const s = Math.min(ego.s + TRAFFIC.ahead - 5, frontMost + DENSITY_CONFIG[this.density].spacing);
      this.spawn(lane, s, ego);
    }
  }
}
