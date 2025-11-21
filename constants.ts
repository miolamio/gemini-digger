
import { LevelData } from './types';

export const TILE_SIZE = 20;
export const GRID_WIDTH = 15;
export const GRID_HEIGHT = 10;

// Original resolution approx 320x200, we scale up logic but keep grid small
export const CANVAS_WIDTH = GRID_WIDTH * TILE_SIZE;
export const CANVAS_HEIGHT = GRID_HEIGHT * TILE_SIZE;

export const COLORS = {
  BACKGROUND: '#000000',
  DIRT: '#DAA520', // Goldenrod (classic dirt look)
  TUNNEL: '#000000',
  PLAYER: '#FFFF00', // Yellow
  NOBBIN: '#FF0000', // Red
  HOBBIN: '#D3D3D3', // Light Gray
  EMERALD: '#00FF00', // Green
  BAG: '#FFD700', // Gold
  BAG_WOBBLE: '#FFA500',
  FIREBALL: '#FFFFFF',
};

export const GAME_SPEED_BASE = 100; 

// Note Frequencies (Hz)
const N = {
  rest: 0,
  g3: 196.00, a3: 220.00, b3: 246.94,
  c4: 261.63, cs4: 277.18, d4: 293.66, e4: 329.63, f4: 349.23, fs4: 369.99, g4: 392.00, gs4: 415.30, a4: 440.00, b4: 493.88,
  c5: 523.25, cs5: 554.37, d5: 587.33, e5: 659.25, f5: 698.46, fs5: 739.99, g5: 783.99, a5: 880.00, b5: 987.77
};

// [Frequency, Duration (1 = 16th note approx)]
export const DIGGER_SONG_TEMPO = 0.11; // Seconds per 16th note (approx 136 BPM)
export const DIGGER_SONG: [number, number][] = [
  // Theme A
  [N.a4, 1], [N.g4, 1], [N.a4, 1], [N.e4, 1], [N.c4, 1], [N.e4, 1], [N.a4, 2],
  [N.a4, 1], [N.g4, 1], [N.a4, 1], [N.e4, 1], [N.c4, 1], [N.e4, 1], [N.a4, 2],
  [N.a4, 1], [N.b4, 1], [N.c5, 1], [N.b4, 1], [N.c5, 1], [N.b4, 1], [N.a4, 1], [N.g4, 1], [N.a4, 2],
  [N.a4, 1], [N.g4, 1], [N.a4, 1], [N.e4, 1], [N.c4, 1], [N.e4, 1], [N.a4, 2],
  
  // Theme B (Higher)
  [N.e5, 1], [N.d5, 1], [N.e5, 1], [N.c5, 1], [N.g4, 1], [N.c5, 1], [N.e5, 2],
  [N.e5, 1], [N.d5, 1], [N.e5, 1], [N.c5, 1], [N.g4, 1], [N.c5, 1], [N.e5, 2],
  [N.e5, 1], [N.f5, 1], [N.g5, 1], [N.f5, 1], [N.g5, 1], [N.f5, 1], [N.e5, 1], [N.d5, 1], [N.e5, 2],
  [N.e5, 1], [N.d5, 1], [N.e5, 1], [N.c5, 1], [N.g4, 1], [N.c5, 1], [N.e5, 2],
];

// ASCII Map Key:
// . = Dirt
// E = Emerald
// B = Gold Bag
// S = Spawn (Player)
// M = Monster Spawn
// ' ' = Empty Tunnel
export const LEVELS: LevelData[] = [
  {
    map: [
      "EEEEEEEEEEEEEEE",
      "E.B.E.E.E.E.B.E",
      "E.E.E.E.E.E.E.E",
      "E.E.B.E.E.B.E.E",
      "E.E.E.E.E.E.E.E",
      "E.E.E.E.E.E.E.E",
      "E.E.E.E.E.E.E.E",
      "E.B.E.E.E.E.B.E",
      "E.E.E.E.E.E.E.E",
      "S.E.E.E.E.E.E.M",
    ],
    monsterInterval: 200,
    monsterSpeed: 0.04,
    maxMonsters: 3,
  },
  {
    map: [
      "EEEEEEE EEEEEEE",
      "E.B.E.E E.E.B.E",
      "E.E.E.E E.E.E.E",
      "       M       ",
      "E.E.E.E E.E.E.E",
      "E.E.B.E E.B.E.E",
      "E.E.E.E E.E.E.E",
      "E.B.E.E E.E.B.E",
      "E.E.E.E E.E.E.E",
      "S.E.E.E E.E.E.E",
    ],
    monsterInterval: 180,
    monsterSpeed: 0.05,
    maxMonsters: 4,
  },
  {
    map: [
      "  M   E E   M  ",
      " B B  E E  B B ",
      " E E  E E  E E ",
      " E E  E E  E E ",
      " B B  E E  B B ",
      " E E  E E  E E ",
      " E E  E E  E E ",
      " B B  E E  B B ",
      " E E  E E  E E ",
      "S     E E     E",
    ],
    monsterInterval: 150,
    monsterSpeed: 0.06,
    maxMonsters: 5,
  }
];
