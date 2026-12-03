// config.js — every tunable constant for AURORA DRIFT 3D in one place.
export const TOTAL_LAPS = 3;
export const SECTORS_PER_LAP = 4;
export const CAR_COUNT = 6;
export const TRACK_HALF_WIDTH = 7;
export const MAX_SPEED = 46; // metres per second, about 165 km/h
export const REVERSE_MAX = 10;

export const PLAYER_LIVERY = { body: [0.95, 0.25, 0.55], accent: [0.15, 0.9, 1.0], name: 'YOU' };

export const RIVALS = [
  { name: 'VOLT', body: [0.2, 0.85, 0.95], accent: [1, 1, 1], skill: 0.97, aggression: 0.7 },
  { name: 'MIRA', body: [1.0, 0.75, 0.15], accent: [0.2, 0.2, 0.25], skill: 0.94, aggression: 0.45 },
  { name: 'KOBALT', body: [0.25, 0.4, 1.0], accent: [1, 0.4, 0.2], skill: 0.92, aggression: 0.6 },
  { name: 'JUNIPER', body: [0.35, 0.9, 0.45], accent: [0.1, 0.15, 0.1], skill: 0.90, aggression: 0.35 },
  { name: 'ONYX', body: [0.55, 0.3, 0.95], accent: [0.9, 0.9, 0.95], skill: 0.88, aggression: 0.55 },
];
