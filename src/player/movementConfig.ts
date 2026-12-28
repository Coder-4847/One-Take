/** Every number that decides how movement feels. Edit live with the ` key in game. */
export const MOVEMENT = {
  walkSpeed: 1.9,
  runSpeed: 5.4,
  sprintSpeed: 7.8,
  /** Stepping around an opponent while facing them. */
  strafeSpeed: 3.3,

  /** The most the feet can push, in m/s²: speeding up or cornering, with the stick released, and into a reversal. */
  acceleration: 36,
  deceleration: 36,
  reversal: 48,
  /** From sprint back to run, soft so speed bleeds off. */
  sprintRelease: 11,
  /** The push eases off within the last 1/easing seconds before the goal. */
  easing: 17,
  /** Seconds for the push to build up halfway. Weight, without a delay you can feel. */
  pushHalfLife: 0.014,
  /** Input this far from the current heading, in degrees, plants a foot. */
  pivotAngle: 115,
  /** How eagerly the body turns, and the most it may spin, in radians per second. */
  turnRate: 17,
  maxTurn: 13,

  jumpHeight: 1.25,
  gravityUp: 23,
  gravityDown: 32,
  /** Extra gravity when jump is let go early. */
  jumpCut: 2.4,
  maxFallSpeed: 28,
  airAcceleration: 13,
  coyoteTime: 0.1,
  jumpBuffer: 0.13,

  maxSlope: 48,
  /** Drops smaller than this, such as stairs, are followed instead of becoming a fall. */
  snapDistance: 0.34,

  /** Falls faster than this cost some speed on landing. */
  hardLandingSpeed: 9.5,
  hardLandingTime: 0.2,
  hardLandingFactor: 0.45,
};

export type MovementConfig = typeof MOVEMENT;

export const BODY = { radius: 0.3, height: 1.74 };
