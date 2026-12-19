import { PHYSICS as P } from '@/config/simulation';
import { clamp, lerp } from '@/engine/math';
export interface DynamicsInput { speed: number; lateral: number; yawRate: number; steering: number; throttle: number; brake: number }
export function vehicleForces(i: DynamicsInput) {
  const speed = Math.max(0, i.speed), normal = P.mass * 9.81;
  const resistance = 0.5 * P.airDensity * P.dragArea * speed * speed + (speed > 0.04 ? P.rollingResistance * normal : 0);
  let longitudinal = clamp(i.throttle, 0, 1) * P.mass * P.maxAcceleration - clamp(i.brake, 0, 1) * P.mass * P.emergencyBrake - resistance;
  longitudinal = clamp(longitudinal, -P.grip * normal, P.grip * normal);
  const availableGrip = Math.sqrt(Math.max(0, (P.grip * normal) ** 2 - longitudinal ** 2));
  const frontLimit = availableGrip * P.rearAxle / P.wheelbase, rearLimit = availableGrip * P.frontAxle / P.wheelbase;
  const frontSlip = i.steering - Math.atan2(i.lateral + P.frontAxle * i.yawRate, Math.max(speed, 2.5));
  const rearSlip = -Math.atan2(i.lateral - P.rearAxle * i.yawRate, Math.max(speed, 2.5));
  const front = frontLimit * Math.tanh(P.cornerStiffnessFront * frontSlip / Math.max(1, frontLimit));
  const rear = rearLimit * Math.tanh(P.cornerStiffnessRear * rearSlip / Math.max(1, rearLimit));
  const blend = clamp((speed - 1) / 3, 0, 1);
  const inertia = P.mass * (P.length ** 2 + P.width ** 2) / 12;
  const desiredYaw = speed * Math.tan(i.steering) / P.wheelbase;
  const lowSpeedTorque = clamp((desiredYaw - i.yawRate) * inertia / 0.22, -5000, 5000);
  const lateral = lerp(clamp(-i.lateral * P.mass / 0.12, -availableGrip, availableGrip), front + rear, blend);
  const torque = lerp(lowSpeedTorque, P.frontAxle * front - P.rearAxle * rear, blend);
  return { longitudinal, lateral, torque, inertia };
}
