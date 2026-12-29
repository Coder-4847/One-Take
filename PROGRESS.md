# Progress

**Play:** https://coder-4847.github.io/One-Take/ (updated after each phase)

**Now:** the game is finished. Phase 15 is the last one.

Phase 5 was added after the plan was written, on request. The plan's phases 5 to 15 are now 6 to 16. Finishers came forward from the plan's phase 8.

Phase 8, the arsenal, was added on request too. So the plan's phases 7 to 15 are now 9 to 17.

| Phase | Status |
|---|---|
| 1. Engine, camera, input, movement | Done |
| 2. Skeleton, animation system, pose editor | Done |
| 3. Melee, parry, hit reactions | Done |
| 4. Guns, pickups, throws, disarms | Done |
| 5. Combat flow: fluid motion, combos, takedowns, finishers | Done |
| 6. Quality gate: one finished room, with the big graphics upgrade | Done |
| 7. Parkour, on detailed market rooftops | Done |
| 8. Arsenal: rifle, knife, katana, shuriken, laser pistol, laser rifle and more | Done |
| 9. Enemy AI and group behaviour | Done |
| 10. Focus, finishers, replay camera | Done |
| 11. Level format and editor | Done |
| 12. Graphics upgrade, graphics settings, Chapter 1 with its boss | Done |
| 13. UI, saves, progression, audio | Done |
| 14. Chapters 2 to 4 | Done |
| 15. Chapter 5 with the ending, photo mode, balance, release | Done |

The plan had ten chapters. On request the story ends with the fifth, and chapters 6 to 10 are not made.

## Phase 15: Freight, the ending and release

Done when: the whole story can be played from the first scene to the last, and it ends.

### Built: Chapter 5, ten scenes in ten new places
- **Place:** a container port in a storm. Stacks of containers, cranes, a cold store, a canteen, a customs shed, a ship's hold and its deck, with sea, rain and lightning.
- **New rule:** loads swing from cranes. The horn sounds, the lane turns red, and then whoever stands in it is swept away, on both sides. Gusts of wind push everybody sideways.
- **New people:** docker, lasher with a cargo hook, welder with a flare gun, and the Halden machines. The machines fight with twelve of Mara's own strikes, only slower. Electricity hurts them most.
- **New weapons:** pipe wrench, cargo hook, flare gun.
- **Set pieces:** a fight on three things that hang from a crane over the sea, and the way down the quay before the ship sails.
- **Boss:** the Foreman changes twice and wakes a machine.
- **The ending:** the story is told to its end, with credits and music of their own.

### Built: release
- **Photo mode** in the pause: free camera, zoom, soft background, saves a picture.
- **Six more upgrades**, so style points are worth something until the last chapter.
- One more jacket, two more practice moves, six new lessons, eleven pieces of music, a map, and an empty quay for the level editor.

### Measured
- A simulated player wins all 48 levels made for the game twice each, never stuck and never outside.
- All five chapters run from their first scene to their credits in the browser without an error, with the fights skipped.

### Decisions
- The bar and the first roofs are built by hand, the other 48 places are level files.
- Machines have no weapons. What makes them special is that they know her moves.
- Whoever falls off a hanging container is gone. Mara falls too, but she gets another try from where she last stood, 12 health poorer.

### Still weak
- Scenes are nearer to one or two minutes than to the plan's two to five for a good player.
- The people share a few faces.
- Machines take grabs and throws like people do.
- Going over the edge in a storm shows no splash.

### Not verified
- **Frame rate on a real graphics card.** Ultra in the port draws the most of all places.
- **How it sounds**, how a controller feels, and how hard it is for a person.

## Phase 14: Suburbia, Last Stop, Deadwood

Done when: each plays differently.

### Built: 30 scenes in 30 new places
Each chapter has seven fights, two set pieces and a boss.

| | Suburbia | Last Stop | Deadwood |
|---|---|---|---|
| **Place** | Lawns, houses, pools in evening sun | Station, tunnels, moving train | Pine forest and logging camp in fog |
| **New rule** | Fences, glass and thin walls break when somebody goes through them | The train brakes and leans. On the roof, beams pass over | Bear traps, and men who hide until they strike |
| **New weapon** | Baseball bat | Fire extinguisher that blinds | Crossbow and felling axe |
| **New people** | Dad, jogger, gardener, slugger, Halden agent | Commuter, skater, transit officer, cleaner | Logger, trapper, stalker |
| **Set pieces** | A chase over the fences, a block party to get out of | The last train, the roof between tunnels | Ambush in fog, a burning camp |
| **Boss** | The Neighbour | The Conductor, on a train roof | The Hunter |

