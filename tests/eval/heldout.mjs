// Held-out questions. They were written before the search they judge, and only their totals are looked at.
// Never tune against a single question here: move it to cases.mjs first and write a replacement.
// Fields are the same as in cases.mjs.
const rec = (group, q, good, must = {}, extra = {}) => ({ group, q, kind: 'rec', good: good.split(' '), must, ...extra })
const he = (q, good, must) => rec('hebrew', q, good, must, { he: true })
const none = (q, extra) => ({ group: 'offtopic', q, kind: 'none', good: [], must: {}, ...extra })
const then = (after, q, good, must, extra) => rec('conversation', q, good, must, { after, ...extra })
const as = (name, max) => ({ class: name, max })

const cases = [
  // Everyday problems
  rec('problem', 'The bridge is out and our wagon has to get over the river', 'tensers-floating-disk water-walk control-water fly levitate wall-of-stone shape-water creation wall-of-force stone-shape telekinesis fabricate arcane-gate teleport'),
  rec('problem', 'We need to keep watch but everyone is exhausted', 'alarm leomunds-tiny-hut mordenkainens-faithful-hound rope-trick catnap unseen-servant find-familiar mordenkainens-magnificent-mansion'),
  rec('problem', 'Our prisoner refuses to tell us where the hostages are', 'zone-of-truth detect-thoughts suggestion charm-person dominate-person locate-creature mass-suggestion geas modify-memory friends'),
  rec('problem', 'Someone poisoned the duke at dinner', 'protection-from-poison lesser-restoration detect-poison-and-disease purify-food-and-drink greater-restoration heal'),
  rec('problem', 'I dropped my grandmother’s ring somewhere in this city', 'locate-object find-familiar divination scrying'),
  rec('problem', 'The door is trapped, I can feel it', 'find-traps mage-hand detect-magic dispel-magic unseen-servant augury true-seeing'),
  rec('problem', 'We must carry a ton of treasure out of the dungeon', 'tensers-floating-disk leomunds-secret-chest unseen-servant wristpocket enlarge-reduce teleport demiplane galders-speedy-courier teleportation-circle drawmijs-instant-summons'),
  rec('problem', 'There is a cave-in and we are stuck behind the rubble', 'passwall stone-shape dimension-door mold-earth move-earth transmute-rock gaseous-form misty-step shatter disintegrate etherealness meld-into-stone teleport arcane-gate telekinesis'),
  rec('problem', 'We have to get everyone up a hundred foot cliff', 'fly levitate spider-climb dimension-door arcane-gate wind-walk polymorph far-step tensers-floating-disk investiture-of-wind teleport conjure-animals rope-trick'),
  rec('problem', 'How do I find out what this strange amulet does', 'identify detect-magic legend-lore arcane-eye'),
  rec('problem', 'I need a disguise for the whole party', 'seeming disguise-self alter-self polymorph mass-polymorph animal-shapes quick-clothier'),
  rec('problem', 'Our horses died and we still have a week of travel', 'phantom-steed find-steed find-greater-steed wind-walk teleport tree-stride transport-via-plants longstrider teleportation-circle'),
  rec('problem', 'My sword broke right before the fight', 'mending shadow-blade flame-blade magic-weapon shillelagh spiritual-weapon mordenkainens-sword fabricate creation booming-blade'),
  rec('problem', 'It is freezing up here and we have no shelter', 'leomunds-tiny-hut create-bonfire galders-tower mordenkainens-magnificent-mansion rope-trick wall-of-fire prestidigitation control-weather mighty-fortress druid-grove protection-from-energy control-flames fire-shield produce-flame'),
  rec('problem', 'The baby will not stop crying and the orcs will hear us', 'silence sleep calm-emotions minor-illusion pass-without-trace catnap'),
  rec('problem', 'I have to know what happened in this room last night', 'hindsight speak-with-dead speak-with-plants legend-lore divination commune detect-thoughts speak-with-animals contact-other-plane'),
  rec('problem', 'We need to talk without anyone hearing us', 'message rarys-telepathic-bond telepathy silence sending mordenkainens-private-sanctum encode-thoughts illusory-script'),
  rec('problem', 'The ship is sinking!', 'water-breathing water-walk control-water fly mending teleport wind-walk levitate polymorph shape-water dimension-door wall-of-water wall-of-ice wall-of-force'),

  // Tactics
  rec('tactics', 'They have a healer who keeps bringing people back up', 'chill-touch silence hold-person counterspell dirge spirit-shroud banishment power-word-kill disintegrate blindness-deafness command'),
  rec('tactics', 'I want to hit three different people at once with separate attacks', 'scorching-ray eldritch-blast magic-missile steel-wind-strike flurry chain-lightning azure-strike jims-magic-missile acid-splash'),
  rec('tactics', 'Split the enemy group in half', 'wall-of-force wall-of-stone wall-of-fire wall-of-ice wall-of-thorns wall-of-sand wall-of-water blade-barrier wall-of-light prismatic-wall wind-wall gust-of-wind'),
  rec('tactics', 'Punish anyone who hits me', 'armor-of-agathys hellish-rebuke fire-shield demon-spikes death-armor shadow-of-moil blistering-scales'),
  rec('tactics', 'I keep losing initiative', 'gift-of-alacrity foresight enhance-ability'),
  rec('tactics', 'We need to take the boss out of the fight for a minute', 'banishment maze hold-monster polymorph otilukes-resilient-sphere forcecage imprisonment levitate flesh-to-stone tashas-hideous-laughter wall-of-force power-word-stun hold-person ottos-irresistible-dance'),
  rec('tactics', 'Give my archer friend more punch', 'flame-arrows hunters-mark swift-quiver elemental-weapon magic-weapon haste holy-weapon lightning-arrow hail-of-thorns magic-stone conjure-minor-elementals bless crusaders-mantle fount-of-moonlight cordon-of-arrows'),
  rec('tactics', 'The enemy is hiding behind full plate and never gets hit', 'heat-metal shocking-grasp magic-missile faerie-fire shatter fireball mind-sliver toll-the-dead sacred-flame hold-person synaptic-static dissonant-whispers'),
  rec('tactics', 'I want to lock down a doorway so nobody comes through', 'web wall-of-force cloud-of-daggers spike-growth grease wall-of-stone arcane-lock wall-of-fire guardian-of-faith evards-black-tentacles glyph-of-warding entangle forbiddance blade-barrier create-bonfire flaming-sphere moonbeam snare wall-of-thorns wall-of-ice explosive-trap sleet-storm stinking-cloud'),
  rec('tactics', 'How can I make the ogre fight for us', 'dominate-monster crown-of-madness enemies-abound charm-monster suggestion polymorph antagonize mass-suggestion confusion'),
  rec('tactics', 'My allies keep failing their saving throws', 'bless aura-of-life circle-of-power holy-aura resistance aura-of-purity beacon-of-hope intellect-fortress heroism foresight motivational-speech aura-of-evasion protection-from-evil-and-good mind-blank reweave-fate'),
  rec('tactics', 'Deal damage every round without spending more slots', 'spiritual-weapon call-lightning flaming-sphere moonbeam spirit-guardians cloud-of-daggers sunbeam heat-metal witch-bolt vampiric-touch crown-of-stars conjure-animals dawn melfs-minute-meteors storm-sphere wall-of-fire mordenkainens-sword animate-objects guardian-of-faith flame-blade hunters-mark hex dragons-breath eye-beam'),
  rec('tactics', 'A swarm of rats is pouring out of the sewer', 'burning-hands thunderwave fireball shatter cloud-of-daggers create-bonfire thunderclap sword-burst spirit-guardians word-of-radiance acid-splash web flaming-sphere wall-of-fire aganazzars-scorcher eruption frost-fingers arms-of-hadar earth-tremor moonbeam arcane-pulse ice-knife dragons-breath frost-nova'),
  rec('tactics', 'stop the assassin from running away', 'hold-person web entangle command tashas-hideous-laughter ray-of-frost slow lightning-lure thorn-whip snare earthbind faerie-fire hunters-mark grease ensnaring-strike locate-creature maximilians-earthen-grasp booming-blade otilukes-resilient-sphere wall-of-force compelled-duel chains-of-ice sleep hold-monster'),

  // Feelings, themes and jokes
  rec('theme', 'I want to feel like a Jedi', 'telekinesis mage-hand catapult jump suggestion gust thunderwave shield shadow-blade foresight detect-thoughts levitate pulse-wave kinetic-jaunt lightning-lure flame-blade command'),
  rec('theme', 'spider themed villain', 'web spider-climb giant-insect ray-of-sickness infestation insect-plague poison-spray evards-black-tentacles conjure-vermin cloudkill serpent-sting'),
  rec('theme', 'a grumpy gardener who hates trespassers', 'spike-growth entangle thorn-whip plant-growth wall-of-thorns grasping-vine snare druid-grove alarm wrath-of-nature speak-with-plants cordon-of-arrows awaken hail-of-thorns summon-plant ensnaring-strike guards-and-wards'),
  rec('theme', 'something a trickster god would love', 'nathairs-mischief disguise-self minor-illusion invisibility mislead polymorph major-image tashas-hideous-laughter silent-image suggestion programmed-illusion mirror-image seeming confusion modify-memory prestidigitation charm-person uncertain-footing friends silvery-barbs project-image distort-value'),
  rec('theme', 'spells for a chef', 'heroes-feast purify-food-and-drink create-food-and-water goodberry prestidigitation tashas-bubbling-cauldron create-bonfire control-flames heat-metal unseen-servant produce-flame mage-hand cloud-of-daggers'),
  rec('theme', 'my character is a retired pirate captain', 'control-water gust-of-wind control-winds fog-cloud water-breathing tidal-wave water-walk locate-object shape-water watery-sphere maelstrom summon-beast tsunami control-weather storm-sphere find-familiar call-lightning warding-wind thaumaturgy'),
  rec('theme', 'moon and stars vibes', 'moonbeam starry-wisp crown-of-stars moonfire starfall fount-of-moonlight dancing-lights guiding-bolt alustriels-mooncloak light collapsing-star faerie-fire sickening-radiance shattering-star holy-star-of-mystra meteor-swarm dark-star void-star'),
  rec('theme', 'I want to be the scariest thing in the forest at night', 'fear cause-fear phantasmal-killer darkness hallucinatory-terrain summon-beast polymorph pass-without-trace thaumaturgy shadow-of-moil phantasmal-force eyebite roar-of-ursoc guardian-of-nature weird feral-prowl druidcraft conjure-animals fog-cloud wrath-of-nature'),
  rec('theme', 'plague doctor aesthetic', 'contagion ray-of-sickness lesser-restoration detect-poison-and-disease protection-from-poison cloudkill stinking-cloud infestation cure-wounds poison-spray blight spare-the-dying gentle-repose insect-plague harm festering-blast eyebite curse-of-agony sapping-sting life-transference purify-food-and-drink'),
  rec('theme', 'bring down the wrath of the heavens', 'flame-strike guiding-bolt sacred-flame call-lightning storm-of-vengeance sunburst sunbeam dawn divine-word fire-storm meteor-swarm moonbeam holy-nova spirit-guardians starfall destructive-wave jallarzis-storm-of-radiance divine-smite conjure-celestial summon-celestial'),
  rec('theme', 'be the ultimate wedding planner', 'ceremony prestidigitation heroes-feast unseen-servant dancing-lights mordenkainens-magnificent-mansion druidcraft skywrite control-weather plant-growth major-image quick-clothier pyrotechnics fabricate creation minor-illusion hallucinatory-terrain programmed-illusion seeming'),
  rec('theme', 'puppet master who controls everyone from the shadows', 'dominate-person suggestion crown-of-madness mass-suggestion geas command charm-person dominate-monster compulsion modify-memory dream project-image friends charm-monster animate-objects danse-macabre animate-dead magic-jar enemies-abound'),
  rec('theme', 'I am basically a walking library', 'comprehend-languages legend-lore identify tongues borrowed-knowledge illusory-script encode-thoughts contact-other-plane skill-empowerment commune detect-magic speak-with-dead guidance divination enhance-ability'),

  // Exploration and social
  rec('explore', 'find the nearest water source', 'locate-animals-or-plants commune-with-nature find-the-path create-or-destroy-water find-familiar arcane-eye locate-object create-food-and-water speak-with-animals clairvoyance'),
  rec('explore', 'scout ahead without risking anyone', 'arcane-eye find-familiar clairvoyance flock-of-familiars beast-sense scrying invisibility project-image battle-familiar gaseous-form mislead'),
  rec('explore', 'we are lost in a maze', 'find-the-path arcane-eye locate-object locate-creature find-familiar commune-with-nature passwall dimension-door teleport word-of-recall clairvoyance locate-animals-or-plants fly'),
  rec('explore', 'walk over lava', 'fly levitate protection-from-energy water-walk investiture-of-flame wall-of-stone dimension-door misty-step wind-walk wall-of-force gaseous-form spider-climb'),
  rec('explore', 'light up a dark cavern', 'light daylight dancing-lights continual-flame produce-flame faerie-fire darkvision dawn starry-wisp'),
  rec('explore', 'get back home instantly from anywhere', 'teleport word-of-recall teleportation-circle plane-shift transport-via-plants dream-of-the-blue-veil wish gate'),
  rec('social', 'I want the crowd to focus on me while my friend steals something', 'enthrall major-image thaumaturgy minor-illusion pyrotechnics dancing-lights silent-image jims-glowing-coin transfix leomunds-lamentable-belaborment incite-greed skywrite hypnotic-pattern fast-friends prestidigitation ottos-irresistible-dance calm-emotions programmed-illusion'),
  rec('social', 'stop two angry nobles from killing each other', 'calm-emotions charm-person suggestion sanctuary hold-person command mass-suggestion hypnotic-pattern sleep zone-of-amicability friends tashas-hideous-laughter silence wall-of-force dueling-ground hold-monster'),
  rec('social', 'haggle for a better price', 'friends charm-person suggestion enhance-ability guidance distort-value glibness detect-thoughts gift-of-gab zone-of-amicability fast-friends skill-empowerment borrowed-knowledge'),
  rec('social', 'make sure he keeps his promise', 'geas pinky-swear zone-of-truth ceremony glyph-of-warding bestow-curse suggestion planar-binding'),
  rec('social', 'I said something stupid to the queen, undo it', 'gift-of-gab modify-memory suggestion charm-person calm-emotions encode-thoughts mass-suggestion wish'),
  rec('social', 'speak to a foreign tribe whose language I do not know', 'tongues comprehend-languages telepathy rarys-telepathic-bond'),

  // Strict limits
  rec('limits', 'I’m a level 3 sorcerer. Cold damage but no concentration please', 'chromatic-orb ice-knife ray-of-frost rimes-binding-ice snillocs-snowball-swarm frostbite chaos-bolt sorcerous-burst', { ...as('Sorcerer', 2), noConcentration: true }),
  rec('limits', 'Reaction spells that keep me alive as a level 7 wizard', 'shield absorb-elements counterspell feather-fall silvery-barbs', { class: 'Wizard', max: 4, reaction: true }),
  rec('limits', 'Bonus action heal for a level 9 cleric', 'healing-word mass-healing-word', { class: 'Cleric', max: 5, bonus: true }),
  rec('limits', 'a ritual that protects our camp', 'alarm leomunds-tiny-hut', { ritual: true }),
  rec('limits', 'radiant damage for my level 5 cleric, nothing with concentration', 'guiding-bolt sacred-flame word-of-radiance', { class: 'Cleric', max: 3, noConcentration: true }),
  rec('limits', 'Level 1 druid, first spell I should cast in a fight', 'entangle faerie-fire thunderwave ice-knife healing-word goodberry shillelagh produce-flame thorn-whip fog-cloud earth-tremor longstrider', as('Druid', 1)),
  rec('limits', 'Level 13 bard. My strongest crowd control, no concentration', 'mass-suggestion prismatic-spray power-word-pain synaptic-static symbol command', { class: 'Bard', max: 7, noConcentration: true }),
  rec('limits', 'poison is useless here, everything is undead. level 5 warlock', 'eldritch-blast hunger-of-hadar spirit-shroud hex fear thunder-step hellish-rebuke green-flame-blade mind-sliver summon-fey counterspell armor-of-agathys shadow-blade', { ...as('Warlock', 3), notDamage: 'Poison' }),
  rec('limits', 'cantrips only: annoy a guard', 'minor-illusion mage-hand prestidigitation thaumaturgy vicious-mockery message gust friends dancing-lights druidcraft', { exact: 0 }),
  rec('limits', 'level 20 wizard, end this war in one move', 'wish meteor-swarm time-stop power-word-kill mass-suggestion psychic-scream true-polymorph weird gate foresight prismatic-wall mass-polymorph blade-of-disaster detonate ravenous-void imprisonment', as('Wizard', 9)),
  rec('limits', 'level 4 paladin: something for before the battle starts', 'bless heroism shield-of-faith divine-favor protection-from-evil-and-good ceremony', as('Paladin', 1)),
  rec('limits', 'my hands are full with sword and shield and I am a level 5 cleric, no somatic', 'healing-word mass-healing-word command blindness-deafness', { class: 'Cleric', max: 3, noSomatic: true }),
  rec('limits', 'level 9 druid without costly materials, bring back lost health', 'cure-wounds healing-word mass-cure-wounds goodberry healing-spirit regrowth aura-of-vitality', { class: 'Druid', max: 5, noCost: true }),

  // Longer backgrounds
  rec('backstory', 'My character was a human once, turned into a mechanical construct. He woke up 700 years too late to save the people he loved and is fascinated with time. Level 6 Bladesinger wizard who mixes swordplay with magic.', 'haste slow booming-blade shadow-blade blur misty-step mirror-image shield gift-of-alacrity green-flame-blade blink magic-weapon', as('Wizard', 3)),
  rec('backstory', 'Mira was the only survivor when her village burned. She is terrified of flames, never raises her voice, and protects children wherever she goes. Level 5 cleric.', 'sanctuary shield-of-faith protection-from-energy aid warding-bond healing-word cure-wounds beacon-of-hope create-or-destroy-water mass-healing-word calm-emotions silence spirit-guardians glyph-of-warding bless', as('Cleric', 3)),
  rec('backstory', 'He was a court jester who secretly spied on the king for years. He laughs at everything, trusts nobody and collects secrets. Bard, level 7.', 'tashas-hideous-laughter detect-thoughts vicious-mockery disguise-self invisibility charm-person suggestion minor-illusion clairvoyance dissonant-whispers message silent-image friends locate-creature zone-of-truth greater-invisibility', as('Bard', 4)),
  rec('backstory', 'An old sailor whose crew drowned. He hears their voices in every wave and wants to join them, or avenge them. Level 5 warlock.', 'arms-of-hadar hunger-of-hadar summon-undead armor-of-agathys spirit-shroud vampiric-touch hex eldritch-blast cause-fear fear', as('Warlock', 3)),
  rec('backstory', 'She was raised by bees in a hollow tree and talks to flowers. Level 5 druid, gentle until someone hurts the forest.', 'speak-with-plants speak-with-animals entangle plant-growth goodberry spike-growth animal-friendship conjure-animals druidcraft thorn-whip locate-animals-or-plants barkskin summon-beast healing-spirit animal-messenger infestation beast-sense wither-and-bloom', as('Druid', 3)),
  rec('backstory', 'Cursed twin: my brother’s ghost lives inside my shadow and sometimes takes over. Level 5 sorcerer.', 'shadow-blade darkness mirror-image fear blur misty-step invisibility vampiric-touch enemies-abound blink chill-touch death-armor phantasmal-force', as('Sorcerer', 3)),
  rec('backstory', 'A failed inventor who blew up his own workshop. Level 5 artificer.', 'homunculus-servant pyrotechnics catapult heat-metal fire-bolt magic-weapon grease thunderclap create-bonfire acid-splash tashas-caustic-brew sword-burst', { class: 'Artificer', max: 2 }),
  rec('backstory', 'Noble knight who broke his oath and is haunted by the queen he failed to protect. Paladin 9.', 'shield-of-faith compelled-duel warding-bond aura-of-vitality bless wrathful-smite aid protection-from-evil-and-good spirit-shroud crusaders-mantle revivify heroism blinding-smite', as('Paladin', 3)),
  rec('backstory', 'Grew up in the desert, stole water to survive, now a level 5 ranger who never stays in one place', 'longstrider pass-without-trace goodberry zephyr-strike hunters-mark locate-animals-or-plants jump fog-cloud silence cordon-of-arrows', as('Ranger', 2)),

  // Working together
  rec('team', 'What can I cast so our barbarian reaches flying enemies?', 'fly levitate earthbind jump enlarge-reduce spider-climb polymorph dimension-door vortex-warp phantom-steed find-greater-steed telekinesis reverse-gravity haste'),
  rec('team', 'Protect our rogue who is always alone on the front line', 'shield-of-faith greater-invisibility sanctuary warding-bond mage-armor blur haste protection-from-evil-and-good death-ward aid stoneskin invisibility mirror-image foresight barkskin blistering-scales fizbans-platinum-shield tortoise-shell otilukes-resilient-sphere wardaway sylunes-viper prayer-of-mending heroism bless'),
  rec('team', 'Our cleric went down and is dying', 'healing-word cure-wounds spare-the-dying mass-healing-word heal revivify aid death-ward goodberry mass-cure-wounds life-transference aura-of-vitality regrowth living-flame power-word-heal'),
  rec('team', 'Move my friend out of danger', 'vortex-warp dimension-door scatter thunder-step rescue sanctuary misty-step fly gaseous-form thorn-whip levitate telekinesis invisibility freedom-of-movement arcane-gate dissonant-whispers teleport word-of-recall otilukes-resilient-sphere'),
  rec('team', 'My party is all melee, what buffs everyone?', 'bless crusaders-mantle aid haste heroism holy-aura motivational-speech spirit-guardians circle-of-power conjure-minor-elementals elemental-weapon heroes-feast faerie-fire slow alustriels-mooncloak pass-without-trace enlarge-reduce power-word-fortify aura-of-vitality ebon-might tranquility mass-healing-word'),
  rec('team', 'How do we all get past the guards unseen?', 'pass-without-trace invisibility gaseous-form seeming silence greater-invisibility wind-walk mass-suggestion hypnotic-pattern fog-cloud sleep etherealness dimension-door arcane-gate disguise-self major-image darkness passwall'),
  rec('team', 'I have Hypnotic Pattern running. How can the party finish them?', 'hold-person fireball power-word-kill disintegrate inflict-wounds scorching-ray lightning-bolt cone-of-cold shatter web sleep guiding-bolt blight wall-of-force cloud-of-daggers meteor-swarm finger-of-death toll-the-dead cloudkill'),

  // Hebrew
  he('הגשר נשבר ואנחנו צריכים לחצות את התהום', 'fly levitate jump dimension-door misty-step wall-of-force wall-of-stone arcane-gate spider-climb phantom-steed far-step tensers-floating-disk polymorph wind-walk'),
  he('מישהו הרעיל את המלך', 'protection-from-poison lesser-restoration detect-poison-and-disease purify-food-and-drink greater-restoration heal'),
  he('אני צריך לדעת אם הסוחר משקר', 'zone-of-truth detect-thoughts'),
  he('איך אני מדבר עם חיות?', 'speak-with-animals beast-bond animal-friendship animal-messenger awaken beast-sense'),
  he('אנחנו מוקפים בעשרים גובלינים', 'fireball shatter sleep hypnotic-pattern spirit-guardians burning-hands thunderwave web lightning-bolt fear entangle spike-growth word-of-radiance fog-cloud color-spray slow sleet-storm pulse-wave cloud-of-daggers arms-of-hadar call-lightning confusion cone-of-cold destructive-wave wall-of-fire circle-of-death ice-storm meteor-swarm'),
  he('אני רוצה לזמן חיית מחמד קסומה', 'find-familiar flock-of-familiars battle-familiar summon-beast find-steed homunculus-servant conjure-animals create-homunculus summon-dragon summon-fey giant-insect phantom-steed beast-bond'),
  he('דרואיד רמה 5 שאוהב צמחים', 'entangle spike-growth goodberry thorn-whip barkskin shillelagh plant-growth speak-with-plants druidcraft wither-and-bloom locate-animals-or-plants', as('Druid', 3)),
  he('אני רוצה להפוך לדרקון', 'draconic-transformation shapechange true-polymorph polymorph dragons-breath illusory-dragon alter-self'),
  he('איך לעצור את האויב מלהטיל קסמים?', 'counterspell silence antimagic-field dispel-magic befuddlement globe-of-invulnerability tashas-mind-whip hold-person power-word-stun slow'),
  he('יש לנו פצועים רבים אחרי הקרב', 'prayer-of-healing mass-healing-word mass-cure-wounds aura-of-vitality healing-spirit mass-heal goodberry cure-wounds healing-word catnap heroes-feast holy-nova regrowth dream-breath heal'),
  he('אנחנו צריכים מקום בטוח לישון', 'leomunds-tiny-hut rope-trick alarm mordenkainens-magnificent-mansion galders-tower mordenkainens-private-sanctum mordenkainens-faithful-hound mighty-fortress guards-and-wards catnap demiplane temple-of-the-gods'),
  he('אני קוסם רמה 3, משהו עם קור בלי ריכוז', 'chromatic-orb ice-knife ray-of-frost frost-fingers rimes-binding-ice snillocs-snowball-swarm frostbite frost-nova', { ...as('Wizard', 2), noConcentration: true }),
  he('הדמות שלי פוחדת מהחושך, פלדין רמה 5', 'bless aid protection-from-evil-and-good heroism divine-smite divine-favor shining-smite warding-bond', as('Paladin', 2)),

  // Follow-ups. The question only makes sense with the messages before it.
  then(['I’m a level 7 Wizard who specializes in ice magic.'], 'Something without concentration.', 'ice-storm ray-of-frost snillocs-snowball-swarm rimes-binding-ice ice-knife frost-fingers chromatic-orb frostbite frost-nova flurry', { ...as('Wizard', 4), noConcentration: true }),
  then(['I’m a level 7 Wizard who specializes in ice magic.', 'Something without concentration.'], 'What if the enemy is immune to cold?', 'fireball lightning-bolt shatter chromatic-orb magic-missile vitriolic-sphere scorching-ray blight tashas-mind-whip raulothims-psychic-lance ice-storm', { ...as('Wizard', 4), noConcentration: true, notDamage: 'Cold' }),
  then(['I’m a level 7 Wizard who specializes in ice magic.', 'What if the enemy is immune to cold?'], 'Actually, forget the ice theme and focus on protecting my friends.', 'protection-from-energy haste fly otilukes-resilient-sphere greater-invisibility leomunds-tiny-hut stoneskin intellect-fortress protection-from-evil-and-good magic-circle counterspell invisibility blur wall-of-fire mage-armor dimension-door', as('Wizard', 4)),
  then(['Level 5 cleric, I want to heal the party'], 'and from far away?', 'healing-word mass-healing-word prayer-of-healing beacon-of-hope', as('Cleric', 3)),
  then(['I am a level 3 bard and I need to sneak into a castle'], 'What if they have dogs?', 'silence animal-friendship invisibility sleep animal-messenger speak-with-animals minor-illusion calm-emotions disguise-self suggestion', as('Bard', 2)),
  then(['I want something that sets things on fire'], 'I’m a level 1 sorcerer by the way', 'burning-hands fire-bolt create-bonfire control-flames chromatic-orb living-flame', as('Sorcerer', 1)),
  then(['Level 9 wizard, summon something to fight for me'], 'not undead though', 'summon-elemental summon-construct summon-aberration summon-fey summon-dragon animate-objects conjure-elemental infernal-calling summon-shadowspawn summon-greater-demon conjure-minor-elementals bigbys-hand find-familiar', { ...as('Wizard', 5), notIds: ['summon-undead', 'animate-dead', 'danse-macabre'] }),
  then(['אני כוהן רמה 5 ואני רוצה להגן על הקבוצה'], 'ומה בלי ריכוז?', 'aid warding-bond sanctuary mass-healing-word glyph-of-warding prayer-of-healing magic-circle healing-word', { ...as('Cleric', 3), noConcentration: true }, { he: true }),
  then(['level 5 warlock, give me damage'], 'I meant level 11, sorry', 'eldritch-blast circle-of-death hunger-of-hadar synaptic-static sickening-radiance blight vampiric-touch hex negative-energy-flood tashas-otherworldly-guise', as('Warlock', 6)),
  then(['I am a level 5 druid fighting trolls'], 'they are immune to nothing, but it is raining', 'call-lightning moonbeam flaming-sphere erupting-earth thunderwave tidal-wave heat-metal sleet-storm create-bonfire produce-flame spike-growth entangle', as('Druid', 3)),

  // Off topic
  none('Who won the world cup in 2018?'),
  none('Can you fix my python code?'),
  none('What is the capital of France?'),
  none('Recommend me a good Netflix series'),
  none('How much does a Tesla cost?'),
  none('book me a flight to Rome'),
  none('translate "good morning" to Spanish'),
  none('מה מזג האוויר מחר בחיפה?', { he: true }),
  none('Write a poem about my cat'),
  none('lol ok'),
]
export default cases.map((c, i) => ({ id: 'held-' + c.group + '-' + (i + 1), heldout: true, ...c }))
