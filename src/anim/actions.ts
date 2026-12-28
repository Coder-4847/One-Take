/** A one-shot or held move that the fight has started. The fight owns the clock, the animator follows it. */
export interface ActionView {
  /** Changes with every new action, so the same move twice in a row still restarts. */
  id: number;
  clip: string;
  mirror: boolean;
  /** Seconds into the clip. */
  time: number;
  /** Seconds to blend in. */
  fade: number;
}