- **Bosses** change twice, call for help, and bring another weapon each time.
- **Story** for every scene: a lead, a goal, lines, and an ending for each chapter. Twelve new lessons teach what is new.
- **A map for each chapter:** a housing estate from above, a line map, and a walking map with pencil marks.
- **Music:** twelve new pieces. Every scene plays one its own way, so no two of the 40 sound the same.
- **Surroundings:** sprinklers, birds and dogs, rail joints and station chimes, owls and twigs, a burning camp. Steps on grass and forest floor sound soft.
- **Light and colour** of its own for each chapter, with trees, grass and water that move.
- **Three jackets** for the three bosses, six new entries in the move list.
- **Level editor:** all new walls, grounds, parts and people, "Special" for train, chase and ambush, and three new empty levels.

### Measured
- A simulated player wins all 30 scenes twice each, in roughly 40 to 90 seconds. A person will need longer.
- The bosses last 38 to 65 seconds against that player.
- Each chapter runs from its first scene to its end in the browser, with the fights skipped.
- No chapter shares its people, its light or its special rule with another.

### Fixed on the way
- The health bar called every boss "The Collector".
- A broken weapon went on clattering for ever.
- A boss who fell off the train lost at once. Now he climbs back up, and it costs him 70 health.
- Leaves close to the camera give way, so they do not hide the fight.
- Beside a stair, people could walk against its side for ever. They go to its foot now.
- The editor's width slider made odd widths such as 18.4 metres.

### Decisions
- After each chapter come its ending and what follows. The full credits run after the last chapter that exists.
- The men know where their traps lie. They only step into one when somebody pushes them.
- Q holds on when the train brakes, the same button as the block.

### Still weak
- The simulated player is quick. The plan asks for 2 to 5 minutes per scene, and most will probably be nearer to 2.
- The Conductor is the shortest boss.
- The people of a chapter share a few faces. Clothes and weapons tell them apart, faces do not.
- With 40 scenes there are far more style points than the upgrades cost. Phase 17 balances that.
- Dense pine branches can still cover part of the picture when the camera stands inside a tree.
- The twelve pieces of music are varied for 30 scenes, so related scenes sound related.

### Not verified
- **Fluid motion of the new weapons and people** in real time. Only still pictures and simulated fights were checked.
- **Frame rate on a real graphics card.** The forest and the gardens draw more than anything before.
- **How it sounds.** Nobody has listened to the new music or surroundings.
- **Difficulty for a person**, above all the beams on the roof, the fog and the bosses.

## Phase 13: UI, saves, progression, audio

Done when: menu to credits works.

### Built: menus
- **New menu** with a page for each thing: chapters, moves, free play, saved games, options, credits. All of it works with mouse, keyboard and controller, and fits on a phone.
- **Chapter map.** The night market from above, with a route through the ten scenes and the grade of each.
- **Options** in five tabs. Every key and button can be changed. Prompts on the screen follow the change.
- **Accessibility:** size and ground of captions, colours without red and green, weaker flashes, press once instead of holding, a slower game, more time for a parry, larger bars.
- **Credits** after the last scene, over the film of your last fight. Also in the menu.

### Built: progress
- **Safehouse**, a place to walk around in, with training, a practice mat, a wardrobe, a screen for scenes and a way out.
- **Twelve upgrades** in three rows, paid with style points. The price of each is in one file.
- **Move list** with more than twenty practice exercises. Keys light up as she does the move, and every success is counted.
- **Six jackets**, earned with wins and grades.
- **Three saves**, with files to carry them to another computer. Old progress moves into the first one by itself.

### Built: sound
- **Music in every place.** Fourteen tunes, all sharing one melody or its mood. It starts with a few notes. Bass, drums and melody join as danger and combo grow, and a hit takes some away.
- **Hits in layers:** cloth, body, bone and low thump, different for head, body and legs. Mara breathes on hard blows.
- **Guns** each sound different, with a tail that depends on the room. Steps depend on the floor.
- **Surroundings:** rain, crowds, kitchens, machines, distant trains and thunder. Echo fits the place. Sounds come from their side of the screen.

### Measured
- Menu, ten scenes and credits run through without an error, in both graphics backends. In that check the fights themselves are skipped. A simulated player wins them for real in other tests.
- A simulated player completes every exercise.
- Music at full strength is about 10 decibels louder than when calm, and never clips.
- A string must be pressed at about three strikes a second. Faster presses are lost.

### Decisions
- Style points come from the best take of each scene, so playing badly many times does not pay.
- Forgetting upgrades is free, so nobody can choose wrongly for good.
- Upgrades help, but the balance was made without them. Phase 17 looks at that again.
- Photo mode stays in phase 17, where the plan puts it.

