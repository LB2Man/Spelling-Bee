// Questions about how the rules work. [question, the written topic that should answer it, or '' for a search of the
// rulebook]. The `dev` half was used to build the check, the `test` half only to score it.
export const rulesQuestions = {
  dev: [
    ['Can I cast two leveled spells in one turn?', 'Two spells in one turn'], ['Can I cast Healing Word and Cure Wounds on the same turn?', 'Two spells in one turn'],
    ['Can I cast a spell while concentrating on another one?', 'Casting while concentrating'], ['Can I cast Fly while concentrating on Haste?', 'Casting while concentrating'],
    ['Does Counterspell work against Misty Step?', 'Counterspell against Misty Step'], ['Can I use Shield after casting Fireball this turn?', 'Shield after another spell'],
    ['Can I cast a spell while grappled?', 'Casting while grappled or restrained'], ['Do verbal components work underwater?', 'Casting underwater'],
    ['Does forced movement trigger Spirit Guardians damage?', 'Forced movement into an area'], ['What changed between 2014 and 2024 rules?', 'What changed from 2014 to 2024'],
    ['Does teleporting provoke opportunity attacks?', 'Opportunity Attacks and magical movement'], ['What breaks concentration?', 'Losing Concentration'],
    ['Can I cast Fireball if I am silenced?', 'Casting while silenced or gagged'], ['Can I ready a spell?', 'Readying a spell'], ['Do two Bless spells stack?', 'Stacking the same or different spells'],
    ['Can a spell crit?', 'Critical hits with spells'], ['Can wizards cast in plate armor?', 'Casting in armor'], ['How does exhaustion work in 2024?', 'Exhaustion'],
    ['How does surprise work?', 'Surprise'], ['What does the prone condition do?', ''], ['How do death saving throws work?', 'Dropping to 0 Hit Points'], ['What are the rules for falling?', ''],
    ['אפשר להטיל שני לחשים בתור אחד?', 'Two spells in one turn'], ['מותר להטיל לחש כשאני אחוז?', 'Casting while grappled or restrained'],
  ],
  test: [
    ['Is it legal to cast Misty Step and then Fireball in the same turn?', 'Two spells in one turn'], ['How many spells can I cast in a turn?', 'Two spells in one turn'],
    ['If I’m concentrating on Bless, can I cast Hold Person?', 'Casting while concentrating'], ['What is the concentration save DC?', 'Losing Concentration'],
    ['Will Counterspell stop Wall of Force?', 'Counterspell against Wall of Force'], ['Can I counterspell a cantrip?', 'Counterspell'],
    ['Am I able to cast spells when restrained?', 'Casting while grappled or restrained'], ['Can you cast Fire Bolt underwater?', 'Casting underwater'],
    ['If I push someone into Wall of Fire, does it take damage?', 'Forced movement into an area'], ['Do I need to see my target to cast a spell through a window?', 'Seeing and reaching a target'],
    ['Does Misty Step provoke an attack of opportunity?', 'Opportunity Attacks and magical movement'], ['Do I need a spell slot to cast Detect Magic as a ritual?', 'Casting a Ritual'],
    ['Do I need a free hand for somatic components with sword and shield?', 'Free hands, weapons and shields'], ['Does a component pouch replace a diamond with a cost?', 'Material components and focuses'],
    ['Do I have disadvantage on Eldritch Blast when an enemy is adjacent?', 'Ranged spells next to an enemy'], ['Does fire resistance apply before or after I save for half damage?', 'Half damage, Resistance and rounding'],
    ['Can a paralyzed creature keep concentrating?', 'Casting while stunned, paralyzed or incapacitated'], ['What happens if I upcast Magic Missile?', 'Casting with a higher slot'],
    ['Can I drop concentration at any time?', 'Losing Concentration|Ending your own spell early'], ['Does an emanation affect me?', 'Areas that start from you'],
    ['What is half cover?', '|Seeing and reaching a target'], ['How does initiative work?', ''], ['What does the poisoned condition do?', ''], ['How long is a short rest?', ''],
    ['How do temporary hit points work?', ''], ['What are the official rules for hiding?', 'Hiding'], ['מה שובר ריכוז?', 'Losing Concentration'], ['האם אפשר להטיל לחש מתחת למים?', 'Casting underwater'],
  ],
}
