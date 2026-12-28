// The Rules Assistant. Sources have a fixed order: the 2024 core rules, then the 2014 core rules, then other official
// books. The core rules are quoted from the two free documents that Wizards of the Coast publishes under CC BY 4.0,
// SRD 5.2.1 for 2024 and SRD 5.1 for 2014, and official clarifications come from rulings.mjs. Common questions have a
// written answer that names the passages it rests on. Everything else shows the closest passages, or lets Gemini
// explain them. Gemini never writes a citation: every source on the page is put together here.
import {clarify,direct,rulings} from './rulings.mjs'

/**
 * @typedef {{id:string,edition:string,title:string,page:number,within:string,text:string}} Rule
 * @typedef {import('./rulings.mjs').Clarification} Clarification
 * A quote from the library's own spell text has no page. `guide` marks a summary that isn't the official text.
 * @typedef {{rule:string,title:string,page:number,edition:string,text:string,guide?:boolean,from?:string}} Quote
 * `clear` holds official clarifications. The answer rests on the first one if `led` is set.
 * @typedef {{short:string,why:string,example?:string,except?:string[],quotes:Quote[],clear?:Clarification[],led?:boolean}} Part
 * What an answer is: the rule itself, an official clarification, the designers' stated intent, an optional rule from another official book, a common reading, the DM's call, or nothing found.
 * @typedef {'rules'|'official'|'intent'|'optional'|'common'|'dm'|'unknown'} Standing
 * @typedef {'2024'|'2014'|'both'} Preference
 * @typedef {{title:string,edition:'2024'|'2014',parts:Record<string,Part>,changed?:string,sure:Standing,notes?:string[],source:'guide'|'gemini'|'passages',spells:string[],asked:string,failure?:string,compare?:boolean,older?:boolean}} RulesAnswer
 */
export const documentName={2024:'SRD 5.2.1 (2024 rules)',2014:'SRD 5.1 (2014 rules)'}
/** The PDFs themselves, so that a link opens the page that was quoted. */
const documents={2024:{name:'SRD 5.2.1',link:'https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf'},2014:{name:'SRD 5.1',link:'https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1.pdf'}}
/** Where the free documents' pages stand in the Player's Handbook: the last page of each part and its chapter. */
const chapters={
 2024:[[18,'Chapter 1: Playing the Game'],[103,'Chapter 6: Equipment'],[106,'Chapter 7: Spells'],[175,'Chapter 7: Spells, Spell Descriptions'],[191,'Appendix C: Rules Glossary']],
 2014:[[57,'Chapter 3: Classes'],[61,'Chapter 4: Personality and Background'],[75,'Chapter 5: Equipment'],[83,'Chapter 7: Using Ability Scores'],[89,'Chapter 8: Adventuring'],[99,'Chapter 9: Combat'],[103,'Chapter 10: Spellcasting'],[357,'Chapter 11: Spells'],[359,'Appendix A: Conditions']],
}
/** @typedef {{key:string,book:string,year:string,edition:string,section:string,note:string,link?:string,page?:number,kind:string}} Source */
/**
 * The sources of an answer, ready to show. The Player's Handbook is named by chapter and section. Its own page numbers
 * can't be checked from the free documents, so only the document's page is given.
 * @returns {Source[]}
 */