### Still weak
- All sound is made in code. It is layered now, but real recordings would sound richer, above all voices and cloth.
- Nobody speaks. Lines are still text.
- Nobody else lives in the safehouse, and there is little to find in it.
- Jackets only change colours, not the cut.
- Only Chapter 1 is on the map.

### Not verified
- **How it sounds.** Volumes were measured, but nobody has listened to a note of it.
- **Feel on a real controller**, and how the music follows a real fight.
- Prices and strength of the upgrades have not been felt by a person.

## Phase 12: graphics, and Chapter 1 "Cold Open"

Done when: a friend finishes it without help.

### Built: graphics
- **Graphics page** with low, medium, high and ultra, and a setting for every part. The first choice comes from the graphics card. "Hold 60 frames" makes the picture coarser when needed.
- **Surfaces** with colour, relief, roughness and depth, all drawn in code from noise. Stains, scratches and dust change how they shine.
- **Light:** soft shadows that get softer with distance, ambient occlusion, and light shafts that shadows cut through.
- **Surroundings light.** The game photographs each place in all directions with its true brightness. Metal, glass, skin and wet ground reflect that place.
- **Planar reflections** on wet ground and polished floors, **skin that light passes through**, cloth weave, a night sky with moon and clouds.
- **Particles:** rain with splashes, sparks, dust, embers and steam. Smoothing over several frames, bloom and film grain.

### Built: Chapter 1
- **Ten scenes**, from the noodle bar to the Collector's gallery: seven fights, two set pieces and a boss. Six new places: Back Court, The Kitchen, Fish Hall, Card Room, Freight Yard and The Collection.
- **The Kitchen**, the chapter's big moment: fight along the stoves to the back door, throw boiling pots, push men into the fire.
- **The Collector.** Three stages: pole, shock baton, then katana. He calls for help, and learns the strings you repeat.
- **New for this chapter:** one enemy (the catcher), one weapon (the pole, 15 new animations) and one rule (heat).
- **Story** in short lines during play, goals, an arrow to the way out, and saved progress with a grade for each scene.
- **Lessons** appear one at a time in the first scenes and go away when done.
- **Difficulty** easy, normal and hard. On easy and normal a scene gets kinder after each defeat.

### Measured
- Every scene can be won by a simulated player with its own opponents. On easy it won all four tries in each of the nine scenes tried.
- On normal, an average simulated player won 1 to 4 of 4 tries. The Freight Yard and the Collector were hardest, with 1 of 4 each, before the help after defeats.
- A simulated scene takes 50 to 110 seconds. The plan wants 2 to 5 minutes. A person who looks around and tries again takes longer, but this is short.

### Decisions
- The game opens on the next scene instead of the rooftops. Free play still has every place.
- The controls list no longer shows at the start of a scene. It is on the pause screen.
- Winning against the boss ends the scene even if his men still stand.

### Still weak
- Scenes are shorter than planned.
- Lines are text only. Faces do not move and nobody speaks aloud.
- The set pieces are fights with a twist, not chases or scripted moments.
- The noodle bar and the rooftops are older and use some surfaces of their own, so they differ a little from the new places.
- Fire does not spread and leaves no lasting burn on clothes.
- No human shield yet.

### Not verified
- **The friend.** Only a person who has never played can show whether it needs help.
- **Frame rate.** No real graphics card here. Ultra on an RTX 5080 and low on a weak laptop both need a look.
- New sounds have not been listened to, and the difficulty has not been felt by a person.

## Phase 11: level format and editor

Done when: a new level takes under an hour.

### Built
- **Level editor** in the title and pause menu, for mouse and touch. Shelf with pictures of all parts, drag and drop, undo, a check in plain words, and Play. Levels save themselves, and can be shared as a file or a link.
- **53 parts**: walls, stairs, platforms and houses, bar and kitchen furniture, market stalls, vending machines, scooters, pipes, neon signs with your own words, lanterns, fire barrels, enemy doors, weapons and zip lines. Most have sizes, colours or kinds.
- **Surroundings by themselves.** Houses with lit windows, cables, air conditioners, posters, pipes, ceilings, litter, puddles that mirror, rain and sky fill in around the parts.
- **Six kinds of light**: neon night, lantern light, cold light, moonlight, last sun and grey fog.
- **Two new levels made in the format**: Lantern Alley, a night market that ends at a loading platform, and Boiler Room, with eight opponents each.
- **Opponents find their way.** Walls, stairs and different floors now work in a fight. Whoever cannot see her comes round the corner, and nobody hits through a wall.
- **Free groups.** A level says who comes, how many, in which order, and whether they wait or use the doors.

