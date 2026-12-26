/* [anglais, équivalent chez les jeunes en français, exemple, où] */
export const SLANG = [
  { title: 'Dire salut', items: [
    ['Yo, what\'s good?', 'Wesh, ça dit quoi ?', 'Yo bro, what\'s good?', 'US'],
    ['You good?', 'Bien ou bien ?', 'You good, bro?', 'partout'],
    ['What you up to?', 'Tu fais quoi de beau ?', 'What you up to tonight?', 'partout'],
    ['I\'m chilling', 'Tranquille, je me pose', 'Nothing much, I\'m chilling.', 'partout'] ] },
  { title: 'Parler de tes potes', items: [
    ['bro', 'frérot', 'Thanks, bro.', 'partout'],
    ['my guy', 'mon gars', 'What\'s up, my guy?', 'partout'],
    ['my day one', 'mon pote depuis toujours', 'He\'s my day one.', 'US'] ] },
  { title: 'Être chaud ou d\'accord', items: [
    ['Bet', 'Vas-y, carré', 'Seven at my place? Bet.', 'US'],
    ['I\'m down', 'Je suis chaud', 'Pizza? I\'m down.', 'partout'],
    ['Say less', 'T\'as tout dit', 'Free food? Say less.', 'partout'],
    ['Facts', 'C\'est vrai, grave', 'This song is a classic. Facts.', 'partout'],
    ['I got you', 'T\'inquiète, je gère', 'Need a ride? I got you.', 'partout'] ] },
  { title: 'Kiffer', items: [
    ['That\'s fire', 'C\'est une tuerie', 'Your new track is fire.', 'partout'],
    ['It goes hard', 'Ça envoie du lourd', 'This beat goes hard.', 'US'],
    ['It slaps', 'Ça tue', 'That chorus slaps.', 'partout'],
    ['clean', 'propre, stylé', 'Those shoes are clean.', 'partout'],
    ['He ate that', 'Il a tout déchiré', 'She ate that performance.', 'partout'],
    ['I\'m dead', 'Je suis mort de rire', 'Did you see his face? I\'m dead.', 'partout'] ] },
  { title: 'Dire la vérité', items: [
    ['No cap', 'Sans mentir', 'Best burger in town, no cap.', 'US'],
    ['For real', 'Pour de vrai, je te jure', 'I\'m tired, for real.', 'partout'],
    ['Not gonna lie', 'Je vais pas te mentir', 'Not gonna lie, that was scary.', 'partout'],
    ['lowkey', 'un peu, sans trop le dire', 'I\'m lowkey stressed.', 'partout'],
    ['deadass', 'sérieux, vraiment', 'I\'m deadass, he said that.', 'US, New York'],
    ['You\'re capping', 'Tu mens, tu mythonnes', 'Stop, you\'re capping.', 'US'] ] },
  { title: 'Quand ça va pas', items: [
    ['That\'s wild', 'C\'est un truc de fou', 'He left without paying? That\'s wild.', 'partout'],
    ['I\'m broke', 'Je suis à sec', 'I can\'t come, I\'m broke.', 'partout'],
    ['It gave me the ick', 'Ça me dégoûte direct', 'He chews so loud, it gave me the ick.', 'partout'],
    ['My bad', 'C\'est ma faute, désolé', 'My bad, I forgot.', 'partout'] ] },
  { title: 'Parler vite, comme eux', items: [
    ['gonna', 'going to : je vais', 'I\'m gonna call you later.', 'partout'],
    ['wanna', 'want to : je veux', 'You wanna come?', 'partout'],
    ['gotta', 'have got to : faut que', 'I gotta go.', 'partout'],
    ['tryna', 'trying to : j\'essaie, je veux', 'I\'m tryna sleep.', 'partout'] ] },
  { title: 'Bonus : Londres', items: [
    ['Wagwan', 'Wesh, bien ou quoi ?', 'Wagwan fam, you good?', 'UK'],
    ['What you saying?', 'Tu racontes quoi ?', 'Yo, what you saying today?', 'UK'],
    ['fam', 'la mif, frère', 'Trust me, fam.', 'UK'],
    ['the mandem', 'les gars, la bande', 'I\'m out with the mandem.', 'UK'],
    ['bruv', 'frérot', 'Listen, bruv.', 'UK'],
    ['Safe', 'Merci, nickel', 'Safe, bro, see you later.', 'UK'],
    ['That\'s peak', 'C\'est chaud, trop la poisse', 'You missed the train? That\'s peak.', 'UK'],
    ['I\'m knackered', 'Je suis claqué', 'Long day, I\'m knackered.', 'UK'],
    ['innit', 'n\'est-ce pas, hein', 'It\'s cold, innit.', 'UK'],
    ['bare', 'plein de, grave', 'There were bare people.', 'UK'] ] }
];
export const ALL_SLANG = SLANG.flatMap(s => s.items);
const DAILY = ALL_SLANG.filter(x => x[3] !== 'UK');
export const slangOfDay = () => DAILY[Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5) % DAILY.length];
