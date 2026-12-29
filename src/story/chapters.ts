import type { LookName } from '../combat/take';
import type { LessonName } from './lessons';
import { DEADWOOD } from './script/deadwood';
import { FREIGHT } from './script/freight';
import { LAST_STOP } from './script/lastStop';
import { SUBURBIA } from './script/suburbia';

export type Kind = 'fight' | 'set piece' | 'boss';
/** Something said out loud. Without a name it is Mara. */
export type Line = string | readonly [who: string, text: string];

/** One level of a chapter: where it plays, what it is about and what is said in it. */
export interface Scene {
  id: string;
  /** A place built into the game, or a level by its name. */
  stage: string;
  title: string;
  kind: Kind;
  /** Read on the slate before it starts. */
  lead: string;
  goal: string;
  /** Who waits here, group by group, when the place itself does not say it. */
  men?: readonly (readonly (LookName | 'any')[])[];
  /** Shown one after the other until she has done each of them. */
  lessons?: readonly LessonName[];
  says: {
    start?: Line;
    /** When this group comes, counted from 0. */
    groups?: Readonly<Record<number, Line>>;
    /** When a boss changes, counted from 1. */
    phases?: Readonly<Record<number, Line>>;
    /** Everybody is down and the way out is free. */
    open?: Line;
    won?: Line;
  };
}
export interface Chapter { number: number; title: string; /** Read when it is over. */ ending: string; scenes: readonly Scene[] }

const COLLECTOR = 'The Collector';

