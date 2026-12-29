import type { Chapter } from '../chapters';

const HIM = 'The Neighbour';

/** A street where every house has the same landlord. */
export const SUBURBIA: Chapter = {
  number: 2,
  title: 'Suburbia',
  ending: 'Ten years of fence posts and friendly waves, all on the payroll. The case with the first recordings is on the last train out of the city.',
  scenes: [
    {
      id: '2-1', stage: 'maple-loop', title: 'Maple Loop', kind: 'fight', goal: 'Get up the street',
      lead: 'Halden pays the rent for every house on Maple Loop. Mara used to live here. Somebody still cuts her grass.',
      lessons: ['bat'],
      says: { start: ['Dad', 'Mara Vale! We kept your parking space.'], groups: { 1: ['Jogger', 'On your left!'], 2: 'I know that hedge. I planted that hedge.', 3: ['Dad', 'Nobody leaves the street before dinner!'] }, won: 'My old house is open. That is never good.' },
    },
    {
      id: '2-2', stage: 'open-house', title: 'Open House', kind: 'fight', goal: 'Search the house',
      lead: 'Three bedrooms, two baths, new walls. The new walls are very thin, and somebody is standing behind them.',
      lessons: ['wall'],
      says: { start: ['Agent', 'Please take off your shoes.'], groups: { 1: 'They moved the kitchen.', 2: ['Agent', 'She was never here. Say it with me.'], 3: ['Dad', 'You are bringing down the price!'] }, won: 'My photographs, my old boxes. All for sale, two doors down.' },
    },
    {
      id: '2-3', stage: 'yard-sale', title: 'Yard Sale', kind: 'fight', goal: 'Clear the front lawn',
      lead: 'Her whole life is laid out on folding tables with little price tags. One table has a steel case under it.',
      says: { start: ['Dad', 'Everything must go!'], groups: { 1: 'Two dollars? That lamp was a wedding present.', 2: ['Slugger', 'I will take the bat.'], 3: ['Agent', 'Get the case out of here. Now!'] }, won: 'A steel case, and a man who runs with it. All right.' },
    },
    {
      id: '2-4', stage: 'over-the-fences', title: 'Over the Fences', kind: 'set piece', goal: 'Catch the man with the case',
      lead: 'He knows every garden on the loop, and he does not stop for gates. Neither does she.',
      lessons: ['chase', 'wall'],
      says: { start: 'Stop! No? Good. I needed the exercise.', groups: { 1: ['Slugger', 'Not through my garden!'], 2: ['Gardener', 'The tomatoes! Mind the tomatoes!'], 3: 'That was the last fence. Put it down.' }, won: 'Empty. He was only there to keep me busy.' },
    },
    {
      id: '2-5', stage: 'pool-party', title: 'Pool Party', kind: 'fight', goal: 'Clear the pool',
      lead: 'The pool has been dry since spring. They still meet there every evening, at the same time, in the same chairs.',
      says: { start: ['Jogger', 'No running at the pool.'], groups: { 1: 'Four of you up there and nobody can swim?', 3: ['Agent', 'Close the lid when you are done with her.'] }, won: 'They all wear the same watch. They all look at it together.' },
    },
    {
      id: '2-6', stage: 'little-league', title: 'Little League', kind: 'fight', goal: 'Win the game',
      lead: 'The Maple League has not lost a game in ten years. It has also never let another team leave.',
      says: { start: ['Slugger', 'Batter up.'], groups: { 1: 'Is there an umpire I can talk to?', 2: ['Slugger', 'Keep your eye on her! Like a ball!'], 3: ['Slugger', 'Bottom of the ninth, boys!'] }, won: 'Under the scoreboard is a door. It hums.' },
    },
    {
      id: '2-7', stage: 'basement', title: 'The Basement', kind: 'fight', goal: 'Switch off the screens',
      lead: 'Every basement on the loop is the same basement. It runs under all the houses, and it watches all of them.',
      says: { start: 'Every kitchen, every bed. They film the whole street.', groups: { 1: ['Agent', 'We teach them how people live. You only taught them how to fight.'], 2: 'People carrying bags. People falling. All of it for machines.', 3: ['Agent', 'Wake the neighbour. It is time.'] }, won: 'Ten years. Who has lived next to me for ten years?' },
    },
    {
      id: '2-8', stage: 'block-party', title: 'Block Party', kind: 'set piece', goal: 'Get to the end of the street',
      lead: 'Lanterns, grills and long tables. The whole street has come out to say goodbye to her.',
      lessons: ['spray'],
      says: { start: ['Dad', 'Everybody! She came! She really came!'], groups: { 1: 'I only wanted to walk through.', 2: ['Gardener', 'Have a sausage! Have a rake!'], 3: ['Agent', 'Party is over. Close the road.'] }, open: 'The end of the street. Do not stop.', won: 'Lovely people. I will not miss them.' },
    },
    {
      id: '2-9', stage: 'model-home', title: 'Halden Homes', kind: 'fight', goal: 'Clear the sales office',
      lead: 'In the sales office stands Maple Loop as a model, with a small lamp for every house. Behind it there are forty more streets.',
      says: { start: ['Agent', 'Welcome to Halden Homes. Do you have an appointment?'], groups: { 1: 'Forty streets. You are not renting houses. You are building a school.', 3: ['Agent', 'Protect the model!'] }, won: 'One lamp is red. My old next door.' },
    },
    {
      id: '2-10', stage: 'the-neighbour', title: 'The Neighbour', kind: 'boss', goal: 'Defeat the Neighbour',
      lead: 'He watered her plants and signed for her parcels. For ten years he wrote down when she slept.',
      says: {
        start: [HIM, 'You never brought back my ladder, Mara.'],
        phases: { 1: [HIM, 'Ten years of small talk! Do you know what that does to a man?'], 2: [HIM, 'No more hedge between us.'] },
        won: [HIM, 'The case is on the last train. You will not make it.'],
      },
    },
  ],
};