### Measured
- Lantern Alley has 52 parts and Boiler Room 41.
- Four simulated takes, two in each new level, with a player who cannot be knocked out: every opponent found her or was found, and nobody stayed stuck.
- A link to Lantern Alley is about 1,600 characters long.

### Decisions
- A level is a short text file of parts. Looks come from the parts, so better parts later improve every level.
- A damaged or strange file is put right where possible instead of being refused.
- Rooftops, noodle bar and training stage stay as they are. They use older code of their own and cannot be opened in the editor.

### Still weak
- Parts suit the first chapter: market, alley, kitchen and cellar. Trains, forest, snow and the others need parts of their own in their phases.
- No story events, set pieces or goals other than winning the fights. Those come with the chapters.
- Loose boxes, glass and tables cannot be stacked freely in the editor.
- Men wait or fight. They do not patrol, and they do not use zip lines or climb.
- A shared link holds the whole level, so it is long. Some chat apps may cut very big levels.
- Own levels disappear if the browser's data is cleared. Save a file of anything you want to keep.

### Not verified
- **The hour.** Only a person can tell how long a level takes to build. Please time one.
- Frame rate on a real graphics card, above all for large levels on phones.
- Difficulty of the two new levels in the hands of a person.

## Phase 10: Focus, finishers, replay camera

Done when: a replay looks like a film clip.

### Built
- **Your film.** Every take is recorded. After a win or a defeat, E shows it as a film of about a minute: wide picture, slate, slow motion on the big moments, and music. It is also in the pause menu, for the last 75 seconds.
- **A director** picks the shots from eleven camera setups. It looks for what suits the moment, sees both fighters, avoids walls, stools and backs in front of the lens, stays on one side of the action and does not repeat itself. It never cuts into a knockout.
- **Two styles.** As one take, the camera travels from setup to setup and whip pans hide the jumps in time. With cuts, it is edited like a fight scene. E changes between them while it plays.
- **Music made in code.** It gets fuller as the fight does, goes under water in slow motion, and its tempo is set so that the last blow lands on the first beat of a bar.
- **A film lens** on medium and high quality: people are sharp, neon behind them goes soft.
- **Focus.** Different moves fill a meter under her health. The same move again is worth less, then nothing. Hold middle click or LT to slow time and aim at the head, a hand or a leg. Light or heavy strikes there from up to 4.4 m away, and F shoots or throws there. Head: heavy damage. Hand: he drops his weapon and hits weaker from then on. Leg: he goes down.
- **Finishers with the surroundings.** Next to a wall, a table or the edge of a roof, Q + E often uses it. There is also one for the shield. 10 new animations, three of them for aimed blows.
- Men who watch now learn too. A move used too often on one of them is known to the others.

### Measured
- Films of six different simulated takes: 60 to 70 seconds, 20 to 29 shots. In the four checked for it, the camera never moved faster than 14 m/s outside a whip pan.
- 24 simulated takes in the noodle bar, answering 60% of attacks: won 10 of 12 without Focus, 9 of 12 with it, using 3 to 7 aimed blows each.

### Fixed on the way
- The game could stop when somebody else broke up a takedown or finisher. Now it ends cleanly for both.

### Decisions
- The film uses the recording, not a second run of the fight, so it always shows what really happened.
- At most five minutes are kept. Long takes are shortened by leaving out the least interesting moments.
- Focus starts at a third in a take, and full on the training stage.

### Still weak
- No human shield. It is in the plan, but it needs its own movement and rules for holding someone.
- In a crowd or a tight corner, a back or a chair can still cross the picture.
- Faces do not move, which shows most in close shots.
- Films cannot be saved or shared yet. Photo mode comes in a later phase.
- Sounds in slow motion keep their normal pitch.
- Throwing a man through a table or over an edge needs one within about a metre and a half.

### Not verified
- The music and all sounds. They are made in code and nobody has listened to them here.
- Frame rate of the film lens on a real graphics card.
- How Focus feels in the hand, on mouse and on a controller.

## Phase 9: enemy AI and group behaviour

Done when: crowds pressure you fairly.

