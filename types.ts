
export enum Direction {
  NONE,
  UP,
  DOWN,
  LEFT,
  RIGHT,
}

export enum EntityType {
  PLAYER,
  MONSTER_NOBBIN, // Can't dig
  MONSTER_HOBBIN, // Can dig
  BAG,
  EMERALD,
  FIREBALL,
  BONUS
}

export interface Position {
  x: number;
  y: number;
}

export interface Entity {
  id: number;
  type: EntityType;
  pos: Position;
  dir: Direction;
  nextDir: Direction;
  facing: Direction; // Added to track visual orientation (Left/Right)
  // Added IDLE state which is used for Bags before they fall
  state: 'ALIVE' | 'DYING' | 'DEAD' | 'WOBBLING' | 'FALLING' | 'IDLE';
  stateTimer: number;
  targetPos?: Position; // For smooth movement animation
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export interface LevelData {
  map: string[]; // ASCII representation
  monsterInterval: number;
  monsterSpeed: number;
  maxMonsters: number;
}
