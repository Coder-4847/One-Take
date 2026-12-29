import type { Chapter } from '../chapters';

const HIM = 'The Foreman';

/** Wet steel, sodium lamps and one ship that must not leave. The end of the story. */
export const FREIGHT: Chapter = {
  number: 5,
  title: 'Freight',
  ending: 'The master went over the rail at six in the morning, forty miles of tape in a steel box. Without it the machines stood still, one after the other, in every city that had bought them. Nobody has ever moved like Mara Vale again. Only Mara Vale.',
  scenes: [
    {
      id: '5-1', stage: 'gate-nine', title: 'Gate Nine', kind: 'fight', goal: 'Get into the port',
      lead: 'The storm has closed the port. Only one gate is still lit, and only one ship is still loading.',
      lessons: ['gust'],
      says: { start: ['Docker', 'Port is closed, love. Weather.'], groups: { 1: 'That ship did not get the message.', 2: ['Lasher', 'She is off the list! Nobody is on the list!'], 3: ['Docker', 'Overtime. Fine. Get her.'] }, won: 'Four hundred steel boxes. And one of them is me.' },
    },
    {
      id: '5-2', stage: 'container-canyon', title: 'Container Canyon', kind: 'fight', goal: 'Find a way through the stacks',
      lead: 'They stack them so high that the wind cannot get in. The people who tie them down know every corner.',
      lessons: ['flare'],
      says: { start: ['Lasher', 'Dead end. They are all dead ends.'], groups: { 1: 'I have been told that before.', 2: ['Lasher', 'Hooks out! She likes to get close!'], 3: ['Welder', 'Stand back. I will light her up.'] }, won: 'That crane is moving. In this wind.' },
    },
    {
      id: '5-3', stage: 'under-the-crane', title: 'Under the Crane', kind: 'fight', goal: 'Clear the loading place',
      lead: 'Nobody works under a hanging load. Tonight they do, because the ship sails with the tide.',
      lessons: ['load'],
      says: { start: ['Docker', 'Do not mind the horn. It is for the others.'], groups: { 1: 'It should be for you.', 2: ['Crane driver', 'I cannot hold it! Get out of the lane!'], 3: ['Docker', 'Keep loading! He is watching from the bridge!'] }, won: 'It is cold behind that door. In a port full of rain.' },
    },
    {
      id: '5-4', stage: 'cold-store', title: 'Cold Store', kind: 'fight', goal: 'Get through the cold store',
      lead: 'Minus twenty, for fish and for hard disks. Forty years of recorded people are kept here, and all of them stay fresh.',
      says: { start: ['Docker', 'You will catch your death in here.'], groups: { 1: 'It has had plenty of chances.', 2: ['Lasher', 'Mind the disks! They dock our pay!'], 3: ['Docker', 'He wants the last pallet on board now!'] }, won: 'Dancers. Boxers. A man who falls down stairs. He took everybody.' },
    },
    {
      id: '5-5', stage: 'swinging-load', title: 'The Swinging Load', kind: 'set piece', goal: 'Cross over to the ship',
      lead: 'The gangway is up and the ship is thirty metres away. But there are three things that hang between here and there.',
      lessons: ['edge'],
      says: { start: 'I have done this with a wire on my back. And with a net.', groups: { 1: ['Docker', 'She is on the load! She is actually on the load!'], 2: ['Lasher', 'Cut the lines! No, not with us on it!'], 3: ['Crane driver', 'I am not paid for this. I am going home.'] }, won: 'And cut. Nobody will believe that this was one take.' },
    },
    {
      id: '5-6', stage: 'dock-canteen', title: 'The Dock Canteen', kind: 'fight', goal: 'Clear the canteen',
      lead: 'The load came down on the wrong side of the quay, right behind the canteen. The night shift is having soup.',
      says: { start: ['Docker', 'Kitchen is closed. Everything is closed!'], groups: { 1: 'It started in a place like this.', 2: ['Lasher', 'I had not finished that!'], 3: ['Docker', 'Put the chairs down! We like those chairs!'] }, won: 'The Foreman eats alone, they say. In the customs shed, with his machines.' },
    },
    {
      id: '5-7', stage: 'customs-shed', title: 'Customs Shed', kind: 'fight', goal: 'Get past the machines',
      lead: 'They stand in their docks with their heads down. Then one of them looks up, and it lifts its left hand exactly the way she does.',
      lessons: ['machine', 'shock'],
      says: { start: 'That is my guard. That is my foot. Who taught you to be so slow?', groups: { 1: ['Agent', 'Do not break it. It costs more than you.'], 2: 'Left, right, and now you turn. I know. I made it up.', 3: ['Agent', 'Wake the others! Wake all of them!'] }, won: 'They only know what I have done. Not what I will do.' },
    },
    {
      id: '5-8', stage: 'cast-off', title: 'Cast Off', kind: 'set piece', goal: 'Reach the ship before it sails',
      lead: 'The lines are coming off. Berth nine is at the far end of the quay, and three loads are still in the air.',
      says: { start: ['Docker', 'Cast off! Cast off, she is here!'], groups: { 1: 'Hold that ship!', 2: ['Lasher', 'Let the loads go! All of them!'], 3: ['Docker', 'Nobody gets on board! He said nobody!'] }, open: 'It is moving. Run.', won: 'Permission to come aboard.' },
    },
    {
      id: '5-9', stage: 'hold-three', title: 'Hold Three', kind: 'fight', goal: 'Take back the master recording',
      lead: 'The master is in hold three, behind glass. Every machine that was ever sold asks this one box how to move.',
      lessons: ['shock'],
      says: { start: 'There I am. Forty hours of me, in one box.', groups: { 1: 'You are quicker now. You have been watching.', 2: ['Lasher', 'I tie down cargo! Nobody said that the cargo fights!'], 3: 'Then watch this. I have never done it before.' }, won: 'Got it. It is heavier than I thought. Now off this ship.' },
    },
    {
      id: '5-10', stage: 'the-foreman', title: 'The Foreman', kind: 'boss', goal: 'Defeat the Foreman',
      lead: 'He has loaded ships for thirty years and has never lost a box. He stands between her and the rail.',
      says: {
        start: [HIM, 'Put it down. That box is on my list, and everything on my list arrives.'],
        phases: { 1: [HIM, 'Boys! All hands! And give me some light!'], 2: [HIM, 'Then I will show you what you look like from the outside. Wake it up!'] },
        won: 'Forty hours of me. The sea can have them. I still know how it goes.',
      },
    },
  ],
};