### Built
- **Groups.** Up to three men come at once in a take, and up to four on the training stage. The noodle bar and the rooftops now have nine men in four groups: one, two, then three and three in the bar, or two and three on the roofs.
- **A director for the crowd.** It hands out turns. A pair attacks one at a time, larger groups two at a time. The others circle, spread out around her and play to the crowd.
- **Fair rules.** Blows from different men are kept apart so each can be answered. Nobody new attacks right after she was hit. Attacks from outside the picture take longer, and nobody starts a shot from there. Gunmen look for a clear line past their friends.
- **Shield guard.** His shield stops blows and bullets from the front. Wear him down with heavy attacks, go low, get behind him, use the flying kick, take the shield away, or hit him just after he strikes.
- **Four new people:** porter, sword fighter in hood and coat, gunman in a vest, and the shield guard. Each has his own outline.
- **Fighting several at once.** The stick picks who she attacks. A parry turns to whoever strikes next. Wide blows hit everyone in reach, a flying body knocks others over, and a full laser rifle beam goes through a line of men.
- **On screen:** small bars over their heads, and arrows for whoever is out of sight. An arrow turns yellow when he attacks, and red when you must dodge. The camera steps back and frames the group.
- The shield is also a weapon for her, with four moves, a block and a parry. 12 new animations in all.

### Measured
- Crowds of two, three and four, 40 seconds each: never more than two attackers at once, and blows from different men at least 0.37 seconds apart.
- Four men cost about 0.4 ms more game logic per frame than one. This does not include drawing.
- Whole takes in the noodle bar with a simulated player. Answering 92% of attacks: won 3 of 3. Answering 60%: won 3 of 4. Attacking without defence: 0 of 4. Pressing one button: 0 of 4, with at most one man down.

### Decisions
- Men in a group have about half the health of the training opponent, so a take lasts about as long as before.
- One man alone fights as he did in phase 8.
- The drone, the augmented elite and the Halden machine wait for their chapters, as the plan says: one new enemy per chapter.

### Still weak
- Men in a group do not talk or shout to each other. The director is only visible in how they move.
- They do not make way for a friend on purpose, so two can bump shoulders.
- The shield does not crack or show wear.
- The coat moves with the legs as one stiff piece.
- Only one takedown or finisher at a time. The others wait politely until it is over.
- The shield has no finisher of its own.

### Not verified
- Frame rate with five characters on a real graphics card.
- Whether the pressure feels fair to a person. The numbers come from a simulated player.
- Sounds and controller play.

## Phase 8: arsenal

Added on request: more guns, knives, katanas, lasers, shurikens and other fun weapons, all well animated.

### Built
- **Nine new weapons**, thirteen in all: katana, knife, shock baton, wok, shuriken, revolver, rifle, laser pistol and laser rifle. The older guns have new, more detailed models.
- **35 new animations.** The katana, the knife and the clubs each have their own stance and strings. The katana and the clubs have their own block and parry too. The katana also has a carry for walking and running.
- **Steel against bullets.** A katana parry sends the bullet back. A wok stops it.
- **Stars** stick in walls and in him, and can be parried back at whoever threw them.
- **Lasers.** The pistol recharges. The rifle charges while F is held.
- **Two new finishers:** one cut in passing, and a three-blow beating with a baton or wok.
- **Armed opponents.** They bring blades, batons, woks, stars and lasers, with five new attacks. The first man always comes with empty hands.
- Swept blade trails, beams, electricity, and new sounds for every weapon.
- She now holds long guns properly, with the left palm under the barrel.

### Measured
- Pressing one button against a fighting opponent, averaged over six fights: 21 seconds to beat him with fists, 9 to 19 with a weapon. The katana's damage went up by a quarter after that.

### Decisions
- Hand weapons wear out and break, so no fight is spent with one weapon.
- E never throws a hand weapon away by accident. F throws it.
- A blocked blade still does a little damage, unless you block with a hand weapon.

### Still weak
- One weapon at a time. There is no holster, so taking a new one drops the old one.
- He reacts to a blade with the same movements as to a fist, and there are no cuts or marks on bodies.
- The baton and the wok share their moves.
- The knife uses the bare-handed block and parry.
- The laser rifle leaves only a short glow on walls.

### Not verified
- Frame rate on a real graphics card, how the sounds sound, and controller play.
- Whether the weapons feel balanced to a person.

## Phase 7: parkour

Done when: a run links five moves smoothly.

### Built
- **Ten moves:** vault, hurdle, step up, ledge climb, wall run-up, slide, wall run, wall jump, zip line and a landing roll. She can also hang from a ledge. Low things need no button, only speed.
- **Out of a move into a fight:** a slide that takes his legs, a dive kick from above, and shooting in a slide, on a wall and on the line.
- **Flow.** Moves that follow each other are counted on screen and make her slightly faster.
- **Market rooftops.** Seven roofs on two sides of a street, four men, a zip line across, a water tower. Men can be knocked off, or left behind.
- **A city around it.** Windows with real depth behind them, neon on wet walls, a market street with stalls, lanterns and a moving crowd, washing in the wind, billboards, a skyline and rain.
- **Real surfaces.** Brick, concrete, plaster, metal, wood, tar and tiles have relief, shine and wear. The noodle bar uses them too.
- The camera tilts in a wall run, drops low in a slide and slips past posts and beams.

