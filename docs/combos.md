# How combinations are found and checked

The Combo Finder knows 131 distinct ideas for 328 spells: 38 written rules, 80 checked pairs and 13 plans with three spells. A rule such as “restrain the target, then cast a spell with an attack roll” fits many spells, so the ideas cover 2,112 sets of spells. Interchangeable spells share one card. No AI is involved, so the same spells always give the same answer, offline and for free.

## Where they come from

| Source | Where | How many |
|---|---|---|
| Rules that look for interactions, such as “forced movement” with “an area that hurts whoever enters it” | `recipes` in `src/utils/combos.mjs` | Most of them |
| Pairs with their own explanation | `pairs` in `src/utils/combo-list.mjs` | 80 |
| Plans with three spells | `trios` in the same file | 13 |

Ideas for pairs came from long-running community lists, such as the “3560 2 spell combos” thread on the D&D Beyond forum and threads on EN World. A community post was only ever a hint. A pair went in only if the text of both spells supports it.

## What every combination has to pass

1. **Concentration.** One caster never holds two Concentration spells. If both need it, the card says “Two casters”.
2. **Timing.** The first spell must still be there when the second one is cast. Two spells with a slot never share a turn.
3. **Access.** The card names classes that have the spells. Azeroth classes are only named when no other class has them.
4. **The text.** A rule applies only while the spell’s own text supports it, so a spell that a DM changed can drop out.
5. **Edition.** The card says which edition the texts are from, and names a difference when the 2014 version works otherwise.

Results are sorted by how well known and reliable the combination is, then by what it achieves and costs. The first results are mixed, so one spell doesn’t fill the list. 62 combinations need the DM’s agreement and say so.

## The examples from the 3.1 brief

| Example | Result |
|---|---|
| Spike Growth + Thorn Whip | Works with one caster, and comes first. Thorn Whip pulls only Large or smaller creatures |
| Spike Growth + Eldritch Blast | Works only with the Repelling Blast invocation, and usually needs two casters |
| Plant Growth + Spike Growth | Works with one caster, because Plant Growth needs no Concentration. How the two movement costs add up is the DM’s call |
| Spike Growth + Telekinesis | Both need Concentration, so it takes two casters |

## Popular ideas that don’t work

Fourteen are kept in `myths`, and the Combo Finder shows them under “Often suggested, but it doesn’t work”. Examples:

- **Hypnotic Pattern + Fireball.** Any damage wakes the creatures.
- **Grease + Fire Bolt.** The 2024 text says the grease is nonflammable.
- **Hex + Hold Person.** Hex gives Disadvantage on ability checks, not on saving throws.
- **Silence + Shatter.** Everything inside Silence is immune to Thunder damage.

## Limits

- Feats, class features and items aren’t known, except where a card names one.
- Interchangeable spells share a card. **Works the same way with** lists the others, and choosing one shows its own steps and limits.
- 325 library entries are written summaries. A rule that depends on their exact words can be missed.
