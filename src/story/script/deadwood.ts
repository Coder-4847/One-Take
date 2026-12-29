import type { Chapter } from '../chapters';

const HIM = 'The Hunter';

/** Fog, resin and people who can stand very still. */
export const DEADWOOD: Chapter = {
  number: 4,
  title: 'Deadwood',
  ending: 'Halden used the camp to teach its machines how to hunt. The papers say where the finished ones go: a container port on the coast, and there is a storm coming.',
  scenes: [
    {
      id: '4-1', stage: 'trailhead', title: 'Trailhead', kind: 'fight', goal: 'Get into the forest',
      lead: 'The sign says that the forest was sold. The paint is still wet, and there are fresh boxes beside the fire.',
      lessons: ['axe'],
      says: { start: ['Logger', 'Trail is closed. Trees are coming down.'], groups: { 1: 'I can hear that.', 2: ['Logger', 'Timber!'], 3: ['Trapper', 'She walks loud. Good.'] }, won: 'Tyre tracks. Something heavy went uphill.' },
    },
    {
      id: '4-2', stage: 'log-pile', title: 'The Log Pile', kind: 'fight', goal: 'Clear the loading place',
      lead: 'Here they load logs by day and steel boxes by night. The men with the axes do both.',
      says: { start: ['Logger', 'City shoes. In this mud.'], groups: { 1: 'They clean up well.', 2: ['Trapper', 'Go round the pile! Go round!'], 3: ['Logger', 'Saw is running. Bring her in!'] }, won: 'A saw. Nobody saws at this hour.' },
    },
    {
      id: '4-3', stage: 'the-sawmill', title: 'The Sawmill', kind: 'fight', goal: 'Clear the sawmill',
      lead: 'The blades have been running all night, and there is not one fresh plank in the building.',
      lessons: ['saw'],
      says: { start: ['Logger', 'Mind your fingers.'], groups: { 1: 'Mind yours.', 2: ['Trapper', 'Push her on to the table!'], 3: ['Logger', 'I lost two fingers here. I am fine!'] }, won: 'Dummies with my height and my reach. They practise on me.' },
    },
    {
      id: '4-4', stage: 'ambush-in-fog', title: 'Ambush', kind: 'set piece', goal: 'Get through the fog',
      lead: 'The fog comes down at four. After that the forest belongs to people who do not need to see. Listen for the bushes.',
      lessons: ['listen', 'crossbow'],
      says: { start: 'It is too quiet. In films that is when you should leave.', groups: { 1: ['Stalker', 'Left of you. No. The other left.'], 2: 'I can hear you breathe.', 3: ['Stalker', 'He said to keep her alive. For the last part.'] }, won: 'He? So somebody else is out here.' },
    },
    {
      id: '4-5', stage: 'bunkhouse', title: 'The Bunkhouse', kind: 'fight', goal: 'Clear the bunkhouse',
      lead: 'Ten beds, one stove and a card game that has been going on since April. She only wanted to get warm.',
      says: { start: ['Logger', 'Door! You are letting the cold in!'], groups: { 1: 'I will not be long.', 2: ['Logger', 'She is sitting on my bed!'], 3: ['Trapper', 'Who left the axe by the stove?'] }, won: 'A map of the traps. How thoughtful.' },
    },
    {
      id: '4-6', stage: 'the-creek', title: 'The Creek', kind: 'fight', goal: 'Cross the water',
      lead: 'There is one bridge, so they are waiting on both sides of it. The water is not deep. It is only cold.',
      says: { start: ['Trapper', 'Toll bridge.'], groups: { 1: ['Stalker', 'She leaves tracks like a truck.'], 2: 'I am not paying twice.', 3: ['Logger', 'Into the creek with her!'] }, won: 'My shoes are finished. Now I am angry.' },
    },
    {
      id: '4-7', stage: 'trap-line', title: 'The Trap Line', kind: 'fight', goal: 'Follow the trap line',
      lead: 'Twelve traps on two hundred steps. They close on whoever stands in them, and they do not ask who that is.',
      lessons: ['trap'],
      says: { start: ['Trapper', 'Watch your step, miss.'], groups: { 1: 'You first.', 2: ['Trapper', 'Not that one! That is one of ours!'], 3: ['Trapper', 'Set them again! All of them!'] }, won: 'I smell smoke. That is not a campfire.' },
    },
    {
      id: '4-8', stage: 'fire-line', title: 'Fire Line', kind: 'set piece', goal: 'Get through the burning camp',
      lead: 'They are burning the camp and everything they wrote down in it. The way to the range goes straight through.',
      says: { start: ['Logger', 'Burn it! He wants nothing left!'], groups: { 1: 'Then he should have come himself.', 2: ['Stalker', 'The cabins! Light the cabins!'], 3: ['Logger', 'She is still standing? In this?'] }, open: 'The gate. Before it falls.', won: 'I have done fire stunts. I was always paid better.' },
    },
    {
      id: '4-9', stage: 'the-range', title: 'The Range', kind: 'fight', goal: 'Clear the training range',
      lead: 'Halden brought the first machines here to teach them how to hunt. Every target on the range has her outline.',
      says: { start: ['Stalker', 'Moving target. Finally.'], groups: { 1: 'I was wondering who the model was for these.', 2: ['Stalker', 'Aim where she will be, not where she is!'], 3: ['Trapper', 'Call him! Somebody call him in!'] }, won: 'Three empty stands. The machines have already left.' },
    },
    {
      id: '4-10', stage: 'the-hunter', title: 'The Hunter', kind: 'boss', goal: 'Defeat the Hunter',
      lead: 'He taught the machines how to wait. He has been watching her since the trailhead, and he has not made a sound.',
      lessons: ['listen'],
      says: {
        start: [HIM, 'Do not turn round. It is better when they do not turn round.'],
        phases: { 1: [HIM, 'Good. They told me you were soft.'], 2: [HIM, 'Lights out, Mara Vale.'] },
        won: [HIM, 'They learned from me. And they do not get tired.'],
      },
    },
  ],
};
