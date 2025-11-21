import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Direction, Entity, EntityType, Particle, Position } from '../types';
import { 
  TILE_SIZE, 
  GRID_WIDTH, 
  GRID_HEIGHT, 
  COLORS, 
  LEVELS,
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  DIGGER_SONG,
  DIGGER_SONG_TEMPO
} from '../constants';

// Sound synthesis
const AudioContextClass = (window.AudioContext || (window as any).webkitAudioContext);
const audioCtx = new AudioContextClass();

const playSound = (type: 'move' | 'eat' | 'die' | 'bag' | 'shoot' | 'bonus') => {
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);

  const now = audioCtx.currentTime;
  
  if (type === 'move') {
    osc.type = 'square';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(50, now + 0.05);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.05);
    osc.start(now);
    osc.stop(now + 0.05);
  } else if (type === 'eat') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, now);
    gain.gain.setValueAtTime(0.05, now);
    osc.start(now);
    osc.stop(now + 0.05);
  } else if (type === 'die') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.linearRampToValueAtTime(50, now + 0.5);
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.linearRampToValueAtTime(0, now + 0.5);
    osc.start(now);
    osc.stop(now + 0.5);
  } else if (type === 'bag') {
    osc.type = 'square';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.linearRampToValueAtTime(600, now + 0.2);
    gain.gain.setValueAtTime(0.2, now);
    osc.start(now);
    osc.stop(now + 0.2);
  } else if (type === 'shoot') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.exponentialRampToValueAtTime(100, now + 0.2);
    gain.gain.setValueAtTime(0.2, now);
    osc.start(now);
    osc.stop(now + 0.2);
  } else if (type === 'bonus') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1000, now);
    osc.frequency.setValueAtTime(1500, now + 0.1);
    gain.gain.setValueAtTime(0.2, now);
    osc.start(now);
    osc.stop(now + 0.3);
  }
};

