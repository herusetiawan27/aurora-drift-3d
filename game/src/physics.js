// physics.js — arcade car physics on the track plane and race progress
// tracking. Steering tightens with speed, the handbrake drops rear grip so
// the car yaws and slides, deep snow off the ribbon drags hard, and laps
// only count when the four sector gates are passed in order.

import { clamp, lerpAngle } from './glmath.js';
import { MAX_SPEED, REVERSE_MAX, TOTAL_LAPS, TRACK_HALF_WIDTH } from './config.js';

export function createCarState(x, z, heading) {
  return {
    x, z, heading,
    visualHeading: heading,
    speed: 0,
    slide: 0, // lateral slide velocity while drifting
    driftAmount: 0,
    offTrack: false,
    sampleIndex: 0,
    progress: 0,
    prevWrapped: null,
    totalProgress: 0,
    lap: 1,
    nextSector: 1,
    armedLap: false,
    trackLength: 0,
    lapStartTime: 0,
    lastLapTime: 0,
    bestLapTime: 0,
    finished: false,
    finishTime: 0,
    raceTime: 0,
  };
}

export function stepCarPhysics(car, input, dt, track) {
  const located = track.locate(car.x, car.z, car.sampleIndex);
  car.sampleIndex = located.index;
  car.progress = located.progress;
  car.offTrack = Math.abs(located.lateral) > TRACK_HALF_WIDTH + 0.6;

  // Longitudinal: engine, brakes, drag. Snow is deep and slow.
  const accel = car.offTrack ? 9 : 17;
  const topSpeed = car.offTrack ? 13 : MAX_SPEED;
  if (input.throttle > 0) {
    car.speed += accel * input.throttle * dt * (1 - Math.max(car.speed, 0) / (topSpeed * 1.25));
  } else if (input.brake > 0) {
    if (car.speed > 0.6) car.speed -= 34 * input.brake * dt;
    else car.speed = Math.max(car.speed - 9 * input.brake * dt, -REVERSE_MAX);
  }
  const drag = car.offTrack ? 0.55 : 0.12;
  car.speed -= car.speed * drag * dt;
  if (!input.throttle && !input.brake) car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), 2.2 * dt);
  car.speed = clamp(car.speed, -REVERSE_MAX, topSpeed + 4);

  // Steering: less lock at speed, more while drifting.
  const speedFactor = clamp(Math.abs(car.speed) / 14, 0, 1);
  const steerPower = lerpAngle(0, 1, 1) * (1.55 - 0.85 * clamp(Math.abs(car.speed) / MAX_SPEED, 0, 1));
  const drifting = input.drift && Math.abs(car.speed) > 7;
  const targetDrift = drifting ? 1 : 0;
  car.driftAmount += (targetDrift - car.driftAmount) * Math.min(1, dt * (drifting ? 7 : 4.5));
  const yawRate = input.steer * steerPower * speedFactor * (car.speed < 0 ? -1 : 1) * (1 + car.driftAmount * 0.55);
  car.heading += yawRate * dt;

  // Velocity splits into forward and slide; grip bleeds the slide away.
  const forwardX = Math.sin(car.heading), forwardZ = Math.cos(car.heading);
  const rightX = forwardZ, rightZ = -forwardX;
  const grip = car.offTrack ? 3.2 : (drifting ? 1.1 : 6.5);
  if (drifting) car.slide += input.steer * car.speed * 0.42 * dt * 3.2;
  car.slide -= car.slide * Math.min(1, grip * dt) * (drifting ? 0.4 : 1);
  car.slide = clamp(car.slide, -16, 16);

  car.x += (forwardX * car.speed + rightX * car.slide) * dt;
  car.z += (forwardZ * car.speed + rightZ * car.slide) * dt;

  // The visual body lags the velocity while drifting: that is the slide look.
  const velocityHeading = Math.atan2(forwardX * car.speed + rightX * car.slide, forwardZ * car.speed + rightZ * car.slide);
  car.visualHeading = Math.abs(car.speed) + Math.abs(car.slide) > 1
    ? lerpAngle(car.visualHeading, car.driftAmount > 0.25 ? car.heading : velocityHeading, Math.min(1, dt * 10))
    : car.heading;

  resolveBarrierCollision(car, track, located.lateral);
  return located;
}

// Soft push-back from the barrier line, with a speed penalty for scraping.
function resolveBarrierCollision(car, track, lateral) {
  const limit = TRACK_HALF_WIDTH + 2.0;
  if (Math.abs(lateral) <= limit) return;
  const s = track.samples[car.sampleIndex];
  const side = Math.sign(lateral);
  const targetLateral = side * limit;
  car.x = s.x + (-s.tz) * targetLateral;
  car.z = s.z + s.tx * targetLateral;
  car.speed *= 0.72;
  car.slide *= -0.25;
}

// Lap and sector bookkeeping. Sectors must be hit in order 1,2,3 then the
// start line, so cutting a corner can never fake a lap.
export function updateRaceProgress(car, now) {
  const lapLength = car.trackLength;
  const wrapped = ((car.progress % lapLength) + lapLength) % lapLength;
  const sectorSize = lapLength / 4;
  const sectorIndex = Math.floor(wrapped / sectorSize) % 4;
  if (sectorIndex === car.nextSector) {
    car.nextSector = (car.nextSector + 1) % 4;
    if (sectorIndex === 0 && car.armedLap) {
      completeLap(car, now);
    }
    if (sectorIndex === 0) car.armedLap = true;
  }
  // Ranking distance is signed and unwrapped: integrate the per-frame
  // change in wrapped progress (correcting the start-line wrap) onto the
  // placed starting value. Grid cars start a few metres behind the line,
  // so their total begins negative and only passes zero when they actually
  // cross — wrapping it to lapLength - x would rank a not-yet-started car
  // ahead of cars already racing. Sector/lap logic above uses `wrapped`
  // directly and is unaffected.
  if (car.prevWrapped === null) {
    car.prevWrapped = wrapped;
  } else {
    let delta = wrapped - car.prevWrapped;
    if (delta < -lapLength / 2) delta += lapLength;
    else if (delta > lapLength / 2) delta -= lapLength;
    car.totalProgress += delta;
    car.prevWrapped = wrapped;
  }
  car.raceProgress = car.totalProgress;
}

function completeLap(car, now) {
  const lapTime = now - car.lapStartTime;
  car.lastLapTime = lapTime;
  if (car.bestLapTime === 0 || lapTime < car.bestLapTime) car.bestLapTime = lapTime;
  car.lapStartTime = now;
  car.lap += 1;
  if (car.lap > TOTAL_LAPS && !car.finished) {
    car.finished = true;
    car.finishTime = now;
  }
}

// Simple circle collision between two cars: push apart, trade a little speed.
export function resolveCarCollision(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const distSq = dx * dx + dz * dz;
  const minDist = 3.4;
  if (distSq >= minDist * minDist || distSq === 0) return false;
  const dist = Math.sqrt(distSq);
  const push = (minDist - dist) / 2;
  const nx = dx / dist, nz = dz / dist;
  a.x -= nx * push; a.z -= nz * push;
  b.x += nx * push; b.z += nz * push;
  const relative = (a.speed - b.speed);
  a.speed -= relative * 0.18;
  b.speed += relative * 0.18;
  a.slide += -nx * 1.2;
  b.slide += nx * 1.2;
  return true;
}

export function formatRaceTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const secs = seconds - minutes * 60;
  return `${minutes}:${secs.toFixed(3).padStart(6, '0')}`;
}
