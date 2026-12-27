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