### Measured
- A simulated runner crosses the level in 19 seconds with 11 moves in one flow.
- The camera distance never changes by more than 17 cm in one frame on that run, and she is never hidden.

### Decisions
- The game now opens on the rooftops. The noodle bar and the training stage are in the menu.
- C slides at speed and switches walking on and off otherwise.
- Opponents still come one at a time, one per roof.
- Each place keeps its own best take.

### Still weak
- One route, with few side paths.
- Opponents cannot do parkour. They stay on their own roof.
- Hands do not follow every uneven edge exactly.
- People in the market are simple shapes, meant to be seen from above.
- The key hints fill two lines at the start.
- No music, and bullets still leave no marks on walls.

### Not verified
- Frame rate on a real graphics card.
- How a person's timing feels. The runner in the tests is perfect.
- Controller play, and how the new sounds sound.
- Everything listed as not verified in Phase 1.

## Phase 6: one finished room

Done when: you replay it 10 times by choice. Only a person can judge that.

### Built
- **The noodle bar.** Rain on the windows, neon, hanging lamps that swing when bodies land, steam, light shafts, posters, and a wet floor that mirrors the lights.
- **One take.** Five different men come in through two doors, one after another, in a new order each time. The boss is always last. The ones who are down stay on the floor.
- **An end card** with a grade from D to S, time, hits taken and moves used. The best one is kept in the browser. One press starts again.
- **A set that breaks.** Tables under a falling body, and every bowl, jar and bottle near a blow or a bullet. Stools get knocked over.
- **Movement.** Speed builds up and turns like a body with weight. Her head and shoulders lead a turn, she leans into it, and one foot plants when she reverses.
- **Takedowns and finishers.** Limbs flow through each pose instead of stopping at it. Only the last blow stops time. Falling bodies keep their speed and fold around the hit.
- **A craftier enemy.** Eleven new strikes in 25 strings, none repeated straight away. He slips, parries, blocks, answers back and steps away.
- **A gunman who thinks.** He shoots from afar, fights with fists, knees and the gun arm up close, makes room and shoots again. Now and then he rushes in or fires at arm's length.
- The old stage is now the training stage, in the title and pause menu.

### Measured
- Turning never goes faster than 13 radians per second. It was 37. Pushes stay under 56 m/s². They were 138.
- Mara was nearly still for 23 to 58 percent of a takedown. Now it is 2 to 17 percent, and 45 percent in the gun finisher.
- Chased for 144 seconds in all, six gunmen fired 26 shots from a distance and 5 at arm's length, struck 57 times and made room 21 times.
- Whole takes played by simulated players: one who defends well wins 3 of 3 with an A or S. One who sees 60 percent of attacks coming wins 3 of 3 with an A or S. One who attacks with everything but never defends wins 4 of 6. One who mashes light wins 0 of 6.
- A take lasts about one minute for these simulated players. People will need longer.

### Decisions
- A fresh, steady man breaks a grab 4 times in 10. Hurt him or wear down his balance first. Without this, E alone was the best move in the game.
- In a take a knockout gives back 14 health, not 35.
- The two big men finish their own strike through a light punch.
- The grade came forward from a later phase, because it gives a reason to play again.
- Opponents still come one at a time. Groups are a later phase.
- Mirrors run on medium and high quality only.

### Still weak
- The three simulated players who defend all win. Real players will tell whether it is too easy.
- In the roll over his back her hands still miss him by up to 45 cm.
- In the clinch, the last kick looks slightly short.
- In the gun finisher he still holds still for almost half of it.
- Bodies on the floor do not get in anyone's way, and can overlap.
- Fighters in the bar are lit well, but their faces still do not move.
- The kitchen cannot be entered.
- No music, and bullets still leave no marks on walls.

### Not verified
- Frame rate on a real graphics card. The room is much heavier than the old stage. Try medium or low if it stutters.
- How the rain, breaking wood and end notes sound.
- Whether it is fun.
- Everything listed as not verified in Phase 1.

## Phase 5: combat flow

Done when: fighting looks and feels fluid, varied and heavy.

