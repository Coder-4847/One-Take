/** Camera feel. Edit live with the ` key in game. */
export const CAMERA = {
  distance: 3.5,
  sprintDistance: 4.05,
  /** Height of the point the camera orbits, above the feet. */
  height: 1.42,
  shoulder: 0.42,
  minPitch: -62,
  maxPitch: 48,
  startPitch: -9,

  /** How softly the camera follows, as half-lives in seconds. */
  followHalfLife: 0.045,
  heightHalfLife: 0.11,
  zoomHalfLife: 0.16,

  /** Wall handling: pull in fast, ease back out. */
  probeRadius: 0.2,
  pullInHalfLife: 0.018,
  pushOutHalfLife: 0.22,

  /**
   * In a fight the camera leans toward the opponent and keeps them just off her right shoulder,
   * where she does not hide them. Sides are in degrees to the right of centre.
   */
  fightDistance: 3.35,
  fightShoulder: 0.56,
  fightSide: 24,
  fightSideSlack: 9,
  fightLean: 0.24,
  fightDelay: 0.3,
  fightTurnRate: 4.5,

  /** In Focus: metres behind and beside her, degrees of zoom, and how much slower the view turns. */
  aimDistance: 2.1,
  aimShoulder: 0.62,
  aimZoom: 11,
  aimLook: 0.55,

  /** Degrees of extra field of view at full sprint. */
  sprintFov: 7,

  /** Degrees per pixel of mouse travel at sensitivity 1. */
  mouseSpeed: 0.09,
  /** Degrees per second at full stick. */
  stickYawSpeed: 235,
  stickPitchSpeed: 140,

  /** On a controller, drift behind the runner when the right stick is left alone. */
  autoFollowDelay: 0.7,
  autoFollowRate: 0.95,
};

export type CameraConfig = typeof CAMERA;
