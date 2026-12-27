/* node --test test/ */
import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, holdFor, silenceFor, lastQuestion, direction, pending } from '../js/turns.js';
import { SCRIPTS, written, beat } from '../js/scripts.js';
import { FRIENDS, MISSIONS, getMission } from '../js/content.js';

const CASES = {
  hesitation: ['Um...', 'Euh, euh...', 'Hmm.', 'Well...', 'So, um, I...', 'I... I...', 'Uh, the...', 'Wait.', 'Let me think.', 'Euh, attends.', 'Hold on a second.', 'Thanks for watching!', 'You know...'],
  unfinished: ['I went to the', 'My name is...', 'I like pizza and', 'Yesterday I was with my, um...', "I didn't come because", 'How do you say', 'Euh, comment on dit...', 'I work for a'],
  stuck: ["I don't know.", "Um, I don't know...", 'Je sais pas.', "I don't know how to say it."],
  lost: ['What?', 'Sorry?', "Sorry, I don't understand.", 'Can you repeat please?', "J'ai pas compris.", 'Tu peux répéter ?'],
  answer: ['Yes.', 'No.', 'Pizza.', 'Mm-hmm.', 'Uh-huh.', "I'm tired.", 'Sorry.', 'I am.', "My name is Karim, I'm from Paris.", 'Um, I went to the cinema with my brother.', 'Where are you from?', 'I think so.', 'I love her.', 'Euh, le marché with my boys.', 'Not really.', 'What about you?', 'Okay.', 'Thank you.', 'Saturday at seven.', 'I like that.', 'Yes, it was.', "I don't know this movie but I like horror."]
};
for (const [kind, list] of Object.entries(CASES)) for (const t of list)
  test(`${kind} : ${t}`, () => assert.equal(judge(t).kind, kind));

test('un « thank you » inventé sur un souffle est ignoré', () => assert.equal(judge('Thank you.', { spoken: 6 }).kind, 'hesitation'));
test('une vraie réponse part tout de suite, une phrase qui traîne attend un peu', () => {
  assert.equal(holdFor(judge('I went to the cinema.'), 'moyen'), 0);
  assert.ok(holdFor(judge('I went to the cinema...'), 'moyen') > 0);
  assert.ok(holdFor(judge('Let me think.'), 'moyen') > holdFor(judge('Um...'), 'moyen'));
});
test('un débutant a plus de temps, et trois relances au maximum', () => {
  assert.ok(silenceFor(0, 'x?', 'debut') > silenceFor(0, 'x?', 'avance'));
  assert.equal(silenceFor(3, 'x?', 'moyen'), Infinity);
});
test('la question en suspens survit aux relances', () => {
  assert.equal(pending([{ t: 'Where?' }, { t: 'No rush.', nudge: true }]), 'Where?');
  assert.equal(pending([{ t: 'Nice.' }, { t: 'You like it?', nudge: true }]), 'You like it?');
  assert.equal(pending([]), '');
});
test('la consigne de relance garde la question en suspens', () => {
  const asked = "Yo, you good? I'm dead tired. What you been up to?";
  assert.equal(lastQuestion(asked), 'What you been up to?');
  assert.match(direction({ kind: 'nudge' }, { asked, level: 1 }), /What you been up to\?.*SAME question/);
});
test('chaque perso et chaque mission ont un script complet', () => {
  for (const f of Object.keys(FRIENDS)) assert.ok(lastQuestion(written(f, null, FRIENDS[f].opener, FRIENDS[f].opener, 2)), f);
  for (const m of MISSIONS) {
    const s = SCRIPTS[m.friend][m.id];
    assert.equal(s?.beats.length, m.goals.length, m.id);
    s.beats.forEach(b => assert.ok(b[0] && /\?$|\.$/.test(b[1]), m.id));
    for (const l of [1, 2]) assert.ok(written(m.friend, m, m.opener, m.opener, l), `${m.id} ${l}`);
    assert.equal(written(m.friend, m, 'Another question?', m.opener, 1), '');
  }
  assert.match(beat('maya', getMission('1-1'), [0]), /what they do in life/);
  assert.equal(beat('maya', getMission('1-1'), [0, 1, 2]), '');
});
