// ai.js — rival drivers. Each follows the centreline with a personal
// lateral offset, brakes for curvature (the hairpin especially), steers
// away from nearby cars, and rubber-bands gently toward the player's pace
// so the whole field stays in the fight for three laps.

import { clamp } from './glmath.js';
import { MAX_SPEED } from './config.js';
import { stepCarPhysics, updateRaceProgress } from './physics.js';

export function createAiDriver(carState, rival, laneOffset) {
  return {
    car: carState,
    name: rival.name,
    skill: rival.skill,
    aggression: rival.aggression,
    laneOffset,
    input: { steer: 0, throttle: 0, brake: 0, drift: false },
    stuckTime: 0,
  };
}

export function stepAiDriver(driver, dt, track, allCars, playerProgress, now) {
  const car = driver.car;
  if (car.finished) {
    driver.input.throttle = 0.4;
    driver.input.brake = 0;
  }
  const located = track.locate(car.x, car.z, car.sampleIndex);
  // Aim at a point ahead on the line; further ahead at speed.
  const lookAhead = 7 + Math.abs(car.speed) * 0.55;
  const targetDistance = located.progress + lookAhead;
  const pose = track.poseAt(targetDistance);
  const desiredX = pose.x + -pose.tz * driver.laneOffset;
  const desiredZ = pose.z + pose.tx * driver.laneOffset;

  // Avoidance: bias the lane away from a car just ahead.
  for (const other of allCars) {
    if (other === car) continue;
    const dx = other.x - car.x, dz = other.z - car.z;
    const ahead = dx * Math.sin(car.heading) + dz * Math.cos(car.heading);
    const side = dx * Math.cos(car.heading) - dz * Math.sin(car.heading);
    if (ahead > 0 && ahead < 9 && Math.abs(side) < 2.6) {
      driver.laneOffset = clamp(driver.laneOffset + (side > 0 ? -1 : 1) * dt * 5 * driver.aggression, -4.4, 4.4);
    }
  }
  driver.laneOffset *= (1 - dt * 0.25);

  const toTargetX = desiredX - car.x;
  const toTargetZ = desiredZ - car.z;
  const targetHeading = Math.atan2(toTargetX, toTargetZ);
  let headingError = targetHeading - car.heading;
  while (headingError > Math.PI) headingError -= Math.PI * 2;
  while (headingError < -Math.PI) headingError += Math.PI * 2;
  driver.input.steer = clamp(headingError * 2.4, -1, 1);

  // Speed plan: curvature caps speed; rubber-band nudges toward the pack.
  const curve = track.curvatureAt(located.index + 6);
  const curveSpeed = MAX_SPEED * clamp(1.12 - curve * 1.5, 0.34, 1);
  let targetSpeed = Math.min(MAX_SPEED * driver.skill, curveSpeed);
  const progressGap = playerProgress - car.totalProgress;
  if (progressGap > 60) targetSpeed *= 1.07; // behind: push a little
  if (progressGap < -60) targetSpeed *= 0.95; // ahead: ease a little
  if (car.offTrack) targetSpeed = Math.min(targetSpeed, 12);

  if (car.speed < targetSpeed - 1) {
    driver.input.throttle = 1;
    driver.input.brake = 0;
  } else if (car.speed > targetSpeed + 2.5) {
    driver.input.throttle = 0;
    driver.input.brake = clamp((car.speed - targetSpeed) / 12, 0.2, 1);
  } else {
    driver.input.throttle = 0.55;
    driver.input.brake = 0;
  }
  // Drift the hairpin when arriving fast and turning hard.
  driver.input.drift = curve > 0.16 && car.speed > 19 && Math.abs(headingError) > 0.3;

  // Recovery if a rival wedges itself against a wall.
  if (Math.abs(car.speed) < 0.5 && driver.input.throttle > 0) {
    driver.stuckTime += dt;
    if (driver.stuckTime > 1.4) {
      driver.input.throttle = 0;
      driver.input.brake = 1; // reverse out
      driver.input.steer = -driver.input.steer;
    }
  } else {
    driver.stuckTime = 0;
  }

  stepCarPhysics(car, driver.input, dt, track);
  updateRaceProgress(car, now);
}
