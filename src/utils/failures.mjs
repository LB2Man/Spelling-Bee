// What went wrong with the AI, in words for players. The results bar uses it without loading the assistant.
/** Turn a failed response into one reason code. The function sends its own; Netlify's rate limiter sends no JSON. */
export function failureCode(status,code){
 return code||(status===429?'busy':status===504?'timeout':status===502?'invalid_reply':'outage')
}

const reasons={
 busy:['You asked several questions quickly. Wait a minute, then try again.','שאלת כמה שאלות ברצף. כדאי לחכות דקה ולנסות שוב.'],
 rate_limit:['The free AI service is busy. Try again in a minute.','שירות ה-AI החינמי עמוס. אפשר לנסות שוב בעוד דקה.'],
 daily_quota:['Today’s free AI allowance is used up. It resets once a day.','מכסת ה-AI החינמית להיום נגמרה. היא מתאפסת פעם ביום.'],
 outage:['Google’s AI is temporarily unavailable. Try again shortly.','ה-AI של גוגל אינו זמין כרגע. אפשר לנסות שוב עוד מעט.'],
 timeout:['The AI took too long to answer. Try again shortly.','ה-AI לא ענה בזמן. אפשר לנסות שוב עוד מעט.'],
 network:['I couldn’t reach the AI. Check your connection.','לא הצלחתי להגיע ל-AI. כדאי לבדוק את החיבור לאינטרנט.'],
 invalid_reply:['The AI’s answer didn’t pass my checks, so I left it out.','התשובה של ה-AI לא עברה את הבדיקות שלי, אז לא הצגתי אותה.'],
 setup:['The site’s AI connection needs the site owner’s attention.','חיבור ה-AI של האתר דורש טיפול של בעל האתר.']
}
/** Explain a failure to a player. Setup problems keep their code so the site owner can act on a screenshot. */
export function explain(code,he=false){
 const known=reasons[code]
 return known?known[he?1:0]:reasons.setup[he?1:0].replace(/\.$/,' ('+code+').')
}
