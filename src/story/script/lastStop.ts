import type { Chapter } from '../chapters';

const HIM = 'The Conductor';

/** One night on the underground, from the gates to the end of the line. */
export const LAST_STOP: Chapter = {
  number: 3,
  title: 'Last Stop',
  ending: 'The mail car is empty when the train rolls out of the last tunnel. They unloaded at a halt in the pines that is on no map: Deadwood.',
  scenes: [
    {
      id: '3-1', stage: 'turnstiles', title: 'Turnstiles', kind: 'fight', goal: 'Get past the gates',
      lead: 'Ten past one, the last train. The people on the way home do not look tired. They look like they are waiting for someone.',
      says: { start: ['Officer', 'Ticket, please.'], groups: { 1: 'I had one somewhere.', 2: ['Skater', 'She jumped the gate! I saw it!'], 3: ['Officer', 'Close the station!'] }, won: 'Platform four. It would be platform four.' },
    },
    {
      id: '3-2', stage: 'platform-four', title: 'Platform 4', kind: 'fight', goal: 'Cross to the other platform',
      lead: 'Two platforms, one live rail between them. The train has just left without her.',
      lessons: ['rail'],
      says: { start: 'That was my train.', groups: { 1: ['Officer', 'Stand clear of the edge.'], 2: ['Commuter', 'She is coming over the tracks!'], 3: ['Officer', 'Mind the gap.'] }, won: 'It stops once more, behind the old tunnel. I can walk.' },
    },
    {
      id: '3-3', stage: 'the-underpass', title: 'The Underpass', kind: 'fight', goal: 'Follow the old line',
      lead: 'A line that was closed forty years ago. Men in orange clean it every night, and nobody has ever asked them what of.',
      lessons: ['spray'],
      says: { start: ['Cleaner', 'Wet floor.'], groups: { 1: 'I cannot see a thing in this stuff.', 2: ['Cleaner', 'You missed a spot. I will not.'], 3: ['Skater', 'It is coming! Hold her here!'] }, won: 'There it is. It is not going to stop for me.' },
    },
    {
      id: '3-4', stage: 'last-train', title: 'Last Train', kind: 'set piece', goal: 'Fight through to the front',
      lead: 'Four cars, one aisle and nowhere to step aside. When the brakes scream, everybody falls. Almost everybody.',
      lessons: ['brace'],
      says: { start: ['Commuter', 'This seat is taken.'], groups: { 1: 'Excuse me. Sorry. Excuse me.', 2: ['Officer', 'She is in the third car!'], 3: ['Skater', 'Next stop: the floor.'] }, open: 'The door to the next car. Go.', won: 'It smells of coffee. Who puts a restaurant on a subway?' },
    },
    {
      id: '3-5', stage: 'dining-car', title: 'Dining Car', kind: 'fight', goal: 'Clear the dining car',
      lead: 'Red leather, white cloth, small lamps. The Halden people travel well. They do not like to be disturbed at dinner.',
      says: { start: ['Commuter', 'We ordered twenty minutes ago.'], groups: { 1: 'I will take the wok.', 2: ['Officer', 'Not on the good carpet!'], 3: ['Commuter', 'Cheque, please!'] }, won: 'They have thrown the points. We are going the wrong way.' },
    },
    {
      id: '3-6', stage: 'signal-room', title: 'Signal Room', kind: 'fight', goal: 'Take the signal room',
      lead: 'The train waits at a red light. The light is switched in a room full of levers, and somebody in there wants her to stay.',
      says: { start: ['Cleaner', 'No passengers in here.'], groups: { 1: 'Which one is green?', 2: ['Officer', 'Hands off the levers!'], 3: ['Officer', 'The Conductor will hear of this!'] }, won: 'Green. It is moving. It is moving without me!' },
    },
    {
      id: '3-7', stage: 'between-tunnels', title: 'Between the Tunnels', kind: 'set piece', goal: 'Cross the roof of the train',
      lead: 'For nine minutes the line runs through the forest in the open. On the roof there is wind, wet steel, and a beam every few seconds.',
      lessons: ['duck'],
      says: { start: 'Rule one on a train roof: look ahead. Rule two: look ahead.', groups: { 1: ['Officer', 'Get down from there! No, wait. Get up here!'], 2: ['Officer', 'Watch the beam!'], 3: ['Skater', 'I do this every day!'] }, won: 'The mail car. That is where I would put it.' },
    },
    {
      id: '3-8', stage: 'mail-car', title: 'Mail Car', kind: 'fight', goal: 'Find the case',
      lead: 'Ten thousand letters and one steel case. Every letter is addressed to Halden.',
      says: { start: ['Commuter', 'Opening mail is a crime.'], groups: { 1: 'So is all of this.', 2: ['Cleaner', 'Return to sender!'], 3: ['Officer', 'Stop the train at the depot!'] }, won: 'An empty hook, still swinging. Somebody took it minutes ago.' },
    },
    {
      id: '3-9', stage: 'the-depot', title: 'The Depot', kind: 'fight', goal: 'Clear the depot',
      lead: 'Where trains go when nobody needs them any more. Everybody who works on this line sleeps here.',
      says: { start: ['Cleaner', 'End of service.'], groups: { 1: ['Officer', 'All staff to the depot! All staff!'], 2: 'All staff. Of course.', 3: ['Skater', 'She broke my board! That was new!'] }, won: 'One more engine, and it is warm. He is leaving with the freight.' },
    },
    {
      id: '3-10', stage: 'the-conductor', title: 'The Conductor', kind: 'boss', goal: 'Defeat the Conductor',
      lead: 'Thirty years on this line and never a minute late. He knows every beam between here and Deadwood by heart.',
      says: {
        start: [HIM, 'Passengers are not allowed on the roof.'],
        phases: { 1: [HIM, 'You have made me late. Do you understand? Late!'], 2: [HIM, 'Full speed. Let us see what you know about tunnels.'] },
        won: [HIM, 'You are too late. Deadwood was four minutes ago.'],
      },
    },
  ],
};
