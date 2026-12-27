/* Tour de parole en appel : a-t-on vraiment répondu, ou est-ce qu'on cherche ses mots ? */
const flat = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’]/g, "'");
const tokens = t => flat(t).replace(/[^a-z0-9' ]+/g, ' ').split(' ').filter(Boolean);

/* Bruits d'hésitation, retirés partout. */
const NOISE = new Set('um umm uh uhh uhm euh euhh heu hmm hm mm mmm er erm ah eh hum'.split(' '));
/* Mots qui ne font une hésitation que s'il n'y a rien d'autre. */
const SOFT = new Set("well so like oh ben bah alors donc bon actually".split(' '));
/* Une phrase ne finit presque jamais sur ces mots. */
const DANGLING = new Set("a an the my your our their i i'm he's she's we're they're you're i'll i'd and but or because cause cuz if to of for with at from into than very le les un une des mon mes et mais parce que je j'ai de du pour avec".split(' '));
const DANGLING_END = /\b(name is|job is|favou?rite \w+ is|i like|i went|how do you say|comment on dit|comment dire|kind of|a lot of)$/;
const WAITING = /^(ok |okay |yeah )?(wait|wait wait|hold on|(just )?(one|a) (sec|second|moment|minute)|(just )?give me a (sec|second|moment|minute)|let me (think|see)|let's see|i'm thinking|attends|attendez|(deux|une) secondes?|je reflechis|je cherche)( (a|one) (sec|second|moment|minute))?$/;
const STUCK = /^(sorry |yeah |no )?(i don't know|i dunno|dunno|no idea|idk|i have no idea|i'm not sure|i don't know how to say( it| that| this)?|i don't know the word|i can't say( it)?|je (ne )?sais pas( comment (le )?dire)?|j'ai pas le mot)$/;
const LOST = /\b((don't|didn't|do not|did not) (understand|get (it|that|you)|catch)|(can|could) you (repeat|say (that|it))|say (that|it) again|come again|slow down|speak slower|(pas|rien) compris|comprends (pas|rien)|repete[rsz]?)\b/;
const GHOST = /^(thank you|thanks|you|bye|bye bye)$/, SUBTITLES = /^(thanks for watching|thank you for watching|subtitles by .*|please subscribe.*)$/;

/**
 * hesitation : rien d'exploitable, elle reposera sa question.
 * unfinished : la phrase est coupée. stuck : « je sais pas ». lost : la question n'est pas comprise.
 * answer : vraie réponse. `more` dit que la personne n'a peut-être pas fini : on attend un peu avant de répondre.
 */
export function judge(text, { spoken = 99 } = {}) {
  const all = tokens(text), kept = all.filter(w => !NOISE.has(w)), said = kept.join(' ');
  const trailing = /(\.\.\.|…|,|-)\s*$/.test(text) || NOISE.has(all.at(-1));
  if (/^(mm|uh|m) ?(hmm|hm|huh)$|^mhm$/.test(all.join(' '))) return { kind: 'answer' };
  if (SUBTITLES.test(said) || (spoken < 10 && GHOST.test(said))) return { kind: 'hesitation' };
  if (WAITING.test(said)) return { kind: 'hesitation', waiting: true };
  if (kept.every(w => SOFT.has(w) || DANGLING.has(w)) || said === 'you know') return { kind: 'hesitation' };
  if (/^(what|huh|hein|quoi|pardon)$/.test(said) || (said === 'sorry' && /\?/.test(text)) || (kept.length <= 10 && LOST.test(said))) return { kind: 'lost' };
  if (STUCK.test(said)) return { kind: 'stuck', more: true };
  if (/\?\s*$/.test(text)) return { kind: 'answer' };
  const last = kept.at(-1);
  if (DANGLING.has(last) || DANGLING_END.test(said) || (last === 'so' && !/\b(think|hope|guess|or) so$/.test(said))) return { kind: 'unfinished', more: true };
  return trailing ? { kind: 'answer', more: true } : { kind: 'answer' };
}

const PACE = { debut: 1.3, moyen: 1, avance: 0.8 };
/** Millisecondes laissées à quelqu'un qui cherche ses mots, une fois le premier silence passé. */
export const holdFor = (turn, level) => {
  const base = turn.waiting ? 7000 : turn.kind === 'hesitation' ? 3500 : turn.kind === 'unfinished' ? 3000 : turn.more ? 1500 : 0;
  return base * (PACE[level] || 1);
};
export const MAX_NUDGES = 3;
/** Millisecondes de silence total avant qu'elle relance. Après trois relances, elle attend sans insister. */
export const silenceFor = (nudges, asked, level) => nudges >= MAX_NUDGES ? Infinity : (6500 + nudges * 2000 + (asked ? 0 : 2500)) * (PACE[level] || 1);

/** Silence, en nombre de paquets de 32 ms, qui marque une fin de phrase. */
export const pauseFor = level => ({ debut: 48, moyen: 38, avance: 26 }[level] || 38);

export const lastQuestion = t => (String(t).match(/[^.!?…]+\?/g) || []).at(-1)?.trim() || '';

/** Le message du perso qui attend une réponse. Une relance ne compte que si elle a posé la première question. */
export const pending = history => {
  const from = history.findLastIndex(m => !m.me && !m.nudge), hers = history.slice(Math.max(0, from)).filter(m => !m.me && m.t);
  return (hers.find(m => lastQuestion(m.t)) || hers[0])?.t || '';
};

const quote = t => JSON.stringify(String(t).slice(0, 300));
/** Consigne donnée à l'IA pour ce tour précis. */
export function direction(turn, { asked = '', said = '', level = 1 } = {}) {
  const q = lastQuestion(asked);
  switch (turn?.kind) {
    case 'nudge': {
      const what = said ? `They hesitated (${quote(said)}) and then went quiet` : 'They went quiet';
      if (!q) return `${what}. You had not asked anything, so they may not know what to say. Ask ONE short, easy question about what you just said. Do not start a new topic.`;
      return level > 1
        ? `${what} again. Your question ${quote(q)} is still unanswered. Make it easier: the same question in very simple words, with two possible answers to choose from. Do not start a new topic, tell a story or answer for them.`
        : `${what}. Your question ${quote(q)} is still unanswered. Give them a few warm words, then ask that SAME question again, shorter and in other words. Do not start a new topic, tell a story or answer for them.`;
    }
    case 'unfinished': return 'Their last message sounds cut off in the middle. If you can already tell what they mean, respond to that. If not, pick up the words they did say and ask for the missing part ("You went to... where?"). Never act as if they had answered something they did not say, and do not start a new topic.';
    case 'stuck': return `They are stuck.${q ? ` Stay on your question ${quote(q)}` : ' Stay on this topic'} and make it easy: say it more simply and offer two possible answers. If "I don't know" is a real answer here, accept it and help them go one step further. Do not start a new topic.`;
    case 'lost': return `They did not understand you.${q ? ` Say your question ${quote(q)} again` : ' Say your last idea again'} in simpler, shorter words. Nothing else, no new question.`;
    default: return q ? `Check whether they really answered your question ${quote(q)}. If they did, react to a precise detail of their answer and build on it. If they only answered in part, react to that part and ask for the rest. If they asked you something, answer it first. If they moved to another subject, follow them.` : 'React to a precise detail of what they just said and build on it. If they asked you something, answer it first.';
  }
}