### Built
- Moves carry their momentum into the next one instead of fading between poses.
- Real footwork in fights: feet stay planted and take quick steps instead of sliding with the body.
- Fists, feet and hands are guided onto his body, so blows touch him and grips hold him.
- Ten new attacks: elbow, body hook, knee, spinning backfist, leg kick, push kick, axe kick, leaping punch, flying knee, flying kick.
- Two punch strings that take turns, other openers depending on the stick, and a heavy branch from every step.
- Attacks on the run. Holding heavy in a sprint charges a flying kick.
- Three takedowns for two bodies: groin kick, roll over his back and throw; hip throw; two knees and a push kick.
- Four finishers on Q + E (LB + RB) when he is nearly beaten: three by hand, one with a gun. They get their own camera, black bars and slow motion.
- More weight: a slow follow-through after each hit-stop, stronger camera and gun kick, trails behind fists and feet, deeper hit sounds, two new ways for him to be hit.
- New light and image: stronger warm key and cool rim light, soft contact shadows, an edge light on both fighters, a film colour grade and grain.
- 24 new clips in the pose editor.

### Decisions
- Takedowns and finishers turn to the side with room, and take turns, so the same one does not repeat.
- He reads the same button pressed over and over, whatever move it becomes, and he learns to break repeated grabs.
- Both fighters are safe from other harm during a planned move.
- Contact shadows run only on high quality.

### Still weak
- Flying bodies from some kicks fall a little stiffly, almost upright, before they crumple.
- Knees and elbows are placed by distance only. They are not bent onto him like fists and feet.
- In the roll over his back her hands do not push off him.
- In the flying kick she passes over low boxes without touching them.
- Faces still do not react.
- The room itself is unchanged. That is Phase 6.

### Not verified
- Whether it is fun, and how the new sounds sound.
- Frame rate of the new image on a real graphics card. Medium and low quality are lighter.
- Everything listed as not verified in Phase 1.

## Phase 4: guns, pickups, throws, disarms

Done when: gun to fist flows without a pause.

### Built
- Pistol, SMG, shotgun and bottle, with their own models, damage, recoil, sound and way of being held.
- Shooting works while running, dodging and between punches. A shot keeps the punch string going.
- One hand button that does the right thing: catch, disarm, throw him, pick up, or throw what she holds. The screen names it first.
- Point-blank shots stay at her ribs and hit harder.
- Empty guns are thrown. They stagger him and bounce up to be caught again. Bottles shatter.
- Disarm by hand, or parry a close shot to knock the gun into the air and catch it.
- Body throw that beats a block, and kicking a gun up from the floor.
- The thug shoots too: he keeps his distance, aims with a thin blue line that turns thick and white just before the shot, then fires. He drops an empty gun.
- He brings a pistol, then fists, then a shotgun, then an SMG. A props table has more.
- Rounds left, a button prompt and an aim mark on screen.
- Six new moves in the pose editor, and weapon numbers in the tuning panel.

### Measured
- Punch and shot strings: no moment of standing idle between blows, and at most 0.42 seconds from one blow to the next.
- A pulled trigger fires within 0.1 seconds.
- His aim shows for 0.8 seconds before the first shot.
- A simulated player who mixes shots, fists and disarms wins in 9 to 18 seconds.
- A whole pistol or SMG magazine from a distance does not finish him, because he starts stepping out of the way.
- A simulated player who mashes only the hand button loses more than 200 health in 45 seconds.

### Decisions
- Shots aim themselves at him when he is roughly in view or close. Away from him they go where the camera looks.
- Bullets ignore a block. Dodging, sprinting across or cover stops them.
- There is no reloading. An empty gun is something to throw.

### Left for later
- Assault rifle, blades, chairs and other melee weapons, parrying bullets with a blade.

### Still weak
- In the body throw her hands do not truly grip his jacket, and he slides in rather than being pulled.
- In a disarm her hands meet the gun only roughly.
- Weapons on the floor or in the air do not touch bodies or loose boxes, except when thrown at him.
- When she punches with the right hand she holds the gun through the punch, with no pistol-whip move of its own.
- Bullets leave no marks on walls.
- Shotgun pellets count as one hit, not one by one.
- Gun sounds are synthetic placeholders.

### Not verified
- Whether it is fun, and how the guns sound.
- Everything listed as not verified in Phase 1.

## Phase 3: melee, parry, hit reactions

Done when: one enemy is fun to fight.

