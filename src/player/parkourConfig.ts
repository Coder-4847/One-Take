/** Every number behind parkour. Edit live with the ` key in game. Metres, seconds and metres per second. */
export const PARKOUR = {
  /** Obstacles from step height up to this are vaulted, or mounted when they are deeper than `vaultDepth`. */
  vaultHeight: 1.3,
  vaultDepth: 1.35,
  /** Ledges up to this are climbed from a jump, and up to `runUpHeight` with two steps up the wall. */
  climbHeight: 2.8,
  runUpHeight: 4.1,
  /** Pressing jump this many seconds before the obstacle still counts. */
  early: 0.3,

  slideSpeed: 9.2,
  /** Speed lost per second in a slide. */
  slideDrag: 5.2,
  slideMin: 0.42,

  wallRunSpeed: 7.4,
  wallRunLift: 3.5,
  wallRunGravity: 6.6,
  wallRunTime: 1.25,
  /** Off the wall, up, and along it. */
  wallJumpOut: 6.2,
  wallJumpUp: 7.3,
  wallJumpAlong: 5.6,

  zipStart: 5.5,
  zipPull: 13,
  zipSpeed: 13.5,

  /** Falls faster than this become a roll when she is moving. */
  rollFrom: 8.8,
  rollSpeed: 6.6,

  /** Seconds between two moves that still count as one run, and what each link adds to her sprint. */
  linkTime: 1.7,
  linkSpeed: 0.03,
  linkMax: 6,
};
