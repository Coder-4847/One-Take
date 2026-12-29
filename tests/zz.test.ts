import { beforeAll, it } from 'vitest';
import { initPhysics, TICK } from '../src/physics/physics';
import { buildLevel } from '../src/level/build';
import { BUILT_IN } from '../src/level/store';
import { SCENES } from '../src/story/chapters';
import { NOODLE_BAR } from '../src/world/noodleBar';
import { bar, person } from './people';
beforeAll(() => initPhysics());
const part = Number(process.env.PART ?? 0);
const list = SCENES.filter((s) => s.stage !== 'roofs').filter((_, i) => i % 3 === part);
it.each(list.flatMap((s) => [[0.75,1],[0.5,1],[0.5,.55]].map(([k,e]) => [s.id, k, e, s] as const)))('%s %f %f', (id, skill, ease, s) => {
  let won = 0, sec = 0, down = 0, of = 0, burns = 0, n = 4, hits = 0;
  for (let seed = 1; seed <= n; seed++) {
    const base = s.stage === 'bar' ? NOODLE_BAR : buildLevel(BUILT_IN.get(s.stage)!), stage = s.men ? { ...base, groups: s.men.map((m) => ({ men: [...m] })) } : base;
    const a = bar(seed, stage), { fight, mara, take } = a, press = person(fight, { skill, rhythm: [0.22, 0.4] }, seed, a.map);
    fight.ease = ease; fight.heal = ease < 1 ? 24 : 18;
    for (let i = 0; i < 260 / TICK && !take.won && mara.state !== 'dead'; i++) a.step(press());
    won += +take.won; sec += take.seconds; down += fight.knockouts; of += take.cast.length; hits += take.hits; burns += a.events.filter((e) => e.type === 'burn' || e.type === 'spill').length;
  }
  console.log(`## ${id} skill ${skill} ease ${ease}: won ${won}/${n}, down ${down}/${of}, ${(sec/n).toFixed(0)} s, hits ${(hits/n).toFixed(0)}, heat ${burns}`);
}, 120000);