export const DiggerGame: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  // Game State Refs (Mutable for performance in game loop)
  const scoreRef = useRef(0);
  const livesRef = useRef(3);
  const levelRef = useRef(0);
  const gridRef = useRef<boolean[][]>([]); // true = dirt, false = tunnel
  const entitiesRef = useRef<Entity[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const lastTimeRef = useRef(0);
  const requestIdRef = useRef<number>(0);
  const inputRef = useRef<{ dir: Direction, shoot: boolean }>({ dir: Direction.NONE, shoot: false });
  const gameStatusRef = useRef<'PLAYING' | 'GAME_OVER' | 'LEVEL_TRANSITION'>('PLAYING');
  const monsterSpawnTimer = useRef(0);
  const playerDeadTimer = useRef(0);
  const canShootRef = useRef(true);

  // Music State
  const musicNextNoteTime = useRef(0);
  const musicNoteIndex = useRef(0);
  const musicPlayingRef = useRef(false);
  const musicTimerRef = useRef<number | null>(null);

  // UI State
  const [displayScore, setDisplayScore] = useState(0);
  const [displayLives, setDisplayLives] = useState(3);
  const [displayLevel, setDisplayLevel] = useState(1);
  const [isGameOver, setIsGameOver] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);

  // Helpers
  const getCenter = (pos: Position) => ({ x: pos.x * TILE_SIZE + TILE_SIZE / 2, y: pos.y * TILE_SIZE + TILE_SIZE / 2 });
  
  const initLevel = (lvlIdx: number) => {
    const levelData = LEVELS[lvlIdx % LEVELS.length];
    const newGrid: boolean[][] = [];
    const newEntities: Entity[] = [];
    
    let playerStart: Position = { x: 0, y: 0 };
    let monsterStart: Position = { x: GRID_WIDTH - 1, y: 0 };

    for (let y = 0; y < GRID_HEIGHT; y++) {
      const row: boolean[] = [];
      const mapRow = levelData.map[y] || "";
      for (let x = 0; x < GRID_WIDTH; x++) {
        const char = mapRow[x] || " ";
        let isDirt = true;
        
        if (char === ' ' || char === 'S' || char === 'M') isDirt = false;
        
        if (char === 'S') playerStart = { x, y };
        if (char === 'M') monsterStart = { x, y }; // Primary spawn
        if (char === 'E') {
          newEntities.push({
            id: Math.random(), type: EntityType.EMERALD, pos: { x, y }, dir: Direction.NONE, nextDir: Direction.NONE, facing: Direction.RIGHT, state: 'ALIVE', stateTimer: 0
          });
        }
        if (char === 'B') {
          newEntities.push({
            id: Math.random(), type: EntityType.BAG, pos: { x, y }, dir: Direction.NONE, nextDir: Direction.NONE, facing: Direction.RIGHT, state: 'IDLE', stateTimer: 0
          });
        }
        
        row.push(isDirt);
      }
      newGrid.push(row);
    }

    gridRef.current = newGrid;
    
    // Add Player
    newEntities.push({
      id: 999,
      type: EntityType.PLAYER,
      pos: { ...playerStart },
      targetPos: { ...playerStart },
      dir: Direction.NONE,
      nextDir: Direction.NONE,
      facing: Direction.RIGHT,
      state: 'ALIVE',
      stateTimer: 0
    });

    entitiesRef.current = newEntities;
    monsterSpawnTimer.current = 0;
    gameStatusRef.current = 'PLAYING';
    canShootRef.current = true;
  };

  const startMusic = () => {
    if (musicPlayingRef.current) return;
    musicPlayingRef.current = true;
    musicNextNoteTime.current = audioCtx.currentTime + 0.1;
    musicNoteIndex.current = 0;
    scheduleMusic();
  };

  const stopMusic = () => {
    musicPlayingRef.current = false;
    if (musicTimerRef.current) {
      clearTimeout(musicTimerRef.current);
      musicTimerRef.current = null;
    }
  };

  const scheduleMusic = () => {
    if (!musicPlayingRef.current) return;

    // Look ahead 0.1s
    const lookahead = 0.1; 
    const scheduleAheadTime = 0.1;

    while (musicNextNoteTime.current < audioCtx.currentTime + scheduleAheadTime) {
      const noteData = DIGGER_SONG[musicNoteIndex.current];
      if (noteData) {
        playMusicNote(noteData[0], musicNextNoteTime.current, noteData[1] * DIGGER_SONG_TEMPO);
        musicNextNoteTime.current += noteData[1] * DIGGER_SONG_TEMPO;
        
        musicNoteIndex.current++;
        if (musicNoteIndex.current >= DIGGER_SONG.length) {
          musicNoteIndex.current = 0;
        }
      }
    }

    musicTimerRef.current = window.setTimeout(scheduleMusic, 25);
  };

  const playMusicNote = (freq: number, time: number, dur: number) => {
    if (freq <= 0) return; // Rest
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'square';
    osc.frequency.value = freq;
    
    // Square wave envelope for that retro chip sound
    gain.gain.setValueAtTime(0.08, time);
    gain.gain.setValueAtTime(0.08, time + dur - 0.02);
    gain.gain.linearRampToValueAtTime(0, time + dur);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.start(time);
    osc.stop(time + dur);
  };

  const resetGame = () => {
    scoreRef.current = 0;
    livesRef.current = 3;
    levelRef.current = 0;
    setDisplayScore(0);
    setDisplayLives(3);
    setDisplayLevel(1);
    setIsGameOver(false);
    initLevel(0);
    if (!requestIdRef.current) {
      requestIdRef.current = requestAnimationFrame(gameLoop);
    }
    // Ensure audio context is running
    if (audioCtx.state === 'suspended') audioCtx.resume();
    startMusic();
  };

  const spawnMonster = () => {
    const levelData = LEVELS[levelRef.current % LEVELS.length];
    const monsters = entitiesRef.current.filter(e => e.type === EntityType.MONSTER_NOBBIN || e.type === EntityType.MONSTER_HOBBIN);
    if (monsters.length >= levelData.maxMonsters) return;

    // Find spawn point (usually top right M)
    let spawnPos = { x: GRID_WIDTH - 1, y: 0 };
    // Check if M exists in map
    const map = levelData.map;
    for(let y=0; y<GRID_HEIGHT; y++) {
      for(let x=0; x<GRID_WIDTH; x++) {
        if (map[y][x] === 'M') spawnPos = { x, y };
      }
    }

    entitiesRef.current.push({
      id: Math.random(),
      type: EntityType.MONSTER_NOBBIN,
      pos: { ...spawnPos },
      targetPos: { ...spawnPos },
      dir: Direction.NONE,
      nextDir: Direction.NONE,
      facing: Direction.LEFT,
      state: 'ALIVE',
      stateTimer: 0
    });
  };

  // --- CORE GAME LOOP ---
  const update = (dt: number) => {
    if (gameStatusRef.current !== 'PLAYING') return;

    const levelData = LEVELS[levelRef.current % LEVELS.length];
    const player = entitiesRef.current.find(e => e.type === EntityType.PLAYER);

    // 1. Spawn Monsters
    monsterSpawnTimer.current += dt;
    if (monsterSpawnTimer.current > levelData.monsterInterval * 16) { // arbitrary scaling
      spawnMonster();
      monsterSpawnTimer.current = 0;
    }

    // 2. Update Entities
    entitiesRef.current.forEach(entity => {
      if (entity.state === 'DEAD') return;

      // --- PLAYER UPDATE ---
      if (entity.type === EntityType.PLAYER) {
        if (entity.state === 'DYING') {
          entity.stateTimer += dt;
          if (entity.stateTimer > 1000) {
            livesRef.current--;
            setDisplayLives(livesRef.current);
            if (livesRef.current <= 0) {
              gameStatusRef.current = 'GAME_OVER';
              setIsGameOver(true);
              stopMusic();
            } else {
              // Respawn logic
              initLevel(levelRef.current); 
            }
          }
          return;
        }

        // Movement Logic - Slower speed for classic feel
        // Reduced speed for Level 1 (index 0) specifically to help new players
        const baseSpeed = 0.004;
        const speedMod = levelRef.current === 0 ? 0.85 : 1.0;
        const speed = baseSpeed * speedMod * dt; 
        
        // Handle Input
        if (inputRef.current.dir !== Direction.NONE) {
          entity.nextDir = inputRef.current.dir;
        }
        
        // Update facing
        if (entity.dir === Direction.LEFT) entity.facing = Direction.LEFT;
        if (entity.dir === Direction.RIGHT) entity.facing = Direction.RIGHT;
        if (entity.dir === Direction.NONE && entity.nextDir === Direction.LEFT) entity.facing = Direction.LEFT;
        if (entity.dir === Direction.NONE && entity.nextDir === Direction.RIGHT) entity.facing = Direction.RIGHT;

        // Check if centered in tile to change direction
        const dx = entity.targetPos!.x - entity.pos.x;
        const dy = entity.targetPos!.y - entity.pos.y;
        const dist = Math.sqrt(dx*dx + dy*dy);

        if (dist <= speed) {
          // Snap to grid
          entity.pos.x = entity.targetPos!.x;
          entity.pos.y = entity.targetPos!.y;
          
          // Apply next direction if valid
          let moveDir = entity.nextDir;
          let nextX = entity.pos.x;
          let nextY = entity.pos.y;

          if (moveDir === Direction.UP) nextY--;
          if (moveDir === Direction.DOWN) nextY++;
          if (moveDir === Direction.LEFT) nextX--;
          if (moveDir === Direction.RIGHT) nextX++;

          // Boundary checks
          if (nextX < 0 || nextX >= GRID_WIDTH || nextY < 0 || nextY >= GRID_HEIGHT) {
            moveDir = Direction.NONE; // Hit wall
          }

          // Bags blocking?
          const bag = entitiesRef.current.find(e => e.type === EntityType.BAG && Math.round(e.pos.x) === nextX && Math.round(e.pos.y) === nextY);
          if (bag) {
            if (bag.state === 'FALLING' || bag.state === 'WOBBLING') {
                // Can't move into wobbling or falling bag
                moveDir = Direction.NONE;
            } else {
                // Can push bag?
                if (moveDir === Direction.LEFT || moveDir === Direction.RIGHT) {
                    // Only push if empty behind bag
                    let behindX = nextX + (moveDir === Direction.RIGHT ? 1 : -1);
                    if (behindX >= 0 && behindX < GRID_WIDTH && !gridRef.current[nextY][behindX]) {
                        // Check if entity blocking push
                        const blockedByEntity = entitiesRef.current.some(e => Math.round(e.pos.x) === behindX && Math.round(e.pos.y) === nextY && e.type !== EntityType.PLAYER);
                        if (!blockedByEntity) {
                            // Push bag
                            bag.pos.x = behindX; // Snap bag (simplified)
                        } else {
                            moveDir = Direction.NONE;
                        }
                    } else {
                        moveDir = Direction.NONE;
                    }
                } else if (moveDir === Direction.UP || moveDir === Direction.DOWN) {
                    moveDir = Direction.NONE; // Can't push vertical
                }
            }
          }

          if (moveDir !== Direction.NONE) {
            entity.dir = moveDir;
            entity.targetPos = { x: nextX, y: nextY };
            
            // Eat Dirt
            if (gridRef.current[nextY][nextX]) {
              gridRef.current[nextY][nextX] = false;
              // playSound('eat'); // Muted eating sound slightly to let music shine, or keep it? Keep it but quieter.
            }
          } else {
             entity.dir = Direction.NONE; // Stop
          }
        } else {
          // Continue moving towards target
          const angle = Math.atan2(dy, dx);
          entity.pos.x += Math.cos(angle) * speed;
          entity.pos.y += Math.sin(angle) * speed;
        }

        // Shooting
        if (inputRef.current.shoot && canShootRef.current) {
          canShootRef.current = false;
          playSound('shoot');
          // Spawn fireball
          let fx = entity.pos.x;
          let fy = entity.pos.y;
          let fdir = entity.dir === Direction.NONE ? entity.facing : entity.dir;
          
          entitiesRef.current.push({
            id: Math.random(),
            type: EntityType.FIREBALL,
            pos: { x: fx, y: fy },
            dir: fdir,
            nextDir: fdir,
            facing: fdir,
            state: 'ALIVE',
            stateTimer: 0
          });

          setTimeout(() => { canShootRef.current = true; }, 3000); // Cooldown
          inputRef.current.shoot = false; // Consume input
        }
      }

      // --- MONSTER UPDATE ---
      if (entity.type === EntityType.MONSTER_NOBBIN || entity.type === EntityType.MONSTER_HOBBIN) {
        const speed = levelData.monsterSpeed * (dt / 16);
        
        // Check collision with player
        if (player && player.state === 'ALIVE') {
            const pdx = player.pos.x - entity.pos.x;
            const pdy = player.pos.y - entity.pos.y;
            if (Math.sqrt(pdx*pdx + pdy*pdy) < 0.5) {
               player.state = 'DYING';
               playSound('die');
            }
        }

        // AI Movement
        const dx = entity.targetPos!.x - entity.pos.x;
        const dy = entity.targetPos!.y - entity.pos.y;
        const dist = Math.sqrt(dx*dx + dy*dy);

        if (dist <= speed) {
            entity.pos.x = entity.targetPos!.x;
            entity.pos.y = entity.targetPos!.y;

            const currentX = Math.round(entity.pos.x);
            const currentY = Math.round(entity.pos.y);
            
            const options: Direction[] = [];
            const dirs = [Direction.UP, Direction.DOWN, Direction.LEFT, Direction.RIGHT];
            
            dirs.forEach(d => {
                if ((d === Direction.UP && entity.dir === Direction.DOWN) || 
                    (d === Direction.DOWN && entity.dir === Direction.UP) ||
                    (d === Direction.LEFT && entity.dir === Direction.RIGHT) ||
                    (d === Direction.RIGHT && entity.dir === Direction.LEFT)) {
                    return;
                }

                let nx = currentX;
                let ny = currentY;
                if (d === Direction.UP) ny--;
                if (d === Direction.DOWN) ny++;
                if (d === Direction.LEFT) nx--;
                if (d === Direction.RIGHT) nx++;

                if (nx >= 0 && nx < GRID_WIDTH && ny >= 0 && ny < GRID_HEIGHT) {
                    const isDirt = gridRef.current[ny][nx];
                    const isBag = entitiesRef.current.some(e => e.type === EntityType.BAG && Math.round(e.pos.x) === nx && Math.round(e.pos.y) === ny);
                    
                    if (!isBag) {
                        if (entity.type === EntityType.MONSTER_HOBBIN || !isDirt) {
                            options.push(d);
                        }
                    }
                }
            });

            if (options.length === 0) {
               if (entity.dir === Direction.UP) options.push(Direction.DOWN);
               else if (entity.dir === Direction.DOWN) options.push(Direction.UP);
               else if (entity.dir === Direction.LEFT) options.push(Direction.RIGHT);
               else if (entity.dir === Direction.RIGHT) options.push(Direction.LEFT);
               else options.push(Direction.LEFT);
            }

            let bestDir = options[0];
            let minDst = 9999;
            
            if (player && player.state === 'ALIVE') {
                options.forEach(opt => {
                    let nx = currentX, ny = currentY;
                    if (opt === Direction.UP) ny--;
                    if (opt === Direction.DOWN) ny++;
                    if (opt === Direction.LEFT) nx--;
                    if (opt === Direction.RIGHT) nx++;
                    
                    const dst = Math.abs(nx - player.pos.x) + Math.abs(ny - player.pos.y);
                    if (dst < minDst) {
                        minDst = dst;
                        bestDir = opt;
                    }
                });
            } else {
                bestDir = options[Math.floor(Math.random() * options.length)];
            }

            entity.dir = bestDir;
            let tx = currentX, ty = currentY;
            if (bestDir === Direction.UP) ty--;
            if (bestDir === Direction.DOWN) ty++;
            if (bestDir === Direction.LEFT) tx--;
            if (bestDir === Direction.RIGHT) tx++;
            
            entity.targetPos = { x: tx, y: ty };
            
            if (entity.type === EntityType.MONSTER_HOBBIN && gridRef.current[ty][tx]) {
                gridRef.current[ty][tx] = false;
            }

        } else {
            const angle = Math.atan2(dy, dx);
            entity.pos.x += Math.cos(angle) * speed;
            entity.pos.y += Math.sin(angle) * speed;
        }

        if (entity.type === EntityType.MONSTER_NOBBIN && Math.random() < 0.0005) {
            entity.type = EntityType.MONSTER_HOBBIN;
        }
      }

      // --- BAG UPDATE ---
      if (entity.type === EntityType.BAG) {
          const x = Math.round(entity.pos.x);
          const y = Math.round(entity.pos.y);
          
          if (entity.state === 'IDLE') {
              // Check if dirt below
              if (y < GRID_HEIGHT - 1 && !gridRef.current[y+1][x]) {
                  entity.state = 'WOBBLING';
                  entity.stateTimer = 0;
              }
          } else if (entity.state === 'WOBBLING') {
              // Check if player is directly below to "hold" the bag
              let isHeld = false;
              if (player && player.state === 'ALIVE') {
                  const px = Math.round(player.pos.x);
                  const py = Math.round(player.pos.y);
                  if (px === x && py === y + 1) {
                      isHeld = true;
                  }
              }

              if (isHeld) {
                  entity.stateTimer = 0; // Reset wobble timer while held
              } else {
                  entity.stateTimer += dt;
              }

              if (entity.stateTimer > 1000) { // 1 sec wobble
                  entity.state = 'FALLING';
                  entity.targetPos = { x, y: GRID_HEIGHT - 1 }; // Aim for bottom
                  playSound('bag');
              }
          } else if (entity.state === 'FALLING') {
              const fallSpeed = 0.01 * dt;
              entity.pos.y += fallSpeed;
              
              // Check collisions while falling
              entitiesRef.current.forEach(other => {
                  if (other === entity) return;
                  if (other.state === 'DEAD') return;
                  const dx = Math.abs(other.pos.x - entity.pos.x);
                  const dy = Math.abs(other.pos.y - entity.pos.y);
                  
                  if (dx < 0.5 && dy < 0.5) {
                      if (other.type === EntityType.PLAYER) {
                          other.state = 'DYING';
                          playSound('die');
                      }
                      if (other.type === EntityType.MONSTER_NOBBIN || other.type === EntityType.MONSTER_HOBBIN) {
                          other.state = 'DEAD';
                          scoreRef.current += 250;
                          playSound('bonus');
                      }
                  }
              });

              // Stop falling
              const cy = Math.ceil(entity.pos.y);
              if (cy >= GRID_HEIGHT || (cy < GRID_HEIGHT && gridRef.current[cy][x]) || (cy < GRID_HEIGHT && entitiesRef.current.some(e => e !== entity && e.type === EntityType.BAG && Math.round(e.pos.x) === x && Math.round(e.pos.y) === cy && e.state !== 'FALLING'))) {
                  // Hit ground/bag
                  entity.pos.y = Math.floor(entity.pos.y);
                  entity.state = 'DEAD'; // Break open
                  scoreRef.current += 500;
                  playSound('bonus');
              }
          }
      }

      // --- FIREBALL UPDATE ---
      if (entity.type === EntityType.FIREBALL) {
          const speed = 0.015 * dt;
          if (entity.dir === Direction.UP) entity.pos.y -= speed;
          if (entity.dir === Direction.DOWN) entity.pos.y += speed;
          if (entity.dir === Direction.LEFT) entity.pos.x -= speed;
          if (entity.dir === Direction.RIGHT) entity.pos.x += speed;

          if (entity.pos.x < 0 || entity.pos.x >= GRID_WIDTH || entity.pos.y < 0 || entity.pos.y >= GRID_HEIGHT) {
              entity.state = 'DEAD';
          }

          entitiesRef.current.forEach(m => {
              if ((m.type === EntityType.MONSTER_NOBBIN || m.type === EntityType.MONSTER_HOBBIN) && m.state !== 'DEAD') {
                   const dist = Math.sqrt((m.pos.x - entity.pos.x)**2 + (m.pos.y - entity.pos.y)**2);
                   if (dist < 0.5) {
                       m.state = 'DEAD';
                       entity.state = 'DEAD';
                       scoreRef.current += 200;
                       playSound('bonus');
                   }
              }
          });
      }

      // --- EMERALD UPDATE ---
      if (entity.type === EntityType.EMERALD) {
          if (player && player.state === 'ALIVE') {
               const dist = Math.sqrt((player.pos.x - entity.pos.x)**2 + (player.pos.y - entity.pos.y)**2);
               if (dist < 0.5) {
                   entity.state = 'DEAD';
                   scoreRef.current += 25;
                   playSound('eat');
               }
          }
      }
    });

    // Cleanup Dead
    entitiesRef.current = entitiesRef.current.filter(e => e.state !== 'DEAD');

    // Check Level Complete
    const emeraldsLeft = entitiesRef.current.filter(e => e.type === EntityType.EMERALD).length;
    const monstersLeft = entitiesRef.current.filter(e => e.type === EntityType.MONSTER_NOBBIN || e.type === EntityType.MONSTER_HOBBIN).length;
    
    if (emeraldsLeft === 0 && monstersLeft === 0) {
        levelRef.current++;
        scoreRef.current += 1000;
        initLevel(levelRef.current);
        setDisplayLevel(levelRef.current + 1);
    }

    if (scoreRef.current !== displayScore) setDisplayScore(scoreRef.current);
  };

  const draw = (ctx: CanvasRenderingContext2D) => {
    // Clear
    ctx.fillStyle = COLORS.BACKGROUND;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Draw Tunnels/Dirt
    for (let y = 0; y < GRID_HEIGHT; y++) {
      for (let x = 0; x < GRID_WIDTH; x++) {
        if (gridRef.current[y][x]) {
          ctx.fillStyle = COLORS.DIRT;
          ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
          // Simple texture for dirt
          ctx.fillStyle = 'rgba(0,0,0,0.15)';
          ctx.fillRect(x * TILE_SIZE + 2, y * TILE_SIZE + 4, 4, 2);
          ctx.fillRect(x * TILE_SIZE + 10, y * TILE_SIZE + 10, 4, 2);
          ctx.fillRect(x * TILE_SIZE + 5, y * TILE_SIZE + 14, 2, 2);
        }
      }
    }

    // Draw Entities
    entitiesRef.current.forEach(entity => {
      const x = entity.pos.x * TILE_SIZE;
      const y = entity.pos.y * TILE_SIZE;

      if (entity.type === EntityType.PLAYER) {
        if (entity.state === 'DYING') {
             ctx.fillStyle = Math.random() > 0.5 ? '#FFF' : '#F00';
             ctx.beginPath();
             ctx.arc(x + TILE_SIZE/2, y + TILE_SIZE/2, TILE_SIZE/1.5, 0, Math.PI * 2);
             ctx.fill();
             return;
        }
        
        // Draw Digger Machine (Small Car Style)
        ctx.save();
        ctx.translate(x + TILE_SIZE/2, y + TILE_SIZE/2);
        
        // Flip if facing left
        if (entity.facing === Direction.LEFT) {
            ctx.scale(-1, 1);
        }
        
        // Reset origin for drawing
        ctx.translate(-TILE_SIZE/2, -TILE_SIZE/2);

        // Body Chassis
        ctx.fillStyle = COLORS.PLAYER; // Yellow
        ctx.fillRect(2, 8, 16, 8); // Main body

        // Cabin / Top
        ctx.fillStyle = '#000'; // Window outline
        ctx.fillRect(10, 4, 6, 4); // Top rear cabin
        ctx.fillStyle = '#FFF'; // Window glass
        ctx.fillRect(11, 5, 2, 2); // Eye/Window

        // Front Scoop/Mouth area
        ctx.fillStyle = '#000';
        ctx.fillRect(18, 10, 2, 4); // Bucket teeth?
        
        // Wheels
        ctx.fillStyle = '#555'; // Dark Grey
        ctx.beginPath();
        ctx.arc(6, 16, 3, 0, Math.PI*2); // Rear wheel
        ctx.arc(14, 16, 3, 0, Math.PI*2); // Front wheel
        ctx.fill();
        
        // Wheel hubs
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(6, 16, 1, 0, Math.PI*2);
        ctx.arc(14, 16, 1, 0, Math.PI*2);
        ctx.fill();

        ctx.restore();

      } else if (entity.type === EntityType.MONSTER_NOBBIN) {
        ctx.fillStyle = COLORS.NOBBIN;
        ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        // Eyes
        ctx.fillStyle = '#FFF';
        ctx.fillRect(x + 4, y + 6, 4, 4);
        ctx.fillRect(x + 12, y + 6, 4, 4);
      } else if (entity.type === EntityType.MONSTER_HOBBIN) {
        ctx.fillStyle = COLORS.HOBBIN;
        ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        ctx.fillStyle = '#F00'; // Angry eyes
        ctx.fillRect(x + 4, y + 6, 4, 4);
        ctx.fillRect(x + 12, y + 6, 4, 4);
      } else if (entity.type === EntityType.BAG) {
        ctx.fillStyle = entity.state === 'WOBBLING' ? (Math.random() > 0.5 ? COLORS.BAG : COLORS.BAG_WOBBLE) : COLORS.BAG;
        
        // Draw Sack Shape
        ctx.beginPath();
        ctx.moveTo(x + 6, y + 2);
        ctx.lineTo(x + 14, y + 2); // Top knot
        ctx.lineTo(x + 18, y + 8); // Shoulder
        ctx.lineTo(x + 18, y + 18); // Bottom right
        ctx.lineTo(x + 2, y + 18); // Bottom left
        ctx.lineTo(x + 2, y + 8); // Shoulder left
        ctx.closePath();
        ctx.fill();

        // Label
        ctx.fillStyle = '#A67C00'; 
        ctx.font = '10px monospace';
        ctx.fillText('$', x + 7, y + 14);

      } else if (entity.type === EntityType.EMERALD) {
        ctx.fillStyle = COLORS.EMERALD;
        // Diamond shape for emerald
        ctx.beginPath();
        ctx.moveTo(x + TILE_SIZE/2, y + 4);
        ctx.lineTo(x + TILE_SIZE - 4, y + TILE_SIZE/2);
        ctx.lineTo(x + TILE_SIZE/2, y + TILE_SIZE - 4);
        ctx.lineTo(x + 4, y + TILE_SIZE/2);
        ctx.closePath();
        ctx.fill();
        // Shine
        ctx.fillStyle = '#AFFFAB';
        ctx.fillRect(x + TILE_SIZE/2 - 2, y + TILE_SIZE/2 - 2, 2, 2);

      } else if (entity.type === EntityType.FIREBALL) {
        ctx.fillStyle = COLORS.FIREBALL;
        ctx.beginPath();
        ctx.arc(x + TILE_SIZE/2, y + TILE_SIZE/2, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  };

  const gameLoop = (time: number) => {
    if (!lastTimeRef.current) lastTimeRef.current = time;
    const dt = time - lastTimeRef.current;
    lastTimeRef.current = time;

    if (!isGameOver) {
        update(dt);
    }
    
    const canvas = canvasRef.current;
    if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) draw(ctx);
    }

    requestIdRef.current = requestAnimationFrame(gameLoop);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowUp') inputRef.current.dir = Direction.UP;
      if (e.code === 'ArrowDown') inputRef.current.dir = Direction.DOWN;
      if (e.code === 'ArrowLeft') inputRef.current.dir = Direction.LEFT;
      if (e.code === 'ArrowRight') inputRef.current.dir = Direction.RIGHT;
      if (e.code === 'Space') inputRef.current.shoot = true;
    };
    
    const handleKeyUp = (e: KeyboardEvent) => {
        if ((e.code === 'ArrowUp' && inputRef.current.dir === Direction.UP) ||
            (e.code === 'ArrowDown' && inputRef.current.dir === Direction.DOWN) ||
            (e.code === 'ArrowLeft' && inputRef.current.dir === Direction.LEFT) ||
            (e.code === 'ArrowRight' && inputRef.current.dir === Direction.RIGHT)) {
            inputRef.current.dir = Direction.NONE;
        }
        if (e.code === 'Space') inputRef.current.shoot = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      if (requestIdRef.current) cancelAnimationFrame(requestIdRef.current);
      stopMusic();
    };
  }, []);

  const handleStart = () => {
    setGameStarted(true);
    resetGame();
  };

  return (
    <div className="relative flex flex-col items-center justify-center min-h-screen bg-stone-900 font-mono">
        <div className="relative p-8 bg-gray-800 rounded-xl shadow-2xl border-4 border-gray-600">
            <div className="flex justify-between w-full mb-4 text-xl text-green-400 font-bold tracking-widest">
                <div>SCORE: {displayScore.toString().padStart(6, '0')}</div>
                <div>LEVEL: {displayLevel}</div>
                <div>LIVES: {displayLives}</div>
            </div>

            <div className="relative overflow-hidden border-4 border-gray-900 rounded bg-black shadow-[0_0_20px_rgba(0,255,0,0.2)]">
                <canvas
                    ref={canvasRef}
                    width={CANVAS_WIDTH}
                    height={CANVAS_HEIGHT}
                    className="block w-[600px] h-[400px]"
                    style={{ imageRendering: 'pixelated' }}
                />
                
                {!gameStarted && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 text-center">
                        <h1 className="text-6xl text-yellow-400 font-bold mb-4 drop-shadow-lg">DIGGER</h1>
                        <p className="text-white text-xl mb-8">ARROW KEYS to Move • SPACE to Fire</p>
                        <button 
                            onClick={handleStart}
                            className="px-8 py-3 bg-green-600 text-white text-2xl font-bold rounded hover:bg-green-500 transition border-2 border-green-400 animate-pulse"
                        >
                            INSERT COIN (CLICK TO START)
                        </button>
                    </div>
                )}

                {isGameOver && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 text-center z-10">
                        <h2 className="text-6xl text-red-500 font-bold mb-4">GAME OVER</h2>
                        <p className="text-white text-2xl mb-6">FINAL SCORE: {displayScore}</p>
                        <button 
                            onClick={resetGame}
                            className="px-6 py-2 bg-blue-600 text-white font-bold rounded hover:bg-blue-500 border-2 border-blue-400"
                        >
                            TRY AGAIN
                        </button>
                    </div>
                )}
            </div>
            
            <div className="mt-4 text-gray-500 text-center text-sm">
                RETRO-DIGGER-X • 2025 • INSERT DISC
            </div>
        </div>
    </div>
  );
};