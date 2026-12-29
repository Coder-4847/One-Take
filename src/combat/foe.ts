import type { Fighter } from './fighter';
import type { Phase, Role } from './take';
import { ThugBrain } from './thug';

/** One opponent: his body, his head, and his place in the group. */
export class Foe {
  readonly brain: ThugBrain;
  role: Role | null = null;
  /** On the stage. The others wait to be used again. */
  present = false;
  /** Runs from her and cannot be fought yet. */
  away = false;
  /** Has noticed her. He keeps to his mark until she comes close. */
  alert = false;
  /** Walks straight through the door before he starts to think. */
  entrance: { angle: number; left: number } | null = null;
  /** There is a wall between him and her. */
  lost = false;
  /** Seconds in a hole or on a roof from which no way leads anywhere, and the nearest place with one. */
  stranded = 0;
  wayOut: { x: number; y: number; z: number } | null = null;
  /** Which way round he last went past furniture. */
  way = 1;
  /** Allowed to attack right now. */
  turn = true;
  /** Seconds since his last turn, and since this one was given to him. */
  waited = 0;
  turnTime = 0;
  /** He used his turn: an attack has begun. */
  used = false;
  /** Where he holds while others attack: metres from her, and which way round he drifts. */
  readonly hold = { range: 3.2, drift: 0 };
  /** Seconds until he may play to the crowd again. */
  taunt = 3;
  /** Outside the picture. */
  unseen = false;
  /** How often a boss has changed, and what he takes up when he stands again. */
  phase = 0;
  next: Phase | null = null;
  /** Vanishes into the fog between his strikes. */
  stalks = false;
  /** People his flying body has already hit. */
  readonly bowled = new Set<Fighter>();

  constructor(readonly fighter: Fighter, random: () => number) {
    this.brain = new ThugBrain(random);
  }

  get living() {
    return this.present && !this.away && this.fighter.state !== 'dead';
  }
  /** Can be fought: up, or about to be. */
  get target() {
    return this.present && !this.away && this.fighter.standing;
  }
}
