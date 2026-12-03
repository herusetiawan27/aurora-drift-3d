// hud.js — the DOM overlay: title screen, countdown, lap / position /
// speed readouts, lap times, warnings, pause veil and finish standings.
// Everything is plain DOM so text stays crisp over the WebGL canvas.

import { formatRaceTime } from './physics.js';
import { TOTAL_LAPS } from './config.js';

export class Hud {
  constructor(root) {
    this.el = {
      title: root.querySelector('#hud-title'),
      countdown: root.querySelector('#hud-countdown'),
      lap: root.querySelector('#hud-lap'),
      pos: root.querySelector('#hud-pos'),
      speed: root.querySelector('#hud-speed'),
      times: root.querySelector('#hud-times'),
      raceTime: root.querySelector('#hud-racetime'),
      warn: root.querySelector('#hud-warn'),
      message: root.querySelector('#hud-message'),
      finish: root.querySelector('#hud-finish'),
      standings: root.querySelector('#hud-standings'),
      pause: root.querySelector('#hud-pause'),
      mute: root.querySelector('#hud-mute'),
      raceHud: root.querySelector('#hud-race'),
    };
  }

  showTitle() {
    this.el.title.style.display = 'flex';
    this.el.finish.style.display = 'none';
    this.el.raceHud.style.display = 'none';
  }

  hideTitle() {
    this.el.title.style.display = 'none';
    this.el.raceHud.style.display = 'block';
  }

  setCountdown(text) {
    this.el.countdown.textContent = text;
    this.el.countdown.style.display = text ? 'block' : 'none';
  }

  flashMessage(text, ms) {
    this.el.message.textContent = text;
    this.el.message.style.display = 'block';
    clearTimeout(this.messageTimer);
    this.messageTimer = setTimeout(() => {
      this.el.message.style.display = 'none';
    }, ms || 1600);
  }

  updateRace(player, position, raceSeconds) {
    this.el.lap.textContent = `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`;
    this.el.pos.textContent = `POS ${position}/6`;
    const kmh = Math.round(Math.abs(player.speed) * 3.6);
    this.el.speed.innerHTML = `${kmh}<span class="unit"> km/h</span>`;
    this.el.times.innerHTML =
      `LAST ${formatRaceTime(player.lastLapTime)}<br>BEST ${formatRaceTime(player.bestLapTime)}`;
    this.el.raceTime.textContent = formatRaceTime(raceSeconds);
    const showWarn = player.offTrack && Math.abs(player.speed) > 1;
    this.el.warn.style.display = showWarn ? 'block' : 'none';
  }

  setPaused(paused) {
    this.el.pause.style.display = paused ? 'flex' : 'none';
  }

  setMuted(muted) {
    this.el.mute.textContent = muted ? 'SOUND OFF (M)' : '';
  }

  showFinish(standings, playerBest) {
    this.el.finish.style.display = 'flex';
    this.el.raceHud.style.display = 'none';
    const rows = standings.map((entry, i) => {
      const time = entry.finished ? formatRaceTime(entry.finishTime) : 'DNF';
      const cls = entry.isPlayer ? ' class="you"' : '';
      return `<tr${cls}><td>${i + 1}</td><td>${entry.name}</td><td>${time}</td></tr>`;
    }).join('');
    this.el.standings.innerHTML =
      `<table><tr><th>#</th><th>DRIVER</th><th>TIME</th></tr>${rows}</table>` +
      `<p class="best">YOUR BEST LAP ${formatRaceTime(playerBest)}</p>` +
      `<p class="again">Press R or tap START to race again</p>`;
  }
}
