/** Every number that decides how movement feels. Edit live with the ` key in game. */
export const MOVEMENT = {
  walkSpeed: 1.9,
  runSpeed: 5.4,
  sprintSpeed: 7.8,
  /** Stepping around an opponent while facing them. */
  strafeSpeed: 3.1,

  /** m/s² toward a higher speed. */
  acceleration: 34,
  /** m/s² when the stick is released. */
  deceleration: 38,
  /** m/s² from sprint back to run, soft so speed bleeds off. */
  sprintRelease: 9,
  /** m/s² while planting to reverse. */
  pivotBrake: 46,
  /** Input this far from the current heading, in degrees, plants a foot instead of arcing. */
  pivotAngle: 125,
  /** How fast the travel direction bends, in degrees per second. */
  turnRateRun: 900,
  turnRateSprint: 430,
  /** Body turn half-life in seconds. */
  facingHalfLife: 0.045,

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