export function sources(/** @type {Part} */part){
 const out=/** @type {Source[]} */([])
 const add=(/** @type {Source} */s)=>{if(!out.some(o=>o.key===s.key))out.push(s)}
 const cleared=(part.clear||[]).map(c=>({key:c.section+c.title,book:c.book,year:c.year,edition:c.edition,section:c.section+(c.page?'':': '+c.title),note:c.page?'page '+c.page:'',link:c.link,page:c.page,kind:c.kind}))
 if(part.led)cleared.forEach(add)
 for(const q of part.quotes){
  if(q.page){
   const e=/** @type {'2024'} */(q.edition),chapter=chapters[e].find(([last])=>q.page<=last)?.[1]
   add({key:q.rule,book:'Player’s Handbook',year:e,edition:e,section:chapter+', “'+q.title.replace(/ \[.*/,'')+'”',note:'Free Rules ('+documents[e].name+'), page '+q.page,link:documents[e].link+'#page='+q.page,page:q.page,kind:'rules'})
  }else if(q.rule.startsWith('spell:'))add({key:q.rule,book:q.from||'This library’s spell text',year:'',edition:q.edition,section:'“'+q.title+'”',note:q.guide?'Based on this library’s summary, not the full text':'Spell text in this library',kind:'spell'})
 }
 cleared.forEach(add)
 return out
}

/* ---------- Written answers. `quotes` are [rule, first words, last words], cut from the document when shown. ---------- */
const topics=[
 {id:'two-spells',title:'Two spells in one turn',
  ask:/\b(?:two|2|multiple|several|both|another|second|more than one) (?:\w+ ){0,3}spells?\b.*\b(?:turn|round|same)\b|\b(?:bonus action) (?:spell )?(?:and|plus|then|after|with)\b.*\b(?:spell|action|cast|cantrip)\b|\bspells? (?:per|in (?:one|a|the same)) turn\b|\bhow many spells\b.*\b(?:turn|round)\b|\bcast\b.*\b(?:and|then|plus|after)\b.*\b(?:same|one|a single) (?:turn|round)\b|\b(?:two|2) (?:leveled|levelled) spells\b/,
  parts:{
   2024:{short:'Two spells fit in one turn only if at most one of them uses a spell slot.',
    why:'The limit is about slots, not about actions. A cantrip, or a spell from a feature or magic item that needs no slot, can share the turn with a spell that uses one.',
    example:'You cast Healing Word with a slot as a Bonus Action, then Sacred Flame with your action. That works, because Sacred Flame is a cantrip. Fireball would not.',
    except:['The limit counts each turn, not each round. You can cast Fireball on your turn and Shield on an enemy’s turn.','A Reaction on your own turn is still the same turn, so its slot counts too.'],
    quotes:[['2024:one-spell-with-a-spell-slot-per-turn','On a turn,','same turn.'],['2024:casting-without-slots','There are several ways','without a spell slot.']]},
   2014:{short:'After a spell cast as a bonus action, only a cantrip with a casting time of 1 action is allowed that turn.',
    why:'The 2014 rule looks at bonus action spells, not at spell slots. Without a bonus action spell, this rule sets no limit, but you still need an action for each spell.',
    example:'After Healing Word as a bonus action you can cast Sacred Flame, but not Cure Wounds.',
    except:['The rule covers the whole turn, so a reaction spell on your own turn is out too after a bonus action spell.'],
    quotes:[['2014:bonus-action','You must use','casting time of 1 action.']]}},
  changed:'In 2014 the limit came from bonus action spells. In 2024 it comes from spell slots.'},
 {id:'cast-concentrating',title:'Casting while concentrating',
  ask:/\b(?:cast|casting|use|do)\b.*\b(?:while|when|during|if)\b.*\bconcentrat|\bconcentrat\w+ (?:on )?(?:two|2|both|multiple|more than one)\b|\b(?:two|2) concentration\b|\bif (?:i'?m |i am |you'?re |you are )?(?:already )?concentrating on\b.*\bcast\b|\bwhile (?:i'?m |i am |already )*concentrating\b.*\b(?:cast|attack|move|another)\b/,
  parts:{
   2024:{short:'You can cast any spell that doesn’t need Concentration and keep the one you hold.',
    why:'You can only concentrate on one effect. The first one ends the moment you start casting another spell that requires Concentration, even if the new one then fails.',
    example:'You hold Web and cast Fireball: Web stays. You cast Hold Person instead: Web ends at once.',
    except:['Readying a spell needs Concentration until you release it.','So does a casting time of 1 minute or longer, which includes every Ritual.'],
    quotes:[['2024:concentration','You lose Concentration on an effect','requires Concentration.'],['2024:ready','To be readied','your next turn.'],['2024:longer-casting-times','While you cast','while you do so.']]},
   2014:{short:'You can cast any spell that doesn’t need concentration and keep the one you hold.',
    why:'You can’t concentrate on two spells at once. Moving, attacking and casting other spells don’t interfere.',
    example:'You hold Web and cast Fireball: Web stays. You cast Hold Person instead: Web ends.',
    except:['Readying a spell needs concentration.','So does any casting time longer than an action or reaction, which includes rituals.'],
    quotes:[['2014:concentration','Normal activity','two spells at once.'],['2014:ready','To be readied','requires concentration.'],['2014:longer-casting-times','When you cast','while you do so']]}}},
 {id:'break-concentration',title:'Losing Concentration',
  ask:/\b(?:break|breaks|broken|lose|loses|losing|end|ends|drop|keep|maintain|save|check|dc)\b.*\bconcentration\b|\bconcentration\b.*\b(?:break|breaks|broken|save|saves|check|dc|damage|hit|end|ends|lost|work|works|rules?)\b/,
  parts:{
   2024:{short:'Damage, being Incapacitated, dying or another Concentration effect. Damage calls for a Constitution save.',
    why:'The DC is 10 or half the damage you took, rounded down, whichever is higher. It never goes above 30. You can also end Concentration yourself at any time.',
    example:'You take 26 damage. Half is 13, so you need a Constitution save of 13 or higher.',
    except:['Conditions such as Paralyzed, Stunned and Unconscious include Incapacitated, so they end it without a save.'],
    quotes:[['2024:concentration','The creator can end','or you die.']]},
   2014:{short:'Damage, being incapacitated, dying or casting another concentration spell. Damage calls for a Constitution save.',
    why:'The DC is 10 or half the damage you took, whichever is higher. Damage from several sources means a separate save for each.',
    example:'You take 26 damage from one hit. Half is 13, so you need 13 or higher.',
    except:['The DM can ask for a DC 10 save in rough conditions, such as a wave crashing over you.'],
    quotes:[['2014:concentration','You can end concentration','concentration on a spell.']]}},
  changed:'2024 caps the DC at 30.'},
 {id:'shield-after',title:'Shield after another spell',
  ask:/\bshield\b.*\b(?:after|same (?:turn|round)|already|another spell|and (?:then )?cast)\b|\bafter\b.*\bcast(?:ing)?\b.*\bshield\b|\breaction\b.*\b(?:after|same turn|same round)\b.*\b(?:spell|cast)/,
  parts:{
   2024:{short:'Shield works on someone else’s turn. On your own turn it works only if you haven’t used a spell slot yet that turn.',
    why:'Shield is a Reaction and uses a slot. The limit of one slot applies to each turn separately, and enemies’ turns are different turns. You also need an unused Reaction.',
    example:'You cast Fireball on your turn. An ogre hits you on its turn, so you cast Shield. That is allowed.',
    except:['If you provoke an Opportunity Attack on your own turn after casting a spell with a slot, Shield isn’t available.','You get your Reaction back at the start of your next turn.'],
    quotes:[['2024:one-spell-with-a-spell-slot-per-turn','On a turn,','cast a spell.'],['2024:reaction','You can take a Reaction','start of your next turn.']]},
   2014:{short:'Shield works unless you cast a bonus action spell on that same turn.',
    why:'After a bonus action spell, the rest of that turn allows only a cantrip with a casting time of 1 action. On other turns nothing stops you, as long as your reaction is unused.',
    example:'You cast Fireball with your action. An ogre hits you, on its turn or on yours, and you cast Shield.',
    except:['After Misty Step as a bonus action, Shield has to wait until your turn ends.'],
    quotes:[['2014:bonus-action','You can’t cast another','1 action.'],['2014:reactions-casting-time','Some spells','response to some event.']]}}},
 {id:'grappled',title:'Casting while grappled or restrained',
  ask:/\bcast(?:ing)?\b.*\b(?:grappled|restrained|grapple|held|pinned|webbed|tied|bound)\b|\b(?:grappled|restrained|tied up)\b.*\b(?:cast|casting|spells?)\b/,
  parts:{
   2024:{short:'You can cast. Neither Grappled nor Restrained stops you.',
    why:'Grappled sets your Speed to 0 and gives you Disadvantage on attack rolls against anyone but the grappler. Restrained gives Disadvantage on all your attack rolls. Spells that use a saving throw aren’t affected.',
    example:'A Grappled Wizard casts Misty Step, lands 30 feet away and is free, because the distance is beyond the grapple’s range.',
    except:['A spell with a Somatic component needs one hand you can move, so having both hands tied stops it. A grapple alone doesn’t.','Paralyzed, Stunned and Unconscious do stop you, because they include Incapacitated.'],
    quotes:[['2024:grappled','Speed 0.','other than the grappler.'],['2024:somatic-s','A spellcaster must','these movements.'],['2024:grappling','The condition also ends','the grapple’s range.']]},
   2014:{short:'You can cast. Being grappled only sets your speed to 0.',
    why:'The grappled condition doesn’t touch your hands, voice or attack rolls. Restrained is stricter: your attack rolls have disadvantage, but you can still cast.',
    example:'A grappled wizard casts Misty Step and is free, because the spell takes them out of the grappler’s reach.',
    except:['A spell with a somatic component needs one free hand.'],
    quotes:[['2014:grappled','A grappled creature’s speed','thunderwave spell.'],['2014:restrained','•','Dexterity saving throws.'],['2014:somatic-s','If a spell requires','these gestures.']]}},
  changed:'Since 2024 a Grappled creature has Disadvantage on attack rolls against anyone but the grappler.'},
 {id:'underwater',title:'Casting underwater',sure:'dm',
  ask:/\bunderwater\b.*\b(?:cast|casting|spells?|verbal|components?|speak|talk|work|works|fire)\b|\b(?:cast|casting|verbal|components?|speak|talk|spells?)\b.*\b(?:underwater|under water|submerged)\b/,
  parts:{
   2024:{short:'The rules don’t forbid it. No rule says that a Verbal component fails underwater.',
    why:'A Verbal component has to be spoken in a normal speaking voice. The document only rules it out for a creature that is gagged or in magical silence. Whether you can speak clearly underwater, and what it does to your breath, is your DM’s call.',
    example:'Many tables let a diver cast Misty Step but treat the words as spending the breath they hold. That is a house rule, so ask first.',
    except:['Anything underwater has Resistance to Fire damage.','You can hold your breath for 1 minute plus your Constitution modifier in minutes, 30 seconds at least.'],
    quotes:[['2024:verbal-v','The words must','Verbal component.'],['2024:fire-resistance','Anything underwater','Fire damage'],['2024:suffocation','A creature can hold','suffocation begins.']]},
   2014:{short:'The rules don’t forbid it. No rule says that a verbal component fails underwater.',
    why:'The document only rules out a character who is gagged or in an area of silence. Speaking clearly underwater is your DM’s call.',
    example:'Ask your DM before the dive whether casting uses up the breath you hold.',
    except:['Creatures and objects fully immersed in water have resistance to fire damage.','You can hold your breath for 1 minute plus your Constitution modifier in minutes, 30 seconds at least.'],
    quotes:[['2014:verbal-v','Thus,','verbal component.'],['2014:underwater-combat','Creatures and objects','fire damage.'],['2014:suffocating','A creature can hold','30 seconds).']]}}},
 {id:'opportunity',title:'Opportunity Attacks and magical movement',
  ask:/\bopportunity attacks?\b|\battacks? of opportunity\b|\bprovok/,
  parts:{
   2024:{short:'Teleporting never provokes Opportunity Attacks. Being moved without using your own movement or actions doesn’t either.',
    why:'An Opportunity Attack needs a creature you can see that leaves your reach with its action, Bonus Action, Reaction or one of its speeds.',
    example:'Misty Step past an ogre is safe. Walking away under Fly is not, because flying uses your own speed.',
    except:['The attack is a melee attack with a weapon or an Unarmed Strike, so by itself it can’t be a spell. A feat can change that.','The Disengage action also prevents them.'],
    quotes:[['2024:opportunity-attacks','You can avoid provoking','or Reaction.'],['2024:opportunity-attacks-rules-definitions','You can make','provoking creature.']]},
   2014:{short:'Teleporting never provokes opportunity attacks. Being moved by someone else doesn’t either.',
    why:'You provoke one only when you use your movement, action or reaction to leave a hostile creature’s reach.',
    example:'Misty Step past an ogre is safe, and so is an ally pushed out of reach by Thunderwave.',
    except:['The attack is one melee attack, so by itself it can’t be a spell. A feat can change that.'],
    quotes:[['2014:opportunity-attacks','You can avoid','fall past an enemy.']]}}},
 {id:'ritual',title:'Casting a Ritual',
  ask:/\bas (?:a )?rituals?\b|\brituals?\b.*\b(?:slot|prepared|prepare|work|works|cast|casting|rules?|who|concentration|higher)\b/,
  parts:{
   2024:{short:'Anyone who has a spell with the Ritual tag prepared can cast it as a Ritual. It takes 10 extra minutes and no spell slot.',
    why:'A Ritual can’t be cast at a higher level, because it uses no slot. It needs Concentration for the whole casting.',
    example:'A Cleric with Detect Magic prepared spends 10 extra minutes casting it and keeps the slot.',
    except:['If your Concentration breaks during the casting, the spell fails and you start over.','A class feature can allow more, such as casting from a spellbook.'],
    quotes:[['2024:ritual','If you have','higher level.'],['2024:longer-casting-times','While you cast','start over.']]},
   2014:{short:'Only if a feature lets you cast rituals. It takes 10 extra minutes and no spell slot.',
    why:'The spell also has to be prepared or known, unless your feature says otherwise, as the wizard’s does.',
    example:'A cleric with Detect Magic prepared can cast it as a ritual. A fighter who learned it through a subclass can’t.',
    except:['The casting needs concentration. If it breaks, you start over.'],
    quotes:[['2014:rituals','The ritual version','wizard’s does.']]}},
  changed:'In 2014 you needed a feature that allows ritual casting. In 2024 having the spell prepared is enough.'},
 {id:'materials',title:'Material components and focuses',
  ask:/\b(?:material|materials|component pouch|focus|arcane focus|holy symbol)\b.*\b(?:need|needed|replace|replaces|instead|cost|costs|consumed|component|components|required|without|work|works)\b|\b(?:need|without|replace)\b.*\b(?:material components?|materials|component pouch|spellcasting focus)\b/,
  parts:{
   2024:{short:'A Component Pouch or Spellcasting Focus replaces materials that have no listed cost and aren’t consumed.',
    why:'If the spell names a price, or says it consumes the material, you need the real thing.',
    example:'A pouch covers Fireball’s guano. Revivify consumes a diamond worth 300+ GP, so you need the diamond.',
    except:['You can use a focus only if a feature of yours allows it.','You need a hand to hold it or reach into the pouch. The same hand can make the Somatic gestures.'],
    quotes:[['2024:material-m','These materials','that substitution.']]},
   2014:{short:'A component pouch or spellcasting focus replaces materials that have no listed cost.',
    why:'If a cost is given, you need that specific component. If the spell consumes it, you need a new one for each casting.',
    example:'A pouch covers Fireball’s guano. Revivify needs its diamonds each time.',
    except:['You need a free hand for the materials or focus. It can be the hand that makes the somatic gestures.'],
    quotes:[['2014:material-m','A character can use','somatic components.']]}}},
 {id:'hands',title:'Free hands, weapons and shields',
  ask:/\bsomatic\b|\b(?:free hand|hands? full|both hands|holding (?:a |my )?(?:sword|weapon|shield)|sword and (?:a )?shield|shield and (?:a )?(?:sword|weapon))\b.*\b(?:cast|spells?)\b|\bcast(?:ing)?\b.*\b(?:free hand|hands? full|both hands|holding (?:a |my )?(?:sword|weapon|shield)|with a shield|sword and (?:a )?shield)\b/,
  parts:{
   2024:{short:'A Somatic component needs at least one hand. A Material component needs a free hand too, and it can be the same one.',
    why:'With a weapon in one hand and a Shield in the other, you have no hand for gestures. Holding a Spellcasting Focus is fine, because the hand with the materials can also make the gestures.',
    example:'A Cleric whose Shield is their Holy Symbol can cast a spell with S and M components while holding a mace.',
    except:['If the spell has S but no M, the focus doesn’t help by the letter of the rules. Many DMs let that go.','Some feats remove the need for a free hand.'],
    quotes:[['2024:somatic-s','A Somatic component','these movements.'],['2024:material-m','The spellcaster must','if any.']]},
   2014:{short:'A somatic component needs one free hand. The hand with the materials or focus can make the gestures.',
    why:'With a weapon in one hand and a shield in the other, neither is free.',
    example:'A cleric whose shield is their holy symbol can cast a spell with S and M components while holding a mace.',
    except:['If the spell has S but no M, the focus doesn’t help by the letter of the rules.'],
    quotes:[['2014:somatic-s','If a spell requires','these gestures.'],['2014:material-m','A spellcaster must','somatic components.']]}}},
 {id:'silence',title:'Casting while silenced or gagged',
  ask:/\b(?:silence|silenced|gagged|mute|can'?t (?:speak|talk))\b.*\b(?:cast|spells?|verbal|components?)\b|\b(?:cast|verbal|spells?)\b.*\b(?:in(?:side)? (?:a |the )?silence|silenced|gagged|without speaking|quietly|whisper\w*)\b|\bverbal components?\b/,
  parts:{
   2024:{short:'You can’t cast a spell with a Verbal component. Spells without one still work.',
    why:'The words must be spoken in a normal speaking voice, so whispering doesn’t count either.',
    example:'Inside Silence, Counterspell works because it has only a Somatic component. Healing Word doesn’t.',
    except:['A feature such as the Sorcerer’s Subtle Spell can remove the component.'],
    quotes:[['2024:verbal-v','The words must','voice.'],['2024:verbal-v','Thus,','Verbal component.'],['2024:silence','Casting a spell','impossible there.']]},
   2014:{short:'You can’t cast a spell with a verbal component. Spells without one still work.',
    why:'The pitch and resonance of the words set the magic in motion. The document doesn’t say how loud they must be, so whispering is your DM’s call.',
    example:'Inside Silence, Counterspell works because it has only a somatic component.',
    except:['A feature such as the sorcerer’s Subtle Spell can remove the component.'],
    quotes:[['2014:verbal-v','Thus,','verbal component.'],['2014:silence','Casting a spell','impossible there.']]}},
  changed:'2024 states that the words need a normal speaking voice.'},
 {id:'sight',title:'Seeing and reaching a target',
  ask:/\b(?:line of (?:sight|effect)|clear path|behind (?:total |full |half |a |the )?(?:cover|wall|door|window|glass)|through (?:a |the )?(?:wall|window|glass|door|keyhole)|around (?:a |the )?corners?|can'?t see (?:the |my )?target|need to see)\b/,
  parts:{
   2024:{short:'You need a clear path to the target. Total Cover blocks it, and you need to see the target only if the spell says so.',
    why:'An area spreads in straight lines from its point of origin, so Total Cover also protects from an area on the other side. If something blocks the way to an unseen point, the effect starts on your side of the obstacle.',
    example:'You aim Fireball at a room behind a closed door. It bursts in front of the door.',
    except:['Half Cover gives +2 and Three-Quarters Cover +5 to AC and Dexterity saves.','Whether glass counts as Total Cover isn’t stated. Ask your DM.','Teleportation doesn’t cross the space between, so only its own text decides.'],
    quotes:[['2024:targets','To target something','Total Cover.'],['2024:area-of-effect','If all straight lines','side of the obstruction.']]},
   2014:{short:'You need a clear path to the target. Total cover blocks it, and you need to see the target only if the spell says so.',
    why:'An area spreads in straight lines from its point of origin. If something blocks the way to an unseen point, the effect starts on your side of the obstacle.',
    example:'You aim Fireball at a room behind a closed door. It bursts in front of the door.',
    except:['Half cover gives +2 and three-quarters cover +5 to AC and Dexterity saves.','Some 2014 spells spread around corners, and their text says so.'],
    quotes:[['2014:a-clear-path-to-the-target','To target something','that obstruction.'],['2014:areas-of-effect','A spell’s effect','total cover.']]}}},
 {id:'ready',title:'Readying a spell',
  ask:/\bready(?:ing)?\b.*\b(?:spell|cast|cantrip|action)\b|\b(?:spell|cast)\b.*\breadied\b|\bhold (?:a|my|the) spell\b.*\b(?:until|for)\b/,
  parts:{
   2024:{short:'You can Ready a spell that takes an action. You cast it now, hold it with Concentration and release it as a Reaction.',
    why:'The slot is spent when you Ready the spell, whether or not the trigger happens. The hold lasts until the start of your next turn.',
    example:'“When the door opens, I cast Fireball.” The slot is gone even if the door stays shut.',
    except:['Readying ends any other Concentration of yours.','If your Concentration breaks while you hold it, the spell is lost.'],
    quotes:[['2024:ready','When you Ready a spell','without taking effect.']]},
   2014:{short:'You can ready a spell that takes 1 action. You cast it now, hold it with concentration and release it with your reaction.',
    why:'The slot is spent when you ready the spell, whether or not the trigger happens.',
    example:'“When the door opens, I cast Fireball.” The slot is gone even if the door stays shut.',
    except:['Readying ends any other concentration of yours.'],
    quotes:[['2014:ready','When you ready a spell','might be broken.']]}}},
 {id:'stacking',title:'Stacking the same or different spells',
  ask:/\b(?:stack|stacks|stacking)\b|\bcast (?:it |\w+ )?twice on\b|\bsame spell twice\b/,
  parts:{
   2024:{short:'Different spells add together. The same spell cast twice doesn’t: only the strongest casting counts.',
    why:'If both castings are equally strong, the newest one applies while they overlap.',
    example:'Bless and Shield of Faith both help the same Fighter. Two castings of Bless still give only 1d4.',
    except:['Temporary Hit Points never add up. You choose which amount to keep.','Several sources of Advantage still mean one extra d20.','A bonus to AC adds up, but you can use only one way to calculate your base AC.'],
    quotes:[['2024:combining-spell-effects','The effects of different','two bonus dice.'],['2024:they-dont-stack-temporary-hit-points','Temporary Hit Points','the new ones.'],['2024:advantage','A roll can’t','cancel each other.']]},
   2014:{short:'Temporary hit points and advantage don’t stack. For two castings of one spell, this document has no rule.',
    why:'The Basic Rules and the 2014 Player’s Handbook say that the same spell doesn’t combine with itself, but the free document quoted here leaves that rule out. It does cover temporary hit points and advantage.',
    example:'Temporary hit points of 12 and 10 leave you with 12 or 10, not 22.',
    except:[],
    quotes:[['2014:temporary-hit-points','Healing can’t','not 22.'],['2014:advantage-and-disadvantage','If multiple situations','additional d20.']]}}},
 {id:'melee-range',title:'Ranged spells next to an enemy',
  ask:/\b(?:ranged|fire bolt|eldritch blast|spell attacks?)\b.*\b(?:melee|adjacent|next to|in (?:my|your|his|their) face|within 5|close combat|up close|disadvantage)\b|\b(?:adjacent|next to|within 5 feet)\b.*\b(?:ranged spell|spell attack)\b/,
  parts:{
   2024:{short:'A ranged spell attack has Disadvantage while an enemy within 5 feet can see you.',
    why:'It doesn’t matter whom you aim at. Spells that use a saving throw instead of an attack roll aren’t affected.',
    example:'With a goblin next to you, Fire Bolt has Disadvantage. Sacred Flame works as usual.',
    except:['An enemy that is Incapacitated or can’t see you doesn’t count.'],
    quotes:[['2024:ranged-attacks-in-close-combat','When you make','Incapacitated condition']]},
   2014:{short:'A ranged spell attack has disadvantage while a hostile creature within 5 feet can see you.',
    why:'Spells that use a saving throw instead of an attack roll aren’t affected.',
    example:'With a goblin next to you, Fire Bolt has disadvantage. Sacred Flame works as usual.',
    except:['A creature that is incapacitated or can’t see you doesn’t count.'],
    quotes:[['2014:attack-rolls-casting-a-spell','Remember that','isn’t incapacitated.']]}}},
 {id:'upcast',title:'Casting with a higher slot',
  ask:/\bupcast(?:ing)?\b|\b(?:higher|bigger)[- ](?:level )?(?:spell )?slots?\b/,
  parts:{
   2024:{short:'The spell counts as the level of the slot you use. It gets stronger only if its text says so.',
    why:'The higher level also matters for effects that look at a spell’s level, such as Dispel Magic.',
    example:'Fireball from a level 5 slot is a level 5 spell and deals 10d6.',
    except:['A Ritual uses no slot, so it can’t be cast at a higher level.'],
    quotes:[['2024:using-a-higher-level-spell-slot','When a spellcaster','spell’s description.']]},
   2014:{short:'The spell counts as the level of the slot you use. It gets stronger only if its text says so.',
    why:'The higher level also matters for Counterspell and Dispel Magic.',
    example:'Fireball from a 5th-level slot is a 5th-level spell and deals 10d6.',
    except:['A ritual uses no slot, so it can’t be cast at a higher level.'],
    quotes:[['2014:casting-a-spell-at-a-higher-level','When a spellcaster','spell’s description.']]}}},
 {id:'armor',title:'Casting in armor',
  ask:/\bcast(?:ing)?\b.*\b(?:in|wearing|with) (?:\w+ )?(?:armou?r|plate|chain ?mail)\b|\b(?:armou?r|plate|chain ?mail)\b.*\bcast(?:ing)?\b/,
  parts:{
   2024:{short:'Only in armor you are trained with. Otherwise you can’t cast spells at all.',
    why:'Training usually comes from your class, a feat or a multiclass.',
    example:'A Wizard in Chain Mail without training can’t cast. A Cleric can.',
    except:['Holding a Shield you aren’t trained with doesn’t stop your spells. You just don’t get its AC bonus.'],
    quotes:[['2024:armor-training','If you wear','AC bonus.']]},
   2014:{short:'Only in armor you are proficient with. Otherwise you can’t cast spells at all.',
    why:'The rule covers every spell, not only those with somatic components.',
    example:'A wizard in chain mail without proficiency can’t cast. A cleric can.',
    except:[],
    quotes:[['2014:casting-in-armor','Because of','for spellcasting.']]}}},
 {id:'critical',title:'Critical hits with spells',
  ask:/\b(?:crit|crits|critical(?:ly)?)\b.*\b(?:spells?|cantrips?|fireball|damage|dice|save|saving)\b|\b(?:spells?|cantrips?)\b.*\b(?:crit|crits|critical)\b/,
  parts:{
   2024:{short:'A spell that makes an attack roll can score a Critical Hit. A natural 20 doubles all of its damage dice.',
    why:'You double the dice, not the modifiers. Spells with a saving throw can’t score a Critical Hit, and a 1 on a save is just a low roll.',
    example:'A critical Fire Bolt at level 5 deals 4d10 instead of 2d10.',
    except:['Extra damage dice added to the hit, such as from Hex, are doubled too.'],
    quotes:[['2024:critical-hits','Roll the attack’s','as normal.'],['2024:critical-hits','If the attack involves','twice.']]},
   2014:{short:'A spell that makes an attack roll can score a Critical Hit. A natural 20 doubles all of its damage dice.',
    why:'You double the dice, not the modifiers. Spells with a saving throw can’t score a critical hit.',
    example:'A critical Fire Bolt at level 5 deals 4d10 instead of 2d10.',
    except:['Extra damage dice added to the hit are doubled too.'],
    quotes:[['2014:critical-hits','Roll all of','as normal.'],['2014:critical-hits','If the attack involves','twice as well.']]}}},
 {id:'half-damage',title:'Half damage, Resistance and rounding',
  ask:/\b(?:resistance|resistant|vulnerab\w+)\b.*\b(?:half|save|round|order|stack|both|first)\b|\bround(?:ed|ing)? (?:up|down)\b|\bhalf damage\b.*\b(?:round|resist|evasion|mean|work)/,
  parts:{
   2024:{short:'Halve for the save, then halve again for Resistance, and double for Vulnerability last. Round down each time.',
    why:'Two sources of Resistance to the same damage count as one.',
    example:'Fireball rolls 27. A successful save makes it 13. Fire Resistance makes it 6.',
    except:['Roll the damage of an area once for all its targets.'],
    quotes:[['2024:half-damage','Many saving throw','a failed save.'],['2024:order-of-application','Modifiers to damage','applied third.'],['2024:damage-against-multiple-targets','When you create','all the targets.']]},
   2014:{short:'Apply the save first, then resistance, then vulnerability. Round down each time.',
    why:'Several resistances to the same damage count as one.',
    example:'Fireball rolls 27. A successful save makes it 13. Fire resistance makes it 6.',
    except:[],
    quotes:[['2014:damage-resistance-and-vulnerability','Resistance and then','modifiers to damage.']]}}},
 {id:'incapacitated',title:'Casting while stunned, paralyzed or incapacitated',
  ask:/\b(?:stunned|paraly[sz]ed|incapacitated|unconscious|petrified)\b.*\b(?:cast|spells?|concentrat\w+|speak)\b|\b(?:cast|concentrat\w+)\b.*\b(?:stunned|paraly[sz]ed|incapacitated|unconscious|petrified)\b/,
  parts:{
   2024:{short:'You can’t cast. Incapacitated takes away actions, Bonus Actions and Reactions, breaks Concentration and stops you from speaking.',
    why:'Paralyzed, Petrified, Stunned and Unconscious all include Incapacitated.',
    example:'A Stunned Cleric loses Spirit Guardians and can’t cast Healing Word.',
    except:['Spells you already cast that don’t need Concentration keep going.'],
    quotes:[['2024:incapacitated','Inactive.','You can’t speak.']]},
   2014:{short:'You can’t cast. An incapacitated creature can’t take actions or reactions, and its concentration ends.',
    why:'Paralyzed, petrified, stunned and unconscious all include incapacitated.',
    example:'A stunned cleric loses Spirit Guardians and can’t cast Healing Word.',
    except:[],
    quotes:[['2014:incapacitated','An incapacitated','reactions.'],['2014:concentration','You lose concentration on a spell if you are','if you die.']]}}},
 {id:'noticed',title:'Being noticed when you cast',
  ask:/\b(?:notice|notices|noticed|know|knows|tell|realize|realise|aware|obvious|secretly|subtly|unnoticed)\b.*\b(?:cast|casting|spell|charmed|targeted|magic)\b.*\??|\bcast\b.*\b(?:unnoticed|secretly|without (?:anyone|them|being) (?:noticing|knowing|noticed|seen))\b/,strict:true,
  parts:{
   2024:{short:'A creature doesn’t know that a spell targeted it, unless the effect can be perceived or the spell says so.',
    why:'That covers the effect. The casting itself shows: Verbal words are spoken in a normal speaking voice and Somatic gestures are forceful or intricate.',
    example:'A guard doesn’t feel Detect Thoughts, but hears and sees you cast it in front of them.',
    except:['Spells such as Charm Person say that the target knows afterward.','Hiding the casting is up to your DM, unless a feature such as Subtle Spell removes the components.'],
    quotes:[['2024:targets','Unless a spell has','says otherwise.'],['2024:verbal-v','The words must','voice.'],['2024:somatic-s','A Somatic component','set of gestures.']]},
   2014:{short:'A creature might not know that a spell targeted it, unless the effect can be perceived or the spell says so.',
    why:'That covers the effect. The words and gestures of the casting can still be heard and seen.',
    example:'A guard doesn’t feel Detect Thoughts, but hears and sees you cast it in front of them.',
    except:['Spells such as Charm Person say that the target knows afterward.'],
    quotes:[['2014:targets','Unless a spell has','says otherwise.']]}}},
 {id:'end-spell',title:'Ending your own spell early',
  ask:/\b(?:end|dismiss|stop|cancel|drop)\b.*\b(?:my|own|a|the) (?:own )?(?:spell|concentration)\b.*\b(?:early|any ?time|action|whenever|free)\b|\bcan i (?:end|dismiss|cancel|drop) (?:my|a|the)\b/,
  parts:{
   2024:{short:'You can end Concentration, and any spell of yours that lasts for a time span, without an action.',
    why:'You can’t dismiss a time-span spell while you have the Incapacitated condition.',
    example:'You drop Fog Cloud the moment your friends are ready to charge.',
    except:['An Instantaneous effect is already over, so there is nothing to end.'],
    quotes:[['2024:duration-casting-spells','While a time-span','Incapacitated condition.'],['2024:concentration','The creator can end','no action required).']]},
   2014:{short:'You can end concentration at any time without an action. Other spells end early only if their text says so.',
    why:'The document has a rule for ending concentration, but none for dismissing other spells.',
    example:'You drop Fog Cloud the moment your friends are ready to charge.',
    except:[],
    quotes:[['2014:concentration','You can end concentration','no action required).']]}},
  changed:'Dismissing any time-span spell is new in 2024.'},
 {id:'identify',title:'Recognizing someone else’s spell',
  ask:/\b(?:identify|recogni[sz]e)\b.*\b(?:spell|casting|magic effect)\b/,strict:true,
  parts:{
   2024:{short:'An ongoing spell with a visible effect can be identified with the Study action and a DC 15 Intelligence (Arcana) check.',
    why:'The core rules don’t say how to recognize a spell while it is being cast. That is your DM’s call, and it matters for Counterspell.',
    example:'You Study the glowing dome, roll Arcana 15 or higher and learn that it is Tiny Hut.',
    except:['Instantaneous spells can’t be identified this way.'],
    quotes:[['2024:combining-spell-effects','You can try','(Arcana) check.']]},
   2014:{short:'This document has no rule for it. Ask your DM.',
    why:'Another official book has an optional rule for it.',
    except:[],
    quotes:[['2014:intelligence-checks','Your Intelligence (Arcana)','those planes.']]}}},
 {id:'self-area',title:'Areas that start from you',
  ask:/\b(?:emanation|aura|cone|line|cube|area)\b.*\b(?:affect|hit|hurt|include|harm)s? (?:me|myself|the caster|you)\b|\b(?:am|is) (?:i|the caster) (?:affected|included|hit|in)\b.*\b(?:spell|area|aura|emanation|cone)\b|\b(?:move|moves) with (?:me|you|the caster)\b/,
  parts:{
   2024:{short:'An Emanation, a Cone, a Cube or a Line leaves out its origin unless you decide otherwise. A Sphere or Cylinder includes everything in it.',
    why:'An Emanation also moves with you, unless it is instantaneous or says it stays in place.',
    example:'Spirit Guardians follows you and doesn’t hurt you. A Fireball dropped at your own feet does.',
    except:[],
    quotes:[['2024:emanation','An Emanation moves','decides otherwise.'],['2024:sphere','A Sphere’s point','area of effect.']]},
   2014:{short:'A cone, cube or line leaves out its origin unless you decide otherwise. A sphere includes everything in it.',
    why:'Whether an area moves with you is in the spell’s own text, because 2014 has no Emanation shape.',
    example:'Burning Hands doesn’t burn you. A Fireball dropped at your own feet does.',
    except:[],
    quotes:[['2014:cone','A cone’s point','decide otherwise.'],['2014:sphere','A sphere’s point','area of effect.']]}}},
 {id:'falling',title:'Falling',
  ask:/^(?!.*\b(?:spells?|feather)\b).*\b(?:fall|falls|fell|falling|dropped?)\b.*\b(?:\d+ ?(?:feet|foot|ft)|damage|height)\b|^(?!.*\b(?:spells?|feather)\b).*\bdamage\b.*\b(?:fall|falling)\b/,
  parts:{
   2024:{short:'A fall deals 1d6 Bludgeoning damage for every 10 feet, up to 20d6, and you land Prone.',
    why:'If you avoid all of the damage, you stay on your feet.',
    except:['Falling into water, you can use your Reaction for a DC 15 Strength (Athletics) or Dexterity (Acrobatics) check. On a success the damage is halved.'],
    quotes:[['2024:falling','','']]},
   2014:{short:'A fall deals 1d6 bludgeoning damage for every 10 feet, up to 20d6, and you land prone.',
    why:'If you avoid all of the damage, you stay on your feet.',
    quotes:[['2014:falling','','']]}}},
 {id:'jumping',title:'Jumping',
  ask:/^(?!.*\bspells?\b).*\bhow (?:far|high)\b.*\b(?:jump|leap)|^(?!.*\bspells?\b).*\b(?:long|high) jump\b/,
  parts:{
   2024:{short:'A Long Jump covers up to your Strength score in feet. A High Jump reaches 3 feet plus your Strength modifier.',
    why:'You need to move at least 10 feet right before it. From a standstill you jump half as far. Every foot costs a foot of movement.',
    except:['Landing in Difficult Terrain after a Long Jump takes a DC 10 Dexterity (Acrobatics) check to stay standing.'],
    quotes:[['2024:long-jump','','costs a foot of movement.'],['2024:high-jump','','costs a foot of movement.']]},
   2014:{short:'A long jump covers up to your Strength score in feet. A high jump reaches 3 feet plus your Strength modifier.',
    why:'You need to move at least 10 feet right before it. From a standstill you jump half as far. Every foot costs a foot of movement.',
    quotes:[['2014:jumping','','costs a foot of movement.'],['2014:jumping','High Jump.','costs a foot of movement.']]}}},
 {id:'hide-behind',title:'Hiding behind a creature',
  ask:/\bhid(?:e|es|ing|den)\b.*\bbehind\b.*\b(?:creatures?|ally|allies|friends?|enemy|enemies|fighter|barbarian|monsters?|someone|players?|party|horse|mount)\b/,
  parts:{
   2024:{short:'Normally no. Another creature gives you only Half Cover, and hiding needs more than that.',
    why:'The Hide action needs Three-Quarters Cover, Total Cover or a Heavily Obscured place, and you must be out of every enemy’s line of sight.',
    except:['A Halfling’s Naturally Stealthy trait allows it behind a creature that is larger than they are.'],
    quotes:[['2024:hide','','out of any enemy’s line of sight'],['2024:cover','Half Cover:','']]},
   2014:{short:'Normally no, because a creature gives only half cover and you can’t hide from anyone who sees you clearly.',
    why:'The rules name no exact amount of cover for hiding. The DM decides when it is possible.',
    except:['A Lightfoot Halfling’s Naturally Stealthy trait allows it behind a creature that is larger than they are.'],
    quotes:[['2014:hiding','','can see you clearly'],['2014:cover','A target has half cover','an enemy or a friend.']]}}},
 {id:'exhaustion',title:'Exhaustion',
  ask:/\bexhaustion\b.*\b(?:work|works|level|levels|do|does|rules?|effect|effects|mean|changed?|cast)\b|\bhow does exhaustion\b/,
  parts:{
   2024:{short:'Each level lowers your D20 Tests by 2 and your Speed by 5 feet. You die at level 6.',
    why:'It doesn’t lower your spell save DC, because your enemies roll those saves. Spell attack rolls and Concentration saves do suffer.',
    example:'At level 2 you subtract 4 from a spell attack roll.',
    except:['A Long Rest removes one level.'],
    quotes:[['2024:exhaustion','','']]},
   2014:{short:'Six levels, each with its own penalty, from Disadvantage on ability checks to death.',
    why:'You suffer the effects of your level and of every level below it.',
    example:'At level 3 you have disadvantage on spell attacks and concentration saves.',
    except:['A long rest with food and drink removes one level.'],
    quotes:[['2014:exhaustion','Exhaustion is measured','6 Death']]}},
  changed:'2024 replaced the table of penalties with the same penalty for every level.'},
 {id:'invisible',title:'Invisible and unseen casters',
  ask:/\binvisib\w+\b.*\b(?:cast|spell|target|attack|attacks|advantage|works?|counterspell)\b.*|\btarget\b.*\binvisible\b/,strict:true,
  parts:{
   2024:{short:'A spell that needs to see its target can’t pick an Invisible creature. Areas still catch it.',
    why:'Attack rolls against an Invisible creature have Disadvantage, and its own have Advantage. Being Invisible doesn’t make you silent or stop you from casting.',
    example:'You can’t choose an Invisible mage with Hold Person, but Faerie Fire over the right corner can catch them.',
    except:['The spell that made you Invisible may end when you cast or attack. Its own text decides.','A creature that can somehow see you ignores these benefits.'],
    quotes:[['2024:invisible','Concealed.','against that creature.']]},
   2014:{short:'A spell that needs to see its target can’t pick an invisible creature. Areas still catch it.',
    why:'Attack rolls against it have disadvantage, and its own have advantage.',
    example:'You can’t choose an invisible mage with Hold Person, but Faerie Fire over the right corner can catch them.',
    except:['The Invisibility spell ends when its target attacks or casts a spell.'],
    quotes:[['2014:invisible','An invisible creature','have advantage.']]}}},
 {id:'surprise',title:'Surprise',ask:/\bsurpris(?:e|ed|es|ing)\b/,
  parts:{
   2024:{short:'A surprised creature has Disadvantage on its Initiative roll. It doesn’t lose its turn.',
    why:'You are surprised if the start of combat catches you unawares. The rules give surprise no other effect.',
    example:'You ambush a guard. The guard rolls Initiative with Disadvantage and then acts normally on their turn.',
    except:[],
    quotes:[['2024:surprise','','Initiative roll.']]},
   2014:{short:'A surprised creature can’t move or act on its first turn, and can’t take a reaction until that turn ends.',
    why:'The DM compares the Stealth checks of whoever hides with the passive Perception of each creature on the other side. Whoever notices no threat is surprised.',
    example:'You ambush a guard. The guard still rolls initiative, but their first turn passes without moving or acting.',
    except:['Each creature is checked separately, so one member of a group can be surprised while the others aren’t.'],
    quotes:[['2014:surprise','Otherwise, the GM compares','members aren’t.']]}},
  changed:'In 2014 a surprised creature lost its first turn. In 2024 it only rolls Initiative with Disadvantage.'},
 {id:'grapple',title:'Grappling',ask:/\bgrappl(?:e|es|ing)\b/,
  parts:{
   2024:{short:'Use an Unarmed Strike. The target makes a Strength or Dexterity save, and if it fails it is Grappled.',
    why:'The DC is 8 plus your Strength modifier and Proficiency Bonus. You need a free hand, and the target can be at most one size larger than you.',
    example:'With Strength 16 and a Proficiency Bonus of +3, the DC is 8 + 3 + 3 = 14.',
    except:['To escape, the target uses its action for a Strength (Athletics) or Dexterity (Acrobatics) check against the same DC.','You can let go at any time without an action.'],
    quotes:[['2024:unarmed-strike','Grapple.','free to grab it.'],['2024:grappling','Ending a Grapple.','(no action required).']]},
   2014:{short:'Replace one attack of your Attack action with a grapple: your Strength (Athletics) check against the target’s Athletics or Acrobatics check.',
    why:'The target chooses which of the two it uses. You need a free hand, and it can be at most one size larger than you.',
    example:'You roll Athletics 17 and the ogre rolls 12, so it is grappled and its speed is 0.',
    except:['To escape, the target uses its action for another contested check against your Athletics.','You can let go at any time without an action.'],
    quotes:[['2014:grappling','When you want to grab','Strength (Athletics) check.']]}},
  changed:'In 2014 both sides rolled a check against each other. In 2024 the target makes a saving throw against a fixed DC.'},
 {id:'shove',title:'Shoving',ask:/\bshov(?:e|es|ing)\b|\bpush(?:ing)? (?:an?|the|my|someone|enemies|creatures)\b(?!.*\b(?:in|into|onto|through|out|off)\b)/,
  parts:{
   2024:{short:'Use an Unarmed Strike. If the target fails a Strength or Dexterity save, you push it 5 feet away or knock it Prone.',
    why:'The DC is 8 plus your Strength modifier and Proficiency Bonus. An Unarmed Strike is an attack, so it can be one of the attacks of your Attack action.',
    example:'With two attacks you can shove a target Prone first and then hit it with your weapon.',
    except:['The target can be at most one size larger than you.'],
    quotes:[['2024:unarmed-strike','Shove.','one size larger than you.']]},
   2014:{short:'Replace one attack of your Attack action with a shove: your Strength (Athletics) check against the target’s Athletics or Acrobatics check.',
    why:'If you win, you push the target 5 feet away or knock it prone.',
    example:'With two attacks you can shove a target prone first and then hit it with your weapon.',
    except:['The target can be at most one size larger than you.'],
    quotes:[['2014:shoving-a-creature','Using the Attack action','5 feet away from you.']]}},
  changed:'In 2014 both sides rolled a check against each other. In 2024 the target makes a saving throw against a fixed DC.'},
 {id:'potion',title:'Drinking a potion',ask:/\bpotions?\b.*\b(?:actions?|drink|drinking|use|using|give|giving|administer|feed|turn)\b|\b(?:drink|drinking|use|using|give|giving|administer|feed)\b.*\bpotions?\b/,
  parts:{
   2024:{short:'Drinking a Potion of Healing takes a Bonus Action. So does giving it to a creature within 5 feet.',
    why:'Drinking isn’t casting a spell, so you can still cast one with your action on the same turn.',
    example:'You cast Fireball with your action and drink a Potion of Healing as a Bonus Action.',
    except:[],
    quotes:[['2024:potion-of-healing','As a Bonus Action','feet of yourself.']]},
   2014:{short:'Drinking a potion takes an action, and so does giving it to someone else.',
    why:'A bonus action isn’t enough by the rules. Many groups allow it as a house rule, so ask your DM.',
    example:'You can’t cast a spell with your action and also drink a potion on the same turn.',
    except:[],
    quotes:[['2014:potion-of-healing','Drinking or administering','an action.']]}},
  changed:'In 2014 a potion took an action. In 2024 it takes a Bonus Action.'},
 {id:'two-weapons',title:'Fighting with two weapons',ask:/\b(?:two|2|dual|second|off)[- ]?(?:weapons?|wield\w*|hand(?:ed)? (?:attack|weapon))\b(?!.*\bcast)|\bdual[- ]wield\w*\b/,
  parts:{
   2024:{short:'After attacking with a Light weapon, you can make one extra attack with a different Light weapon as a Bonus Action.',
    why:'The extra attack leaves out your ability modifier on the damage, unless the modifier is negative.',
    example:'You attack with a Shortsword and then with a Dagger as a Bonus Action.',
    except:['With the Nick mastery property, the extra attack is part of the Attack action, so your Bonus Action stays free. Using a mastery property needs a feature that allows it.'],
    quotes:[['2024:light-weapons','','is negative.'],['2024:nick','','per turn.'],['2024:weapon-mastery','','character.']]},
   2014:{short:'After attacking with a light melee weapon in one hand, you can attack with a different light melee weapon in the other hand as a bonus action.',
    why:'The bonus attack leaves out your ability modifier on the damage, unless the modifier is negative.',
    example:'You attack with a shortsword and then with the dagger in your other hand.',
    except:['You can throw either weapon instead, if it has the thrown property.'],
    quotes:[['2014:two-weapon-fighting','','melee attack with it.']]}},
  changed:'The Nick property, which frees your Bonus Action, is new in 2024.'},
 {id:'smite',title:'Divine Smite',ask:/(?<!\b(?:blinding|searing|thunderous|wrathful|staggering|banishing|shining|branding|eldritch) )\bsmit(?:e|es|ing)\b/,
  parts:{
   2024:{short:'Divine Smite is a spell. You cast it as a Bonus Action right after a hit with a Melee weapon or an Unarmed Strike, so once per turn at most.',
    why:'It adds 2d8 Radiant damage, and 1d8 more for each slot level above 1. Because it is a spell, it has a Verbal component and can be stopped by Counterspell or Silence.',
    example:'You hit twice in one turn. You can smite with one of the hits, because you have only one Bonus Action.',
    except:['A Fiend or an Undead takes 1d8 more.'],
    quotes:[['2024:divine-smite','','level above 1.'],['2024:one-spell-with-a-spell-slot-per-turn','On a turn,','cast a spell.']]},
   2014:{short:'Divine Smite is a class feature, not a spell. After a hit with a melee weapon you can spend a slot, without using an action.',
    why:'It adds 2d8 radiant damage for a 1st-level slot and 1d8 more for each higher level, up to 5d8. The rule names no limit per turn, so every hit can carry one.',
    example:'You hit twice in one turn and can smite both times, if you have two slots.',
    except:['An undead or a fiend takes 1d8 more.','It isn’t a spell, so Counterspell and Silence don’t stop it.'],
    quotes:[['2014:divine-smite','','a fiend.']]}},
  changed:'In 2014 it was a feature that worked on every hit. In 2024 it is a spell that takes your Bonus Action.'},
 {id:'rest',title:'What a Long Rest gives back',ask:/\blong rests?\b.*\b(?:give|gives|restor\w*|regain\w*|recover\w*|heal|heals|hit|work|works|interrupt\w*|exhaustion|fight|often|day|rules?|twice|how)\b|\b(?:how|hit dice|hit point dice|regain|recover|restore|interrupt\w*|two|what)\b.*\blong rests?\b/,
  parts:{
   2024:{short:'All your Hit Points and all spent Hit Point Dice, and one level of Exhaustion goes away.',
    why:'It takes at least 8 hours, 6 of them asleep. Then you must wait 16 hours before the next one.',
    example:'You used 5 Hit Point Dice yesterday. After the rest you have all of them again.',
    except:['Rolling Initiative, taking damage, casting a spell other than a cantrip or 1 hour of exertion interrupts it. You can go on resting, but each interruption adds 1 hour.'],
    quotes:[['2024:long-rest','During a Long Rest','another one.'],['2024:long-rest','You regain all lost','Hit Point Dice.'],['2024:long-rest','Exhaustion Reduced.','decreases by 1.'],['2024:long-rest','A Long Rest is stopped','to finish.']]},
   2014:{short:'All your hit points, and spent Hit Dice up to half of your total.',
    why:'It takes at least 8 hours, and you can benefit from only one in 24 hours.',
    example:'With 8 Hit Dice you get back up to 4.',
    except:['At least 1 hour of walking, fighting, casting or similar activity means starting over.'],
    quotes:[['2014:long-rest','If the rest is interrupted','gain its benefits.']]}},
  changed:'In 2014 you got back only half of your Hit Dice. In 2024 you get back all of them.'},
 {id:'hide',title:'Hiding',ask:/\b(?:hid(?:e|es|ing)|(?:stay|staying|remain|am i|are you|still|while) hidden)\b(?!.*\b(?:cast|spell|blindsight|truesight)\b)/,
  parts:{
   2024:{short:'Take the Hide action and roll a DC 15 Dexterity (Stealth) check. On a success you count as Invisible while hidden.',
    why:'You must be Heavily Obscured or behind Three-Quarters or Total Cover, and out of every enemy’s line of sight. Your total is the DC for anyone who searches for you.',
    example:'You roll 19 behind a wall. An enemy needs a Wisdom (Perception) check of 19 to find you.',
    except:['Dim Light only makes a place Lightly Obscured, which isn’t enough by itself.','You stop being hidden after a sound louder than a whisper, an attack roll or a spell with a Verbal component.'],
    quotes:[['2024:hide','','Verbal component.'],['2024:light','Dim Light.','Lightly Obscured area.']]},
   2014:{short:'Make a Dexterity (Stealth) check. Whoever searches for you rolls Wisdom (Perception) against it.',
    why:'The DM decides when hiding is possible. You can’t hide from a creature that sees you clearly. Creatures that aren’t searching use their passive Perception.',
    example:'You roll 15. A guard with a passive Perception of 13 doesn’t notice you.',
    except:['Noise gives your position away, and so does coming out into the open in most fights.'],
    quotes:[['2014:hiding','The GM decides','knocking over a vase.'],['2014:hiding','In combat,','usually sees you.'],['2014:hiding','To determine whether','(Perception) score']]}},
  changed:'2024 sets a DC of 15, says which cover you need and gives you the Invisible condition while hidden.'},
 {id:'dying',title:'Dropping to 0 Hit Points',ask:/\bdeath sav(?:e|es|ing)\b|\b(?:at|to|with|have|on|reach|hit) (?:0|zero) (?:hp|hit points?)\b/,
  parts:Object.fromEntries(['2024','2014'].map(e=>[e,{short:'You fall unconscious. At the start of each of your turns, roll a d20: 10 or higher is a success. Three successes make you stable, three failures kill you.',
    why:'The successes and failures don’t have to come in a row. Any healing ends it and wakes you up.',
    example:'You roll 14, 6 and 11. That is two successes and one failure, so you keep rolling.',
    except:['A 1 counts as two failures. A 20 gives you 1 Hit Point back.','Damage while you are at 0 Hit Points is a failure, and a critical hit is two.','If the damage from one hit at 0 Hit Points equals or exceeds your Hit Point maximum, you die.'],
    quotes:[[e+':falling-unconscious','','regain any '+(e==='2024'?'Hit Points':'hit points')],[e+':death-saving-throws','Roll'+(e==='2024'?' 1d20.':' a d20.'),'']]}]))},
]

/** Cut a quote out of a rule. Returns undefined if the words aren't there, so a citation can't be invented. */
export function cite(/** @type {Rule[]} */rules,[id,from,to]){
 const r=rules.find(x=>x.id===id)
 if(!r)return undefined
 const start=from?r.text.indexOf(from):0,end=to?r.text.indexOf(to,Math.max(0,start)):r.text.length
 return start<0||end<0?undefined:/** @type {Quote} */({rule:id,title:r.title,page:r.page,edition:r.edition,text:r.text.slice(start,end+to.length)})
}

/* ---------- Is this about the rules? ---------- */
const straight=q=>q.toLowerCase().replace(/[’‘`]/g,"'").replace(/\s+/g,' ').trim()
// Someone looking for a spell, not for a ruling.
const seeks=/\b(?:which|what|any|some|best|good|a|recommend|suggest|give me|show me|list|find) (?:\w+ ){0,3}(?:spells?|cantrips?|rituals?) (?:to|for|that|which|can|could|should|would|will|let|lets|do i|do we|help|work|with|without|i can|i could|are)\b|\b(?:what|which) (?:else )?(?:can|could|should|do|would) (?:i|we) (?:\w+ )?(?:cast|use|take|pick|prepare|learn|do)\b|\b(?:recommend|suggest)\b|\b(?:looking for|need|want) (?:an?|some|something|to)\b|\bhow (?:do|can|could|should|would) (?:i|we) (?!ready|cast (?:\w+ ){1,4}(?:as a ritual|at a higher)|identify|calculate|roll|end|dismiss)|\bhelp me\b/
const needs=/^do (?:i|you|we) (?:\w+ )?(?:need|want)\b/
const asks=/^(?:(?:ok(?:ay)?|so|wait|but|and|hey|hi|quick|rules?|rule question|question|in|for|under|with|by|raw|also|beeatrice)\b[^?]{0,30}?[,:]? )?(?:can|could|does|do|did|is|are|am|will|would|may|must|should|if|when|what happens|what breaks|what ends|what changed|what counts|what is the|what's the|how|why|who|explain)\b|\?\s*$|\b(?:rules?|raw|rules as written|allowed|legal)\b/
const plainRules=/\b(?:rules? (?:for|on|about|say|says|of|as written|question)|(?:the|official) rules?\b|raw\b|rules-wise|by the book|allowed to|is it legal|legal to|what changed|(?:difference|differences|changes?) between (?:the )?(?:2014|2024|5e|5\.5e?|old|new)|(?:2014|2024|old|new) (?:rules|version|edition)|(?:in|for) (?:2014|2024))\b/
// Things the documents define, asked about by name.
const terms='advantage|disadvantage|blinded|charmed|deafened|frightened|grappled|incapacitated|invisible|paralyzed|petrified|poisoned|prone|restrained|stunned|unconscious|exhaustion|concentration|cover|half cover|total cover|surprise|initiative|bonus actions?|reactions?|spell slots?|cantrips?|rituals?|spell save dc|spell attack(?: bonus| modifier)?|saving throws?|death saves?|death saving throws?|critical hits?|temporary hit points|temp hp|resistance|vulnerability|immunity|difficult terrain|opportunity attacks?|short rests?|long rests?|blindsight|darkvision|truesight|tremorsense|magic action|emanations?|areas? of effect|line of sight|multiclass(?:ing)? spell slots?|proficiency bonus|dodge|disengage|help action|hide action|study action|ready action|heroic inspiration|falling|suffocat(?:ion|ing)|two-weapon fighting|spell components?|verbal components?|somatic components?|material components?|difficulty class|passive perception|heavily obscured|lightly obscured|dim light|bright light'
const defined=new RegExp('\\b(?:how (?:long |many |much |far )?(?:does|do|is|are)|what (?:does|do|is|are|happens (?:when|if|with))|explain|define|when (?:does|do))\\b[^?]{0,24}\\b(?:'+terms+')\\b(?: (?:condition|work|works|mean|means|do|does|calculated|rules?|function|end|ends|in|for|under))?')
const economy=/\b(?:two|2|another|second|more than one|multiple) (?:bonus actions?|reactions?|actions?)\b.*\b(?:turn|round)\b/
const hebrewRules=/(?:^|\s)(?:מותר|האם|חוקי|החוקים|חוקים|חוק|לפי החוק\S*|מה קורה (?:אם|כש\S*)|מה השתנה|אפשר להטיל|(?:מה|איך) (?:שובר|נשבר)|יכולה? להטיל|איך עובד\S*|מה ההבדל)(?=[\s?,.!]|$)/
const hebrewTopics=[
 ['two-spells',/(?:שני|שתי|2|כמה) לחשים|פעולת? בונוס.*(?:לחש|להטיל)/],['cast-concentrating',/(?:להטיל|לחש).*(?:בזמן|תוך|כש\S*|עם).*ריכוז|שני לחשי ריכוז/],['break-concentration',/(?:שובר|מאבד|לאבד|נשבר|שבירת).*ריכוז|ריכוז.*(?:נשבר|נזק|הצלה)/],
 ['grappled',/(?:להטיל|לחש).*(?:אחוז|תפוס|כבול|קשור|מרותק)/],['underwater',/מתחת למים|תת.?מימי/],['opportunity',/התקפת? הזדמנות/],['ritual',/(?:כ|ב)?(?:ריטואל|טקס)/],['silence',/(?:שתיקה|דממה|רכיב\S* (?:קולי|מילולי|ורבלי)|בלי לדבר|מושתק)/],
 ['armor',/שריון/],['ready',/(?:להכין|מכין|ready).*(?:פעולה|לחש)/i],['critical',/קריטי/],['incapacitated',/משותק|המום|מחוסר הכרה/],['changes',/מה (?:השתנה|ההבדל).*(?:2014|2024)/]]

const old=/\b(?:2014|5\.0|legacy|old (?:rules|version|edition|phb)|original 5e|5e14)\b|הישנ/,newer=/\b(?:2024|5\.5e?|new (?:rules|version|edition|phb)|revised|5e24|one ?d&?n?d)\b|החדש/
const compares=/\b(?:chang(?:e|es|ed)|differen(?:t|ce|ces)|compare|versus|vs)\b|השתנה|הבדל/
const counters=/\bcounterspell(?:s|ed|ing)?\b/
const forced=/\b(?:forced movement|push(?:es|ed|ing)?|pull(?:s|ed|ing)?|shov(?:e|es|ed|ing)|knock(?:s|ed|ing)? (?:\w+ ){0,3}(?:into|through)|mov(?:e|es|ed|ing) (?:\w+ ){1,4}(?:into|onto|through)|thrown? (?:\w+ ){0,3}into)\b/
const names=(/** @type {string} */q)=>topics.filter(t=>t.ask.test(q)&&(!t.strict||asks.test(q)&&!/\b(?:want|need|help)\b/.test(q)))

/** The spells a question names. A one-word name such as Shield or Light counts only where a spell is meant. */
export function spellsNamed(question,/** @type {any[]} */spells){
 const found=[]
 let text=' '+question.replace(/[’‘`]/g,"'").replace(/[^\p{L}\p{N}'/-]+/gu,' ')+' '
 for(const s of [...spells].sort((a,b)=>b.name.length-a.name.length)){
  const name=s.name.replace(/[’‘`]/g,"'").replace(/[^\p{L}\p{N}'/-]+/gu,' '),at=text.toLowerCase().indexOf(' '+name.toLowerCase()+' ')
  if(at<0)continue
  if(!name.includes(' ')){
   const written=text.slice(at+1,at+1+name.length),before=text.slice(0,at)
   const meant=/\b(?:cast|casting|casts|spell|counterspell|against|concentrating on|on|use|using|ready|readied|then|after|and|upcast|does|with|inside|dispel|while|into)$/i
   const capital=/^\p{Lu}/u.test(written)&&before.trim()
   if(!capital&&!(name.length>4&&meant.test(before)))continue
   if(/^(?:Shield|Silence|Light|Darkness|Sleep|Command|Fear|Slow|Web)$/i.test(name)&&!capital&&!/\b(?:cast|casting|casts|counterspell|concentrating on|ready|readied|upcast|then|spell)$/i.test(before))continue
  }
  found.push({s,at})
  text=text.slice(0,at+1)+'#'.repeat(name.length)+text.slice(at+1+name.length)
 }
 // The same name can stand in the library twice, once for each edition.
 return found.sort((a,b)=>a.at-b.at).map(f=>f.s)
}

/** Words that lean on the question before: "and in 2014?", "what about Fireball?", "why?". */
const leans=/^(?:and|but|what about|how about|what if|so|also|even|in|why|is that|does that|for|under)\b.{0,80}$/
/** "Can I ready Misty Step?" asks what "Can I ready a spell?" asks. */
const generic=(q,/** @type {any[]} */named)=>named.reduce((t,s)=>t.replace(s.name.toLowerCase().replace(/[’‘`]/g,"'"),'a spell'),q)

/**
 * Whether a question is about how the rules work rather than which spell to choose. `before` is the last question if
 * that one was answered here, so "and in 2014?" stays with the rules.
 */
export function isRules(question,before='',spells=/** @type {any[]} */([])){
 const q=straight(question)
 if(/[א-ת]/.test(q))return hebrewRules.test(q)&&(hebrewTopics.some(([,r])=>/** @type {RegExp} */(r).test(q))||/חוק(?:י|ים)?(?![א-ת])|החוקים|2014|2024/.test(q)||counters.test(q))
 if(before&&leans.test(q)&&!/\b(?:spells?|cantrips?) (?:to|for|that|with|without)\b|\b(?:something|anything|else|another)\b/.test(q)&&(!compares.test(q)||old.test(q)||newer.test(q)))return old.test(q)||newer.test(q)||/^(?:why|is that|does that|even|what if)\b/.test(q)||names(q).length>0||/^(?:and|(?:what|how) about)\b/.test(q)&&q.split(' ').length<8&&spellsNamed(question,spells).length>0
 if(seeks.test(q.replace(needs,'do i'))&&!/\b(?:rules? (?:for|on|about|say|says|as written)|how many spells)\b/.test(q))return false
 if(!asks.test(q))return false
 return names(q).length>0||names(generic(q,spellsNamed(question,spells))).length>0||rulings.some(r=>r.ask.test(q))||plainRules.test(q)&&!/^(?:list|show)\b/.test(q)||defined.test(q)||economy.test(q)||/\bcounterspell be countered|counter(?:spell)? a counterspell\b/.test(q)||counters.test(q)&&/\b(?:against|work|works|on|stop|stops|counter|can (?:i|you|we)|react)\b/.test(q)&&!/\b(?:avoid|prevent|protect|beat|survive)\b/.test(q)||forced.test(q)&&/^(?:does|do|can|is|if|would|will|what happens)\b/.test(q)&&/\b(?:damage|trigger|triggers|count|counts|enter|enters|take|takes)\b/.test(q)
}

/* ---------- Finding passages ---------- */
const stop=new Set('a an and are as at be been but by can cant could do does doesnt did for from get gets had has have he her him his how i if in into is it its make may me more most must my no not of off on one or our out over own per she should so some such than that the their them then there these they this to too under up us use used using was we were what when where which while who why will with work works would you your rule rules raw spell spells cast casting dnd 2014 2024 edition allowed still any happens happen'.split(' '))
const stem=w=>w.length>5?w.replace(/(?:ing|ed|es|s)$/,''):w.length>3?w.replace(/s$/,''):w
const words=text=>straight(text).replace(/\bhow (?:long|many|much|far)\b/g,'').replace(/'/g,'').split(/[^a-z0-9]+/).filter(w=>w.length>1&&!stop.has(w)).map(stem)
const same={hidden:'hide',knocked:'prone',ko:'unconscious',temp:'temporary',hp:'hit',ac:'armor',dc:'difficulty',aoe:'area',crit:'critical',underwater:'underwater',drown:'suffocat',teleport:'teleport',mounted:'mount',horse:'mount',slot:'slot'}
/** The passages of one edition closest to a question, best first. */
export function searchRules(/** @type {Rule[]} */rules,question,edition,most=6){
 const wanted=[...new Set(words(question).flatMap(w=>same[w]?[w,stem(same[w])]:[w]))],rows=rules.filter(r=>r.edition===edition)
 const read=rows.map(r=>({r,title:new Set(words(r.title.replace(/ \[.*/,''))),body:words(r.text)}))
 const average=read.reduce((n,d)=>n+d.body.length,0)/Math.max(1,read.length)
 const rare=new Map(wanted.map(w=>{const n=read.filter(d=>d.title.has(w)||d.body.includes(w)).length;return [w,Math.log(1+(read.length-n+.5)/(n+.5))]}))
 return read.map(d=>{
  let score=0,hits=0
  for(const w of wanted){
   const n=d.body.filter(x=>x===w).length,named=d.title.has(w)
   if(n||named)hits++
   score+=rare.get(w)*((n*2.2)/(n+1.2*(.25+.75*d.body.length/average))+(named?2.5/Math.sqrt(d.title.size):0))
  }
  return {r:d.r,score:score*(hits/Math.max(1,wanted.length)+.3)}
 }).filter(d=>d.score>1).sort((a,b)=>b.score-a.score).filter((d,i,all)=>d.score>all[0].score*.3).slice(0,most).map(d=>d.r)
}
const whole=(/** @type {Rule} */r)=>/** @type {Quote} */({rule:r.id,title:r.title,page:r.page,edition:r.edition,text:r.text})
/** The text of a spell as this library has it. Most aren't in the free documents, so a guide is marked as one. */
const shelf={XPHB:'Player’s Handbook (2024)',XGE:'Xanathar’s Guide to Everything (2017)',TCE:'Tasha’s Cauldron of Everything (2020)',FTD:'Fizban’s Treasury of Dragons (2021)',EGW:'Explorer’s Guide to Wildemount (2020)',SCC:'Strixhaven: A Curriculum of Chaos (2021)',BMT:'The Book of Many Things (2023)'}
const spellText=(/** @type {any} */s)=>/** @type {Quote} */({rule:'spell:'+s.id,title:s.name,page:0,edition:s.edition||'',...(!s.modified&&s.source!=='Homebrew'&&shelf[s.source]&&{from:shelf[s.source]}),text:['Casting time: '+s.castingTime+'. Range: '+s.range+'. Duration: '+s.duration+(s.concentration&&!/concentration/i.test(s.duration)?' (Concentration)':'')+'.',s.description,s.higherLevels].filter(Boolean).join('\n').slice(0,1500),...(!/^SRD/.test(s.content||'')&&{guide:true})})

/* ---------- What a question's own spells change ---------- */
const slot=s=>s.level>0,letters=s=>[s.components?.verbal&&'V',s.components?.somatic&&'S',s.components?.material&&'M'].filter(Boolean).join(', ')
/** One sentence about the named spells, worked out from their records. @returns {string} */
function verdict(id,edition,/** @type {any[]} */named,question){
 const [a,b]=named,now=edition==='2024'
 if(id==='cast-concentrating'&&!a&&/\bconcentrat\w+ (?:on )?(?:two|2|both|multiple|more than one|several)\b|\b(?:two|2|both|multiple) concentration\b/.test(straight(question)))return 'No. Starting a second Concentration spell ends the one you hold.'
 if(id==='invisible'&&/\b(?:end|ends|break|breaks|stay|stays|lose|visible|drop|drops)\b/.test(straight(question)))return 'It depends on what made you invisible. The Invisibility spell ends once you attack or cast a spell, and Greater Invisibility doesn’t.'
 const strength=id==='jumping'&&/\b(?:strength|str)\b\D{0,12}(\d{1,2})\b|\b(\d{1,2}) (?:strength|str)\b/.exec(straight(question))
 if(strength){
  const n=+(strength[1]||strength[2])
  return 'With Strength '+n+' you can Long Jump up to '+n+' feet and High Jump up to '+Math.max(0,3+Math.floor((n-10)/2))+' feet, after moving 10 feet.'
 }
 const height=id==='falling'&&/\b(\d{1,5}) ?(?:feet|foot|ft)\b/.exec(straight(question))?.[1]
 if(height&&!a){
  const dice=Math.min(20,Math.floor(+height/10))
  return dice?'You take '+dice+'d6 Bludgeoning damage, '+(dice*3.5).toLocaleString('en')+' on average, and land Prone.':'A fall of less than 10 feet deals no damage.'
 }
 if(!a)return ''
 if(id==='two-spells'&&b){
  const bonus=named.find(s=>s.castingTime==='Bonus Action'),other=bonus===a?b:a,pair=a.name+' and '+b.name
  if(a.castingTime==='Action'&&b.castingTime==='Action')return pair+' don’t fit in one turn. Each takes your action, and you normally have one.'
  if(now)return slot(a)&&slot(b)?pair+' don’t fit in one turn, because both need a spell slot. A feature or item that casts one without a slot changes that.':pair+' fit in one turn. '+(slot(a)?b:a).name+' is a cantrip and needs no slot.'
  if(!bonus)return ''
  return !slot(other)&&other.castingTime==='Action'?pair+' fit in one turn, because '+other.name+' is a cantrip that takes 1 action.':pair+' don’t fit in one turn. Next to '+bonus.name+' only a cantrip with a casting time of 1 action is allowed.'
 }
 if(id==='cast-concentrating'){
  // "Cast Fly while concentrating on Haste" asks about Fly.
  const held=straight(question).match(/concentrating on (.+)/)?.[1]||'',next=named.find(s=>!held.startsWith(s.name.toLowerCase()))
  return next?next.concentration?'You can cast '+next.name+', but it needs Concentration, so the spell you hold ends.':'You can cast '+next.name+' and keep the spell you hold, because '+next.name+' doesn’t need Concentration.':''
 }
 if(id==='silence'){const s=named.find(s=>s.name!=='Silence')||a;return s.name==='Silence'?'':s.components?.verbal?s.name+' can’t be cast that way, because it has a Verbal component ('+letters(s)+').':s.name+' still works, because it has no Verbal component ('+(letters(s)||'none')+').'}
 if(id==='grappled')return a.components?.somatic?'You can cast '+a.name+'. It has a Somatic component, so you need one hand you can move.':'You can cast '+a.name+'. It has no Somatic component, so you don’t even need a hand for gestures.'
 if(id==='underwater')return [a.components?.verbal?a.name+' has a Verbal component, so ask your DM how speaking underwater works.':a.name+' has no Verbal component, so speaking isn’t an issue.',[a.damage?.type].flat().includes('Fire')&&'Its Fire damage meets Resistance underwater.'].filter(Boolean).join(' ')
 if(id==='ritual')return a.ritual?a.name+' has the Ritual tag, so you can cast it as a Ritual without a spell slot.':a.name+' doesn’t have the Ritual tag, so it always needs a normal casting.'
 if(id==='ready')return a.castingTime==='Action'?'You can Ready '+a.name+', because it takes an action.':a.name+' can’t be readied. Its casting time is '+a.castingTime+', and only a spell that takes an action qualifies.'
 if(id==='critical')return a.attack?.length?a.name+' makes an attack roll, so it can score a Critical Hit.':a.name+' doesn’t make an attack roll, so it can’t score a Critical Hit.'
 if(id==='upcast')return a.level?a.higherLevels||a.scalable?a.name+' gets stronger with a higher slot.':a.name+' gains nothing from a higher slot, apart from counting as a higher level.':a.name+' is a cantrip. It uses no slot and grows with your character level instead.'
 if(id==='materials'){const c=a.components||{};return !c.material?a.name+' has no Material component.':c.cost||c.consumed?a.name+' needs the real material'+(c.description?': '+c.description:'')+'.':'A pouch or focus is enough for '+a.name+'.'}
 if(id==='melee-range'&&a.attack?.length)return a.attack.some(k=>/ranged/i.test(k))?a.name+' is a ranged attack, so it has Disadvantage next to an enemy.':a.name+' is a melee attack, so this doesn’t affect it.'
 return ''
}

function counterspell(rules,edition,target,subtle=false){
 const now=edition==='2024',name=target?.name,seen=target&&letters(target)
 const level=target?.level||0
 return /** @type {Part} */(now?{
  short:subtle?'Usually not. Counterspell needs a creature that you see casting with components, and Subtle Spell removes them. Materials that are consumed or have a cost remain, so such a spell can still be countered.':!target?'It works against a creature within 60 feet that you see casting with Verbal, Somatic or Material components.':seen?'You can counter '+name+' if you see the caster within 60 feet, because it has components ('+seen+').':name+' can’t be countered. It has no components, so nothing triggers Counterspell.',
  why:'The caster makes a Constitution saving throw against your spell save DC. On a failure their spell does nothing and their action is wasted, but they keep the slot. The spell’s level makes no difference.',
  example:'A mage 40 feet away casts '+(name&&seen?name:'Fireball')+'. You use your Reaction, they fail the save, and the spell fizzles.',
  except:['You need an unused Reaction and a slot of level 3 or higher.','If you already used a slot this turn, you can’t cast it on your own turn.','A caster who hides, stands more than 60 feet away or uses Subtle Spell can avoid it.','Magical effects that aren’t being cast, such as a dragon’s breath, can’t be countered.'],
  quotes:[cite(rules,['2024:counterspell','You attempt','isn’t expended.']),cite(rules,['2024:counterspell','Reaction, which','components'])].filter(Boolean)
 }:{
  short:!target?'It works against a creature within 60 feet that you see casting a spell.':level<4?'Counterspell stops '+name+' without a roll, because it is '+(level?'level '+level:'a cantrip')+'.':'Counterspell can stop '+name+' with a check. It is level '+level+', so you need a DC '+(10+level)+' ability check, unless you use a slot of level '+level+' or higher.',
  why:'Spells of level 3 or lower fail at once. For higher ones you make a check with your spellcasting ability against 10 plus the spell’s level.',
  example:'A mage 40 feet away casts '+(name||'Fireball')+'. You see it and use your reaction.',
  except:['If they cast it with a higher slot, that higher level counts.','You need an unused reaction, and after a bonus action spell you can’t cast it on your own turn.','The rules don’t say whether you know which spell is being cast. Ask your DM.'],
  quotes:[cite(rules,['2014:counterspell','You attempt','has no effect.']),cite(rules,['2014:counterspell','1 reaction','casting a spell'])].filter(Boolean)
 })
}

/** "Does Moonbeam hurt when I move it onto someone?" asks about moving the area, not the creature. */
const moving=/\b(?:mov(?:e|es|ed|ing)|walk|run|fly)\b(?: \w+){0,4} (?:onto|over|into|through|past|near|next to|up to|towards?)\b/
const arrives=/[^.]*\b(?:area|emanation|sphere|cylinder|cloud|cube) (?:moves? into|enters?) (?:its|a creature's|a creature’s) space[^.]*\./i
const carried=(named,q)=>moving.test(q)&&!/\b(?:push|pull|shov|thrown?|knock)/.test(q)?named.find(s=>arrives.test(s.description||'')):undefined
function pushedInto(rules,edition,/** @type {any[]} */named,q=''){
 const own=carried(named,q)
 if(own&&edition==='2014')return /** @type {Part} */({short:'No. In the 2014 rules, moving the area onto a creature doesn’t count as entering it.',why:'The creature is affected if it is still inside when its own turn starts, or when it passes into the area.',quotes:[]})
 if(own)return /** @type {Part} */({short:'Yes. '+own.name+' affects a creature when its area moves into that creature’s space.',why:'The spell’s own text names this case, along with a creature that enters the area by itself.',except:['A creature is affected only once per turn, however often it happens.'],quotes:[{...spellText(own),text:own.description.match(arrives)[0].trim()}]})
 const area=named.find(s=>/\benters?\b|\bmoves? (?:into|onto|through)\b|\bstarts? its turn\b|\bends? its turn\b/i.test(s.description||''))
 const sentences=(area?.description||'').match(/[^.!?]*[.!?]/g)||[],line=sentences.filter(x=>/\benters?\b|\bmoves? (?:into|onto|through)\b|\bstarts? its turn\b|\bends? its turn\b/i.test(x)).join(' ').trim()
 const enters=/\benters?\b/i.test(line)
 const quotes=/** @type {Quote[]} */([area&&{...spellText(area),text:line},cite(rules,edition==='2024'?['2024:opportunity-attacks','You also don’t','or Reaction.']:['2014:opportunity-attacks','You also don’t','or reaction.'])].filter(Boolean))
 return /** @type {Part} */({
  short:!area?'Read the spell’s own words. “Enters the area” usually covers being pushed in, and “starts its turn there” doesn’t happen until that turn.':enters?'By its wording, being moved in counts. '+area.name+' says “enters” and doesn’t say that the creature has to move by itself.':area.name+' doesn’t mention entering. Its text looks at '+(/starts?/i.test(line)?'the start':'the end')+' of a turn instead.',
  why:'The core rules have no general rule for this, so the spell’s text decides. “Enters” doesn’t ask who caused the movement.'+(edition==='2024'?' The designers said so about the 2014 spells. I know of no official ruling that repeats it for 2024, so this is the common reading and your DM has the last word.':''),
  example:enters||!area?'You push an ogre into '+(area?.name||'a harmful area')+' with Thunderwave. It entered the area, so the effect applies.':undefined,
  except:['Many spells work only once per turn, so pushing a creature in and out doesn’t repeat the damage.','Moving the area onto a creature counts only if the spell says so.','Forced movement never provokes Opportunity Attacks.'],quotes})
}

function changes(rules,edition){
 return /** @type {Part} */({short:'For casters, the biggest change is the limit on spells per turn. It now counts spell slots instead of bonus action spells.',
  why:topics.filter(t=>t.changed&&t.id!=='two-spells').map(t=>t.title+': '+t.changed).join('\n')+'\nCounterspell: the caster now makes a Constitution save, and keeps the slot if they fail.',
  except:['This covers the general rules in the two free documents. Many single spells changed as well.'],
  quotes:[cite(rules,edition==='2024'?['2024:one-spell-with-a-spell-slot-per-turn','On a turn,','same turn.']:['2014:bonus-action','You can’t cast another','1 action.'])].filter(Boolean)})
}

/* ---------- Answering ---------- */
/**
 * @param {{rules:Rule[],spells:any[],question:string,before?:string,shown?:any,house?:string,language?:string,prefer?:Preference,ask?:(body:any)=>Promise<any>}} request
 * `prefer` is the edition the player chose. Words in the question, such as "in 2014", come first.
 * `before` is the last rules question, `shown` the spell that "this spell" means and `house` the campaign's own rules.
 * @returns {Promise<RulesAnswer>}
 */
export async function answerRules({rules,spells,question,before='',shown,house='',language='English',prefer='2024',ask}){
 const own=straight(question),short=before&&leans.test(own)&&!names(own).length&&!counters.test(own),q=short?straight(before)+' '+own:own,he=/[א-ת]/.test(question)
 const named=spellsNamed(short?before+' '+question:question,spells)
 if(!named.length&&shown&&/\b(?:this|that|the) spell\b|\bit\b|הלחש הזה/.test(own))named.push(shown)
 // Rules about familiars stand in the spell that calls one.
 if(/\bfamiliars?\b/.test(own)&&!named.length)named.push(...spells.filter(s=>s.name==='Find Familiar').slice(0,1))
 // The newest words choose the edition: "and in 2014?" after a question about 2024.
 const pick=text=>old.test(text)&&!newer.test(text)?'2014':newer.test(text)?'2024':'',wished=pick(own)||pick(q)
 let edition=/** @type {'2024'|'2014'} */(wished||(prefer==='2014'?'2014':'2024'))
 const change=old.test(q)&&newer.test(q)||compares.test(q),both=change||prefer==='both'&&!wished
 const answer=(/** @type {string} */title,/** @type {Record<string,Part>} */parts,more={})=>/** @type {RulesAnswer} */({title,edition,parts,sure:'rules',source:'guide',spells:named.map(s=>s.id),asked:(short?before+' '+question:question).slice(-300),...(both&&{compare:true}),notes:notes(named,house,q,edition),...more})
 const make=(/** @type {(e:string)=>Part} */f)=>({2024:f('2024'),2014:f('2014')})
 /** What official sources say about a written answer goes under it, for the edition it belongs to. */
 const cleared=(/** @type {string} */topic,/** @type {(e:string)=>Part} */f)=>make(e=>{const clear=clarify(topic,e,q);return {...f(e),...(clear.length&&{clear})}})
 // A ruling about exactly this question says more than a general topic does.
 const official=!he&&!change?direct(q,edition):undefined,ruled=official&&(official.kind==='optional'||official.edition===edition)?official:undefined
 const id=he?hebrewTopics.find(([,r])=>/** @type {RegExp} */(r).test(own))?.[0]:''
 let found
 if(counters.test(q)&&!names(own).some(t=>t.id==='silence'||t.id==='two-spells')){
  const target=named.find(s=>s.name!=='Counterspell')
  if(compares.test(q)&&!target)found=answer('Counterspell, 2014 and 2024',make(e=>({...counterspell(rules,e),short:'In 2014 the level of the spell decided. In 2024 the caster makes a Constitution save and keeps the slot if they fail.'})))
  else found=answer(target?'Counterspell against '+target.name:'Counterspell',cleared('counterspell',e=>counterspell(rules,e,target,/\bsubtle\b/.test(q))),{changed:'In 2014 the level of the spell decided. In 2024 the caster makes a Constitution save.'})
 }else if((forced.test(q)||carried(named,q))&&!/opportunity|provok/.test(q)&&(named.length||!names(own).some(t=>t.id==='shove'||t.id==='grapple')))found=answer('Forced movement into an area',cleared('forced',e=>pushedInto(rules,e,named,q)),{sure:edition==='2014'?'intent':carried(named,q)?'rules':'common'})
 else{
  const topic=id?topics.find(t=>t.id===id):names(own)[0]||names(generic(own,named))[0]||(short?names(q)[0]:undefined)||bySpells(q,named)
  if(ruled&&(!topic||topic.id!==ruled.topic))found=answer(ruled.title,make(e=>e===edition?{short:ruled.text,why:ruled.more,quotes:[],clear:[ruled],led:true}:{short:'',why:'',quotes:searchRules(rules,q,e).slice(0,2).map(whole)}),{sure:ruled.kind})
  else if(topic)found=answer(topic.title,cleared(topic.id,e=>{
   const {quotes,...part}=topic.parts[e],line=verdict(topic.id,e,named,question)
   return {...part,...(line&&{short:line,why:(topic.id==='cast-concentrating'&&!named.length?'':part.short+' ')+part.why}),quotes:quotes.map(x=>cite(rules,x)).filter(Boolean)}
  }),{sure:topic.sure||'rules',changed:topic.changed})
  // Whether one spell needs Concentration stands in its own entry, if the library has that edition.
  else if(named.length===1&&!change&&/\bconcentration\b/.test(own)&&/^(?:does|is|do)\b/.test(own)&&!/\b(?:break|end|lose|while|when|if|save)\b/.test(own)&&(named[0].edition||'2024')===edition)found=answer('Does '+named[0].name+' need Concentration?',make(e=>e===edition?{short:named[0].concentration?'Yes. '+named[0].name+' needs Concentration and lasts '+named[0].duration.toLowerCase().replace(/^concentration, /,'')+'.':'No. '+named[0].name+' doesn’t need Concentration.',why:'',quotes:[spellText(named[0])]}:{short:'',why:'',quotes:[]}))
  else if(change&&named.length)found=answer('Changes to '+named[0].name,make(()=>({short:'I can’t compare the two versions of '+named[0].name+'. This library has one text for each spell, and the free documents I search cover the general rules.',why:'',quotes:[spellText(named[0])]})),{sure:'unknown'})
  else if(id==='changes'||change&&!named.length&&!defined.test(q)&&!searchable(q))found=answer('What changed from 2014 to 2024',make(e=>changes(rules,e)))
 }
 if(found&&!he)return found
 // Everything else rests on the closest passages. A Hebrew question about a written topic is explained from its quotes.
 const text=he?own.replace(/[א-ת]\S*/g,' ')+' '+(found?.title||''):q
 const near=make(e=>({short:'',why:'',quotes:(found?found.parts[e].quotes:[]).concat(searchRules(rules,text,e).map(whole)).filter((x,i,all)=>all.findIndex(y=>y.rule===x.rule)===i).slice(0,6)}))
 const about=(/** @type {Quote} */p)=>words(p.title).some(w=>words(q).includes(w))
 // The 2014 rules answer only what the 2024 rules leave open.
 const suits=(/** @type {string} */e)=>near[e].quotes.slice(0,2).some(about)
 // A passage that never mentions what was asked is no answer, and the page says so.
 const vague=(/** @type {string} */e)=>{const top=new Set(near[e].quotes.slice(0,3).flatMap(p=>words(p.title+' '+p.text))),asked=words(named.reduce((t,s)=>t.replace(s.name.toLowerCase(),' '),q));return !asked.every(w=>top.has(w)||top.has(stem(same[w]||w)))}
 const older=!found&&!wished&&!both&&edition==='2024'&&!suits('2024')&&suits('2014')&&!vague('2014')
 if(older)edition='2014'
 const texts=named.slice(0,2).map(spellText)
 // In Hebrew the AI mostly translates the written answer.
 const written=found&&found.parts[edition],guide=written?[/** @type {Quote} */({rule:'guide',title:'',page:0,edition,text:[written.short,written.why,written.example&&'Example: '+written.example,...(written.except||[])].filter(Boolean).join('\n').slice(0,1600)})]:[]
 const passages=[...guide,...near[edition].quotes,...(both?near[edition==='2024'?'2014':'2024'].quotes.slice(0,3):[]),...texts].slice(0,9)
 // Without an explanation a passage counts as the answer only if the question asks about just that heading.
 const asked=words(named.reduce((t,s)=>t.replace(s.name.toLowerCase().replace(/[’‘`]/g,"'"),' '),q)),head=(/** @type {Quote} */p)=>words(p.title.replace(/ \[.*/,''))
 const filler=new Set(words('action actions condition conditions rule rules property properties attack throw throws saving spell spells turn turns weapon weapons'))
 const exact=(/** @type {string} */e)=>named.length?undefined:near[e].quotes.find(p=>head(p).some(w=>asked.includes(w))&&head(p).every(w=>asked.includes(w)||w===stem('weapons'))&&asked.every(w=>head(p).includes(w)||filler.has(w)))
 const close=(/** @type {string} */e)=>near[e].quotes.filter(p=>{const text=new Set(words(p.title+' '+p.text)),known=asked.filter(w=>text.has(w)||text.has(stem(same[w]||w))).length;return known&&(named.length?head(p).length&&head(p).every(w=>asked.includes(w)):head(p).some(w=>asked.includes(w)||asked.some(a=>same[a]&&stem(same[a])===w))||known>asked.length/2)}).slice(0,named.length?1:3)
 const bare=make(e=>{
  const hit=exact(e),rows=hit?[hit]:close(e)
  return {...near[e],quotes:[...texts,...rows],short:both&&rows.length?'Compare the wording of both editions below.':hit?'This is what the '+e+' rules say about '+hit.title.replace(/ \[.*/,'')+'.':rows.length&&texts.length?'I have no written answer to this. Read the text of '+named[0].name+' and the passage below.':rows.length?'I have no written answer to this. These passages from the free '+e+' rules come closest.':texts.length&&!asked.length&&(named[0].edition||'2024')===e?'This is the text of '+named[0].name+'.':texts.length?'I couldn’t find this in the free '+e+' rules. The text of '+named[0].name+' may answer it.':'I couldn’t find this in the free '+e+' rules.'}
 })
 const lead=exact(edition)||close(edition)[0]
 const plain=found||answer(named[0]?.name||lead?.title.replace(/ \[.*/,'')||'Rules',bare,{sure:exact(edition)||(named.length===1&&!asked.length&&(named[0].edition||'2024')===edition)?'rules':'unknown',source:'passages',edition,...(older&&{older})})
 if(!ask||!passages.length)return plain
 const reply=await ask({mode:'rules',question:question.slice(0,600),...(before&&{earlier:before.slice(0,200)}),language,edition:both?'both':edition,passages:passages.map(p=>[p.rule==='guide'?'Reviewed answer. Follow it closely and give it in the player’s language':(p.page?documentName[/** @type {'2024'} */(p.edition)]:p.guide?'Summary of a spell, not the full rules':'Spell text')+': '+p.title,p.text.slice(0,1600)])})
 if(reply?.failure)return {...plain,failure:reply.failure}
 const part=grounded(reply,passages,question+' '+before)
 if(part&&found&&!part.quotes.length)part.quotes=found.parts[edition].quotes
 if(!part)return {...plain,failure:'invalid_reply'}
 return {...plain,parts:{...plain.parts,[edition]:part},source:'gemini',sure:found?found.sure:reply.certain==='clear'&&!gap.test(part.short+' '+part.why)?'rules':reply.certain==='not_covered'?'unknown':'dm'}
}
const searchable=q=>words(q.replace(/\b(?:chang\w*|differen\w*|compare\w*|between|versus|new|old|biggest|main|casters?|spellcast\w*|magic|players?|5e|5|important)\b/g,' ')).length>0
/** Naming two spells and a turn, or one spell held while casting another, is enough to know the topic. */
function bySpells(q,named){
 const topic=id=>topics.find(t=>t.id===id)
 return named.length>1&&/\b(?:turn|round|together|both|bonus action)\b/.test(q)?topic('two-spells'):undefined
}

/** What the campaign adds: changed spells, summaries, and house rules that share the question's words. */
function notes(/** @type {any[]} */named,house,q,edition='2024'){
 const out=[]
 const other=edition==='2014'?named.filter(s=>s.edition==='2024').map(s=>s.name):[]
 if(other.length)out.push('This library has only the 2024 text of '+other.join(' and ')+'. In 2014 it may work differently.')
 for(const s of named){
  if(s.modified)out.push('Your DM changed '+s.name+', and this answer uses that version.'+(s.dmNote?' DM note: '+s.dmNote:''))
  if(!/^SRD/.test(s.content||''))out.push('The library has only a summary of '+s.name+'. Its full text may add exceptions.')
 }
 const wanted=new Set(words(q)),lines=house.split(/\n|(?<=[.!?])\s+/).map(l=>l.trim()).filter(l=>words(l).some(w=>wanted.has(w)))
 if(lines.length)out.push('House rule in this campaign: '+lines.slice(0,3).join(' '))
 return out
}

const numbers=text=>text.match(/\d+/g)||[]
const authority=/dungeon master(?:'|’)?s guide|monster manual|player(?:'|’)?s handbook|xanathar|tasha(?:'|’)s cauldron|sage advice|errata|crawford|perkins|\b(?:dmg|phb|xge|tce|srd|reddit|stack ?exchange)\b|\bpage \d/gi
/** Accept an explanation only if it names passages it was given, and every number and book in it stands in them. */
/** An answer that admits a gap isn’t the rules as written, whatever the AI calls it. */
const gap=/\bno (?:\w+ )?(?:rules?|mention|information)\b|\b(?:do|does)(?:n['’]t| not) (?:\w+ )?(?:address|specify|mention|state|cover|define|forbid|prohibit|prevent)\b|\bnot (?:\w+ )?(?:addressed|specified|mentioned|covered|stated)\b/i
export function grounded(reply,/** @type {Quote[]} */passages,question){
 if(!reply||typeof reply.short!=='string'||!reply.short.trim()||typeof reply.explanation!=='string')return undefined
 const uses=[...new Set(Array.isArray(reply.uses)?reply.uses:[])].filter(i=>Number.isInteger(i)&&passages[i])
 if(!uses.length&&reply.certain!=='not_covered')return undefined
 const known=new Set(numbers(passages.map(p=>p.text).join(' ')+' '+question+' 2014 2024 1 2')),given=(passages.map(p=>p.text).join(' ')+' '+question).toLowerCase(),true_=text=>numbers(text).every(n=>known.has(n))&&(text.match(authority)||[]).every(b=>given.includes(b.toLowerCase()))
 if(!true_(reply.short)||!true_(reply.explanation))return undefined
 const example=typeof reply.example==='string'&&reply.example.trim()&&true_(reply.example)?reply.example.trim():undefined
 return /** @type {Part} */({short:reply.short.trim(),why:reply.explanation.trim(),...(example&&{example}),except:(Array.isArray(reply.exceptions)?reply.exceptions:[]).filter(x=>typeof x==='string'&&x.trim()&&true_(x)).slice(0,4),quotes:uses.map(i=>passages[i]).filter(p=>p.rule!=='guide').slice(0,4)})
}
export const allTopics=topics
