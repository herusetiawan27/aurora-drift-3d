// audio.js — all sound is generated with WebAudio: an engine hum whose
// pitch and growl follow speed, countdown beeps, a checkpoint chirp and a
// small finish jingle. No audio files. Starts on the first user gesture.

export class RaceAudio {
  constructor() {
    this.context = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
  }

  start() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    this.context = ctx;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 40;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.4;
    this.subOsc = sub;
    this.engineOsc.connect(this.engineFilter);
    sub.connect(subGain);
    subGain.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(ctx.destination);
    this.engineOsc.start();
    sub.start();
  }

  setEngine(speedRatio, drifting) {
    if (!this.context || !this.engineOsc) return;
    const now = this.context.currentTime;
    const rpm = 55 + speedRatio * 165 + (drifting ? 22 : 0);
    this.engineOsc.frequency.setTargetAtTime(rpm, now, 0.06);
    if (this.subOsc) this.subOsc.frequency.setTargetAtTime(rpm * 0.5, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(320 + speedRatio * 900, now, 0.08);
    const volume = this.muted ? 0 : 0.028 + speedRatio * 0.05;
    this.engineGain.gain.setTargetAtTime(volume, now, 0.09);
  }

  beep(final) {
    this.tone(final ? 880 : 440, final ? 0.42 : 0.16, 0.12, 'square');
  }

  chirp() {
    this.tone(1180, 0.09, 0.06, 'sine');
  }

  finishJingle() {
    if (!this.context) return;
    const notes = [523, 659, 784, 1047];
    notes.forEach((freq, i) => {
      setTimeout(() => this.tone(freq, 0.24, 0.1, 'triangle'), i * 130);
    });
  }

  tone(freq, duration, volume, type) {
    if (!this.context || this.muted) return;
    const ctx = this.context;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.engineGain && this.context) {
      this.engineGain.gain.setTargetAtTime(0, this.context.currentTime, 0.03);
    }
    return this.muted;
  }
}
