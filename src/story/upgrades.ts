/** What training changes in a fight. The normal values change nothing. */
export interface Traits {
  /** Added health, and health added to what a knockout gives back. */
  health: number;
  heal: number;
  /** Once in a take a deadly blow leaves her standing with this much health. 0 is never. */
  lastStand: number;
  /** Multiplies how fast balance comes back. */
  balance: number;
  /** Seconds added to the parry window. */
  parry: number;
  /** Added to what a counter does. */
  counter: number;
  /** Multiplies the time a running kick needs to charge. */
  charge: number;
  /** Added to the share of health below which she can finish somebody. */
  finish: number;
  /** Focus she begins a take with, on top of the usual third. */
  focus: number;
  /** Multiplies what style is worth. */
  style: number;
  /** Every how many blows one does not wear out her weapon. 0 is never. */
  grip: number;
  /** Multiplies what shots and thrown things do. */
  aim: number;
}
export const PLAIN: Readonly<Traits> = { health: 0, heal: 0, lastStand: 0, balance: 1, parry: 0, counter: 0, charge: 1, finish: 0, focus: 0, style: 1, grip: 0, aim: 1 };

export type Branch = 'Body' | 'Hands' | 'Style';
export interface Upgrade { id: string; branch: Branch; name: string; text: string; cost: number; gives: Partial<Traits> }

/** Within a branch each one needs the one before it. */
export const UPGRADES: readonly Upgrade[] = [
  { id: 'padding', branch: 'Body', name: 'Padded jacket', text: 'She starts with 120 health instead of 100.', cost: 60, gives: { health: 20 } },
  { id: 'balance', branch: 'Body', name: 'Sure feet', text: 'Her balance comes back twice as fast.', cost: 75, gives: { balance: 2 } },
  { id: 'breath', branch: 'Body', name: 'Second wind', text: 'Every knockout gives her 8 more health.', cost: 100, gives: { heal: 8 } },
  { id: 'stand', branch: 'Body', name: 'One more take', text: 'Once in each take, a blow that would end it leaves her with 25 health.', cost: 140, gives: { lastStand: 25 } },
  { id: 'layers', branch: 'Body', name: 'Second layer', text: 'Another 25 health to begin with.', cost: 180, gives: { health: 25 } },
  { id: 'hardened', branch: 'Body', name: 'Hard to kill', text: 'One more take leaves her with 60 health, and every knockout gives 5 more.', cost: 240, gives: { lastStand: 35, heal: 5 } },
  { id: 'eyes', branch: 'Hands', name: 'Sharp eyes', text: 'A parry counts for a quarter longer.', cost: 60, gives: { parry: 0.05 } },
  { id: 'runup', branch: 'Hands', name: 'Long run-up', text: 'The running kick charges in half the time.', cost: 70, gives: { charge: 0.5 } },
  { id: 'payback', branch: 'Hands', name: 'Payback', text: 'The blow after a parry or a clean dodge does twice the damage instead of half as much again.', cost: 100, gives: { counter: 0.5 } },
  { id: 'closer', branch: 'Hands', name: 'Closer', text: 'She can finish somebody at 42 percent of his health instead of 30.', cost: 130, gives: { finish: 0.12 } },
  { id: 'instinct', branch: 'Hands', name: 'Instinct', text: 'A parry counts even longer.', cost: 180, gives: { parry: 0.04 } },
  { id: 'headline', branch: 'Hands', name: 'Top billing', text: 'Counters hit harder still, and she can finish somebody at half his health.', cost: 240, gives: { counter: 0.3, finish: 0.08 } },
  { id: 'rehearsed', branch: 'Style', name: 'Rehearsed', text: 'A take starts with two parts of Focus instead of one.', cost: 60, gives: { focus: 33 } },
  { id: 'grip', branch: 'Style', name: 'Good grip', text: 'Hand weapons last half as long again.', cost: 75, gives: { grip: 3 } },
  { id: 'aim', branch: 'Style', name: 'Steady hand', text: 'Shots and thrown things do 30 percent more.', cost: 100, gives: { aim: 1.3 } },
  { id: 'showreel', branch: 'Style', name: 'Showreel', text: 'Different moves fill Focus 40 percent faster.', cost: 130, gives: { style: 1.4 } },
  { id: 'marksman', branch: 'Style', name: 'Dead centre', text: 'Shots and thrown things do another 25 percent more.', cost: 180, gives: { aim: 1.25 } },
  { id: 'onetake', branch: 'Style', name: 'One take', text: 'A take starts with full Focus, and weapons last twice as long.', cost: 240, gives: { focus: 34, grip: -1 } },
];
export const BRANCHES: readonly Branch[] = ['Body', 'Hands', 'Style'];
export const findUpgrade = (id: string) => UPGRADES.find((u) => u.id === id) ?? null;
/** The one that has to come first. */
export const before = (u: Upgrade) => {
  const row = UPGRADES.filter((o) => o.branch === u.branch);
  return row[row.indexOf(u) - 1] ?? null;
};

/** Everything she has learned, added up. */
export function traitsOf(owned: Iterable<string>): Traits {
  const t: Traits = { ...PLAIN };
  for (const id of owned) for (const [k, v] of Object.entries(findUpgrade(id)?.gives ?? {}) as [keyof Traits, number][]) {
    // Factors begin at 1 and are multiplied, the others add up.
    if (PLAIN[k] === 1) t[k] *= v;
    else t[k] += v;
  }
  return t;
}