export const CHAPTERS: readonly Chapter[] = [
  {
    number: 1,
    title: 'Cold Open',
    ending: 'The recordings are gone. They went to Halden, the company that builds the machines. So does Mara.',
    scenes: [
      {
        id: '1-1', stage: 'bar', title: 'Last Call', kind: 'fight', goal: 'Clear the noodle bar',
        lead: '2038. Mara Vale used to plan fights for films. Tonight somebody sent her a clip of a security machine that moves exactly like her.',
        men: [['cook'], ['porter'], ['runner', 'cook'], ['porter', 'bruiser']],
        lessons: ['move', 'light', 'parry', 'dodge', 'heavy', 'throw', 'finish'],
        says: {
          start: ['Cook', 'We are closed. And he said you would come.'],
          groups: { 1: 'Who said that?', 2: ['Runner', 'The Collector pays double if we film it.'], 3: 'Somebody is selling my moves. I want a name.' },
          won: 'The Collector. All right. Let’s go and find him.',
        },
      },
      {
        id: '1-2', stage: 'lantern-alley', title: 'Lantern Alley', kind: 'fight', goal: 'Get through the alley',
        lead: 'The Collector lends money in the night market and takes what he likes in return. His people watch the alley.',
        lessons: ['pick', 'focus'],
        says: { start: 'Cameras on every corner. They are recording this too.', groups: { 2: ['Porter', 'Stay on her! He wants to see the left hook!'], 3: ['Gunman', 'He wants her in one piece. Mostly.'] }, won: 'His doors are locked. There is a yard behind the houses.' },
      },
      {
        id: '1-3', stage: 'back-court', title: 'Back Court', kind: 'fight', goal: 'Clear the court',
        lead: 'Behind the houses his catchers warm their hands. They carry long poles and bring people in.',
        lessons: ['burn', 'sweep'],
        says: { start: 'Long poles and open fires. That could go wrong for somebody.', groups: { 1: ['Catcher', 'Keep her at the end of the pole!'], 3: ['Catcher', 'The kitchen door! Do not let her reach it!'] }, won: 'It smells of soup. So that is where they all eat.' },
      },
      {
        id: '1-4', stage: 'kitchen', title: 'The Kitchen', kind: 'set piece', goal: 'Fight through to the back door',
        lead: 'The kitchen feeds the whole market. The way to the Collector leads straight through it, and everything on the stove is boiling.',
        lessons: ['pot'],
        says: { start: ['Head cook', 'Out of my kitchen!'], groups: { 1: 'Sorry about the soup.', 2: ['Head cook', 'Use the stoves! Burn her!'], 3: ['Cook', 'She is in the dish room!'] }, open: 'The back door. Go.', won: 'I will leave a tip.' },
      },
      {
        id: '1-5', stage: 'fish-hall', title: 'Fish Hall', kind: 'fight', goal: 'Clear the hall',
        lead: 'Before the sun comes up the fish hall belongs to him. He keeps guards with shields here, and somebody with a rifle.',
        lessons: ['shield', 'disarm'],
        says: { start: 'Shields. He is spending real money now.', groups: { 2: ['Rifleman', 'I have her. Hold still.'], 3: ['Guard', 'Push her on to the ice!'] }, won: 'They all came down from the roof. So I go up.' },
      },
      {
        id: '1-6', stage: 'roofs', title: 'Over the Roofs', kind: 'set piece', goal: 'Cross the roofs to his house',
        lead: 'The streets are full of his people. The roofs are faster, if she keeps running.',
        men: [['runner'], ['porter', 'spotter'], ['blade', 'runner'], ['catcher', 'shooter', 'runner']],
        lessons: ['run', 'slide'],
        says: { start: 'I once planned this jump for somebody else. They wanted a double.', groups: { 1: ['Rifleman', 'She is on the roofs!'], 3: ['Runner', 'End of the line!'] }, won: 'That is his house. The cellar is open.' },
      },
      {
        id: '1-7', stage: 'boiler-room', title: 'Boiler Room', kind: 'fight', goal: 'Get past the cellar',
        men: [['porter'], ['catcher', 'any'], ['guard', 'any', 'runner'], ['boss']],
        lead: 'Under his house it is hot and loud. The one who runs the cellar has never lost a fight down here.',
        says: { start: 'Nobody will hear this. Good for both of us.', groups: { 2: ['Porter', 'Call the boss down here!'], 3: ['Cellar boss', 'I have watched your films. You always lead with the left.'] }, won: 'You should have watched the ending.' },
      },
      {
        id: '1-8', stage: 'card-room', title: 'Card Room', kind: 'fight', goal: 'Clear the card room',
        lead: 'His guests bet on recorded fights. Tonight they can watch a real one.',
        says: { start: ['Dealer', 'New player at the table.'], groups: { 1: 'That is me on the screen. That was my worst day.', 3: ['Sword fighter', 'I learned this cut from you.'] }, won: 'Then you learned it wrong.' },
      },
      {
        id: '1-9', stage: 'freight-yard', title: 'Freight Yard', kind: 'fight', goal: 'Stop the loading',
        lead: 'The recordings leave tonight, in steel boxes with the Halden name on them. Everybody he has left is in the yard.',
        says: { start: 'Halden. So that is who is buying.', groups: { 1: ['Guard', 'Load it! Load it now!'], 3: ['Bruiser', 'Enough. I will do it myself.'], 4: 'How many of you does he pay?' }, won: 'The boxes are empty. He kept the best for himself.' },
      },
      {
        id: '1-10', stage: 'collection', title: 'The Collection', kind: 'boss', goal: 'Defeat the Collector',
        lead: 'Every weapon on these walls belonged to somebody he recorded. There is one empty hook, and her name is under it.',
        says: {
          start: [COLLECTOR, 'Mara Vale. I have forty hours of you. The real one is smaller.'],
          phases: { 1: [COLLECTOR, 'Wonderful! Again! Take this one from another side!'], 2: [COLLECTOR, 'Enough. This blade I do not lend to anybody.'] },
          won: [COLLECTOR, 'It is too late. Halden has you already.'],
        },
      },
    ],
  },
  SUBURBIA,
  LAST_STOP,
  DEADWOOD,
  FREIGHT,
];

export const SCENES = CHAPTERS.flatMap((c) => c.scenes);
export const findScene = (id: string | null) => SCENES.find((s) => s.id === id) ?? null;
export const chapterOf = (s: Scene) => CHAPTERS.find((c) => c.scenes.includes(s))!;
export const sceneAfter = (s: Scene): Scene | null => SCENES[SCENES.indexOf(s) + 1] ?? null;
export const chapterAfter = (c: Chapter): Chapter | null => CHAPTERS[CHAPTERS.indexOf(c) + 1] ?? null;
/** The last scene of its chapter: the credits come before what follows. */
export const closes = (s: Scene) => chapterOf(s).scenes.at(-1) === s;