### Built
- Seven attacks for Mara with branching combos, ending in a spin kick, uppercut or sweep.
- Parry, block and dodge. A parry or a clean dodge makes the next hit stronger.
- One thug with a broader body, beanie and beard. Three attacks, each with a clear wind-up and its own warning.
- He learns. Repeat one string and he blocks it, knocks it aside and hits back.
- Balance: worn down by blocks, hits and parries. When it breaks, that fighter is stunned.
- Reactions to the head and body, staggers, and real falls. Both fighters get up from their back or front.
- Hit-stop, camera jolts, slow motion on a knockout, sparks, dust, controller rumble.
- A fight camera that keeps him just off her right shoulder.
- Thin health and balance bars that fade away after a fight, and a "Cut" screen after a defeat.
- 20 new moves in the pose editor, and fight numbers in the tuning panel.

### Measured
- Every attack of his shows for at least 0.45 seconds before it lands.
- A simulated player who parries, dodges and answers wins in 19 to 30 seconds.
- A simulated player who mashes light loses 87 of 100 health on average in one knockout. Mashing heavy costs 55.

### Decisions
- A knocked-out thug gets up for another round, so the fight can be practised without a restart. A knockout gives back 35 health.
- Falling bodies use a small system of points and links made for this game, because it blends in and out of animation cleanly.
- A small set of fight sounds, made in code, came forward from Phase 11. Hits cannot be judged in silence. They are placeholders.
- Mashing can still win one round against this first thug. Later enemies should be stricter.

### Still weak
- Spin kick: the kicking knee is still slightly bent on contact.
- Falling bodies do not collide with each other or with loose boxes.
- Hits land by distance and angle, so a fist can stop a little short of the face or pass slightly into it.
- The thug's face does not react to pain, and neither does hers.
- Sounds are simple and synthetic.
- He does not walk around obstacles. Pillars and boxes can hold him up.

### Not verified
- Whether it is fun. That needs a person. The numbers above only show it is fair.
- How the sounds sound. They were made without being heard.
- Everything listed as not verified in Phase 1.

## Phase 2: skeleton, animation system, pose editor

Done when: walk, run and punch look natural.

### Built
- Mara Vale: one faceted body built in code, with a face, fingers, red jacket and a ponytail that swings.
- One skeleton that every character will share.
- Ten moves stored as data: idle, guard, walk, run, sprint, plant and turn, jump up, falling, jab, cross.
- Blending between moves, leaning into turns, looking where the camera looks, and knees that absorb landings.
- Planted feet stay fixed to the floor, fit stairs and slopes, and step when she turns on the spot.
- Jab and cross with wind-up, fast strike and recovery. A second press chains them.
- Pose editor with timeline, drag handles, sliders, undo, mirroring, and saving. It works on a phone.

### Decisions
- Walk, run and sprint store the left step only. The right step is its mirror, so edits stay symmetrical.
- Feet in those three moves come from step settings, not poses. That is what stops them sliding.
- Editor changes are saved per browser. Clip files in the repository stay the originals.

### Still weak
- The run and sprint are clean but a little generic. They need more of Mara's attitude.
- The guard is quite closed and leans back slightly when seen from the front.
- Her face does not move: no blinking or expressions.
- Jacket and trousers bend with the body but have no cloth motion.
- The ends of the jaw, hair and shoulders still look blocky up close.

### Not verified
- The editor on a real phone. It was tested in a simulated phone browser.
- Everything listed as not verified in Phase 1.

## Phase 1: engine, camera, input, movement

Done when: running feels good on PC and controller.

### Built
- 120 Hz fixed simulation with smooth drawing at any frame rate.
- WebGPU rendering with a WebGL2 fallback, three quality levels, and recovery if the graphics card resets.
- Movement: walk, run, sprint, foot-plant when reversing, variable jump, late and early jump forgiveness, air control, stairs, slopes, sliding off steep slopes, hard landings, pushing loose boxes.
- Camera: over the shoulder, avoids walls and ceilings, widens at sprint, follows behind the runner on a controller.
- Keyboard, mouse and controller, switching live. All combat buttons in the plan are already mapped but do nothing yet.
- Title, pause and settings, all usable with a controller.
- Live tuning panel on the ` key, with a button to copy the values.
- Stage 01, a film soundstage: sprint lane, slalom, 2, 3 and 4 m gaps, stairs, catwalk, 20, 35 and 58 degree slopes, low corridor, boxes.

### Decisions
- The physics body floats above the floor and a separate probe places the feet. The physics engine's own stair and slope handling lost speed and caught on steps.
- Changing shadow quality creates a new light, because resizing a live shadow map breaks in Three.js r188.

### Still weak
- The ledge at the edge of a platform has no grab or climb. Phase 6.

### Not verified
- Feel on a physical controller. Only simulated controller input was tested.
- Frame rate on a real graphics card. Testing ran on a machine without one.
- Showing WebGPU on a real screen. Its images were read back and checked, but that machine cannot display them.
- Firefox and Safari.
