// shots.js — deterministic scene staging for the screenshots. With
// ?shot=start|play|drift|end&seed=N the game freezes a composed moment
// instead of running a live race, so the maker's screenshots are real
// renders of the game that always show the same scene.

import { TOTAL_LAPS } from './config.js';

// Places a car on the centreline at a travelled distance, facing along it.
export function placeCarAtProgress(car, track, progress, lateral, speed) {
  const pose = track.poseAt(progress);
  car.x = pose.x + -pose.tz * lateral;
  car.z = pose.z + pose.tx * lateral;
  car.heading = Math.atan2(pose.tx, pose.tz);
  car.visualHeading = car.heading;
  car.speed = speed || 0;
  car.slide = 0;
  car.sampleIndex = pose.index;
  car.progress = progress;
  car.totalProgress = progress;
}

export function stageShotScene(name, ctx) {
  const { track, player, drivers, hud } = ctx;
  hud.hideTitle();
  if (name === 'start') {
    ctx.setRaceClock(0);
    hud.updateRace(player, 6, 0);
    hud.setCountdown('3');
    hud.flashMessage('AURORA DRIFT — START LINE', 60000);
    return;
  }
  if (name === 'play') {
    // Mid-race on the east curve: player chasing VOLT and MIRA on lap 2.
    const base = track.length * 0.32;
    placeCarAtProgress(player, track, base, 1.2, 26);
    player.lap = 2;
    player.lastLapTime = 81.42;
    player.bestLapTime = 79.85;
    player.totalProgress = track.length + base;
    placeCarAtProgress(drivers[0].car, track, base + 16, -1.6, 27);
    placeCarAtProgress(drivers[1].car, track, base + 30, 2.0, 27);
    placeCarAtProgress(drivers[2].car, track, base - 14, -2.4, 25);
    placeCarAtProgress(drivers[3].car, track, base - 30, 1.8, 24);
    placeCarAtProgress(drivers[4].car, track, base + 48, 0, 28);
    ctx.setRaceClock(93.6);
    hud.updateRace(player, 3, 93.6);
    return;
  }
  if (name === 'drift') {
    // The north hairpin: find its tightest sample and slide through it.
    let tightest = 0, worst = -1;
    for (let i = 0; i < track.count; i += 4) {
      const c = track.curvatureAt(i);
      if (c > worst) { worst = c; tightest = i; }
    }
    const pose = track.poseAt(track.samples[tightest].distance - 6);
    placeCarAtProgress(player, track, track.samples[tightest].distance - 6, 1.4, 20);
    player.heading = Math.atan2(pose.tx, pose.tz) + 0.92;
    player.visualHeading = player.heading;
    // Camera stays on the track tangent so the slide angle reads clearly.
    ctx.setCameraYaw(Math.atan2(pose.tx, pose.tz));
    player.driftAmount = 1;
    player.slide = 7;
    player.lap = 2;
    player.lastLapTime = 80.1;
    player.bestLapTime = 80.1;
    ctx.setRaceClock(118.2);
    hud.updateRace(player, 4, 118.2);
    hud.flashMessage('DRIFT!', 60000);
    ctx.spawnSpray(player, 46);
    return;
  }
  if (name === 'end') {
    // Player has just crossed the line in second place.
    placeCarAtProgress(player, track, track.length * 0.04, 0.8, 18);
    player.lap = TOTAL_LAPS + 1;
    player.finished = true;
    player.finishTime = 238.47;
    player.bestLapTime = 77.92;
    const times = [231.18, 238.47, 241.03, 244.55, 249.9, 255.31];
    const entries = [
      { name: 'VOLT', finished: true, finishTime: times[0], isPlayer: false },
      { name: 'YOU', finished: true, finishTime: times[1], isPlayer: true },
      { name: 'MIRA', finished: true, finishTime: times[2], isPlayer: false },
      { name: 'KOBALT', finished: true, finishTime: times[3], isPlayer: false },
      { name: 'JUNIPER', finished: true, finishTime: times[4], isPlayer: false },
      { name: 'ONYX', finished: true, finishTime: times[5], isPlayer: false },
    ];
    drivers.forEach((driver, i) => {
      placeCarAtProgress(driver.car, track, track.length * (0.055 + i * 0.011), -2.5 + i * 1.2, 12);
    });
    hud.showFinish(entries, player.bestLapTime);
    return;
  }
}
