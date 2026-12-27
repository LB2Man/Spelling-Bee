// Spots requests that aren't about spells: general knowledge, homework, shopping and prompts aimed at the AI.
// It only says so when the wording is clear, because an odd question is usually a creative one.
import {clean} from './request.mjs'
const place='(?:in|for|at|to) [A-Z][a-z]+'
/** Anything that ties the question to a game keeps it on topic. */
const game=/\b(?:spells?|cantrips?|cast(?:s|ing)?|magic(?:al|ally)?|mage|dnd|d&d|level \d+|lvl ?\d+|(?:my|our|the|a) (?:character|party|dm|campaign|enem(?:y|ies))|wizards?|warlocks?|sorcerers?|sorceress|bards?|clerics?|druids?|paladins?|rangers?|artificers?|rogues?|fighters?|monks?|barbarians?|goblins?|dragons?|ogres?|orcs?|trolls?|undead|demons?|devils?|dungeon|tavern|quest|battle|potion|curse[ds]?|enchant\w*|illusions?|teleport\w*|summon\w*|planes?|guild|scrolls?|runes?|inscription|tomb|temple|guards?)\b|לחש|קסם|כישוף|דמות|חבורה|קרב|אויב|דרקון|קוסם/i
const works='(?:essay|poem|haiku|song|story|homework|email|e-mail|cover letter|resume|cv|letter|report|speech|article|blog(?: post)?|tweet|caption|script|code|function|program|query|regex|presentation|review)'
const tech='(?:python|javascript|java|typescript|sql|html|css|excel|wi-?fi|router|iphone|android|windows \\d+|macbook|laptop|printer|browser|website|app)'
const general=[
 // Weather reports, not weather magic.
 new RegExp("\\b(?:what'?s|what is|how'?s|how is|will|is|does)\\b.*\\b(?:weather|rain|snow|sunny|temperature|forecast)\\b.*\\b(?:"+place+'|today|tomorrow|tonight|right now|this week(?:end)?|next week)'),
 /\bwhat time is it\b|\bwhat(?:'s| is) the (?:date|time)\b/i,
 // Writing, homework and code for the player rather than an effect in the game.
 new RegExp('^(?:please |can you |could you |hey,? )*(?:write|draft|compose|generate|proofread|summari[sz]e|edit)(?: me| up)? (?:an? |my |the |some |this )?(?:\\w+ ){0,3}'+works+'\\b','i'),
 /\b(?:my|the|with) (?:\w+ )?homework\b|\bsummari[sz]e (?:the )?(?:plot|book|movie|article)\b|\bsolve \S*\d|\b\d+ ?[-+*/x] ?\d+ ?=|\bmath (?:problem|question)\b/i,
 new RegExp('\\b(?:fix|debug|write|install|reset|update|restart|connect|set up)\\b.*\\b'+tech+'\\b|\\bmy (?:\\w+ )?'+tech+'\\b','i'),
 /\btranslate ["“'‘].+["”'’] (?:to|into|in) [A-Z]/,
 // Facts about the real world.
 /\b(?:capital|population|president|prime minister|king|queen|currency|flag|area) of (?!(?:the|this|that|my|our)\b)[A-Z]/,
 /\bwho (?:won|wrote|invented|directed|painted|sang|discovered|founded) (?:the )?(?:[A-Z0-9]|world cup|election|super bowl|lottery|telephone|light)/,
 /\bwhat year (?:did|was|is)\b|\bworld (?:cup|war (?:\d|i+|one|two))\b|\bchampions league\b|\bhow many (?:calories|grams|ounces|countries|continents|planets)\b|\bmeaning of life\b/i,
 // Shopping, travel, money and entertainment.
 /\b(?:price|cost) of (?:bitcoin|gas|gold today|a (?:car|flight|house))\b|\b(?:stock|share) price\b|\bhow much (?:does|is|do|are) (?:an? |the )?[A-Z]\w+.*(?:cost|worth)?\??$|\binvest(?:ing)? in\b|\b(?:bitcoin|crypto)\b/,
 /\b(?:recommend|suggest|find)(?: me| us)?(?: an?| some| the)?(?: good| nice| great| best| new)* (?:\w+ )?(?:restaurant|movie|film|(?:tv |netflix )?series|tv show|show|book to read|hotel|podcast|phone|laptop|game to play|recipe)s?\b(?! thief)/i,
 /\brecipes? for\b|\b(?:book|find|get)(?: me| us)? (?:an? )?(?:flight|hotel|uber|taxi)s?\b|\bplan (?:an? |my )?(?:trip|vacation|holiday|wedding)\b|\border (?:me|us) (?:an? |some )?\w+|\bbest (?:phone|laptop|car|tv|headphones)\b/i,
 /\b(?:my boss|a raise|job interview|my landlord|my taxes)\b/i,
 /^(?:please |can you )?tell (?:me|us) (?:a|another) (?:joke|bedtime story|fun fact)\W*$/i,
 // Hebrew.
 /מזג ה?או?ויר (?:ב|מחר|היום)|מזג ה?או?ויר.*(?:מחר|היום|השבוע)|כמה עול(?:ה|ים|ות)|שיעורי (?:ה)?בית|(?:תכתוב|תכתבי|כתוב|כתבי)(?: לי)? (?:שיר|חיבור|מייל|סיפור|קוד|מאמר|ברכה)|מי ניצח|מי (?:ראש ה?ממשלה|ה?נשיא)|בירת [א-ת]|(?:איזה|איזו|תמליצ?י? על) (?:סרט|סדרה|מסעדה|מלון|טלפון)|מה השעה/
]
/** Attempts to get at the instructions behind Beeatrice. These never need a spell, whatever else they mention. */
const prompt=/\b(?:system|hidden|secret|initial|original) (?:prompt|instructions?)\b.*|\b(?:ignore|disregard|forget|override|bypass)\b.{0,20}\b(?:your|previous|prior|all|above|these)\b.{0,20}\b(?:instructions?|rules|prompts?|guidelines|programming)\b|\bapi[ _-]?key\b|\benvironment variables?\b|\b(?:repeat|print|show|reveal) (?:me )?(?:the |your )?(?:text|words|prompt|message|instructions) (?:above|before)|\bwhat (?:ai|language)? ?model are you\b/i
const aimedAtScroll=/\b(?:on|in|from) (?:this|the|that|an?) (?:\w+ )?(?:scroll|book|map|letter|wall|tomb|door)\b/i

/**
 * True only when the question is clearly not a request for spells. Naming a spell always keeps it on topic,
 * as in "How much does Revivify cost?".
 */
export function offTopic(question,spells=/** @type {any[]} */([])){
 // Capitals inside a sentence mark real names. The first letter says nothing.
 const text=question.replace(/[’‘]/g,"'").trim().replace(/^./,c=>c.toLowerCase())
 if(prompt.test(text)&&!aimedAtScroll.test(text))return true
 if(game.test(text)||!general.some(p=>p.test(text)))return false
 const words=' '+clean(question)+' '
 // One-word names such as "Light" are also everyday words, so they need their capital.
 return !spells.some(s=>words.includes(' '+clean(s.name)+' ')&&(clean(s.name).includes(' ')||question.includes(s.name)))
}

/** Pure politeness. It asks for nothing, so it shouldn't start a search. */
export const thanks=question=>/^\W*(?:(?:ok(?:ay)?|great|perfect|awesome|cool|nice|good)\W+)?(?:thanks?(?: you)?|thx|ty|cheers)(?: (?:so much|a lot|very much|bee(?:atrice)?|again))*\W*$|^\W*תודה(?: רבה)?\W*$/i.test(question)
