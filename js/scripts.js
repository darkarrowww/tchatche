/* Scripts d'appel, un par mission et un par discussion libre.
   again : la première question, reposée après une hésitation. easy : la même, plus facile, avec des exemples de réponse.
   beats : un par objectif de la mission. Ce que le perso fait d'une vraie réponse, et comment il aide si ça bloque. */
export const SCRIPTS = {
  maya: {
    free: { again: "No rush. So, what did you do today?", easy: "It can be something small. Did you work today, or did you just chill?" },
    '1-1': {
      again: "Take your time, I know, it's a lot of boxes. So what's your name?",
      easy: "Let's start easy. I'm Maya. And you are?",
      beats: [
        ["use their name, then react to the place they come from: what you know or imagine about it", "Are you from Paris, or somewhere else?"],
        ["react to their job or studies and compare it with your print shop job", "Do you work, or are you a student?"],
        ["answer honestly with one real detail about you, then hand the talk back", "You can ask me anything. My job, my family, the apartment?"]
      ]
    },
    '1-4': {
      again: "No pressure. What do you feel like doing this weekend?",
      easy: "Okay, pick one. A movie, or something to eat?",
      beats: [
        ["say what you honestly think of their idea and add a detail to it, like a place or a snack", "Do you want to go out, or stay home?"],
        ["check it against your busy Saturday afternoon and settle on one precise time", "Is Saturday night good, or is Sunday better?"],
        ["repeat the plan in one short sentence and say what you will bring", "So we're good? Same day, same time?"]
      ]
    },
    '2-2': {
      again: "Hello? You still there? Where are you right now?",
      easy: "Look around you. Do you see a subway station, or a big store?",
      beats: [
        ["use the exact place they named to work out where they are", "What can you read on the signs near you?"],
        ["give only two steps, then stop and let them speak", "Do you want me to tell you the way?"],
        ["say clearly if they got it right, and fix only the wrong step", "So, first you turn left or right?"]
      ]
    },
    '3-1': {
      again: "Take a second, it's Monday for me too. So what did you do this weekend?",
      easy: "Start with Saturday. Did you go out, or did you stay home?",
      beats: [
        ["pick one thing they did and dig into it: who, where, or what happened next", "And on Sunday? Did you rest, or did you see people?"],
        ["react to how they felt and compare it with your own weekend", "Was it fun, or kind of boring?"],
        ["tell one real moment of your weekend, short, then go back to theirs", "You can ask about mine too, you know. I have a story."]
      ]
    },
    '5-3': {
      again: "Sorry, I know it's a big question. Do you think I should quit my job?",
      easy: "Just tell me what you feel. Should I stay, or should I go?",
      beats: [
        ["answer precisely: your savings, your clients or your boss, one thing at a time", "Do you want to know about the money, or about my clients?"],
        ["take their advice seriously, then push back with one honest fear", "If you were me, would you wait, or go now?"],
        ["let it reach you, say what helped, and what you will do first", "Do you think I can really do it?"]
      ]
    },
    '6-1': {
      again: "I'm listening. What happened last night?",
      easy: "Just tell me the truth. Did you forget, or did something happen?",
      beats: [
        ["let the apology soften you a little, but say how it felt to wait", "Are you at least a little sorry?"],
        ["react to their exact reason: believe it or doubt it, and say why", "Were you at work, or were you asleep?"],
        ["accept or bargain playfully over what they offer, then make peace", "So how do you fix this? Dinner, or a cake?"]
      ]
    }
  },
  dex: {
    free: { again: "All good, take your time. So what you been doing today?", easy: "Just tell me one thing. Did you work today, or did you rest?" },
    '1-3': {
      again: "No rush, bro. What music do you like?",
      easy: "Pick one. Rap, or something more chill?",
      beats: [
        ["say what you really think of that artist or style, and which record you would play next in the shop", "Who did you listen to this morning?"],
        ["pick up their exact reason and agree or push back with one of your own", "Is it the beat, or is it the words?"],
        ["tease them a little about it, then admit something you can't stand either", "What song makes you leave the room?"]
      ]
    },
    '3-2': {
      again: "Take your time, a good story needs a second. So what happened to you lately?",
      easy: "It can be small. Did something funny happen at work, or in the street?",
      beats: [
        ["repeat the place or the moment they gave like you can see it, and ask what went wrong", "Where were you? Outside, or at home?"],
        ["react to the wildest detail, then ask what happened next", "And then what? Did somebody say something?"],
        ["give your honest verdict on the ending and compare it with your shoe return guy", "So how did it end? Good, or bad?"]
      ]
    },
    '4-1': {
      again: "Take a second, no pitch voice needed. What's your project?",
      easy: "Keep it simple. Do you sell a product, or do you do a service?",
      beats: [
        ["say it back in your own words, then ask the practical thing you didn't get", "What do people get when they pay you?"],
        ["say if you know people like that, and ask why they would buy", "Is it for young people, or for everybody?"],
        ["challenge it like a shop owner would, with one real example from your store", "Why you, and not the guy next door?"]
      ]
    },
    '4-2': {
      again: "Of course, take a moment. How many units would you like?",
      easy: "Just a rough number is fine. Closer to fifty, or closer to two hundred?",
      beats: [
        ["comment on that exact quantity and what it means for the price", "Is this a first test order, or a big order?"],
        ["hesitate, give a reason for your price, and only move if they order more or insist", "Is the price a problem for you?"],
        ["sum up the quantity and the price, then say what happens next", "So, do we have a deal, or do you need time?"]
      ]
    },
    '5-1': {
      again: "I'm in no hurry, I got all night. What should I watch?",
      easy: "Tell me the last good thing you watched. Was it a movie, or a show?",
      beats: [
        ["say if you know it, and be hard to convince for one precise reason", "What's the last thing you really liked?"],
        ["pick one element of the story and ask about it", "Who's the main guy, and what does he want?"],
        ["let their best argument work on you, or say what is still missing", "Give me one reason. Is it funny, or is it deep?"]
      ]
    },
    '6-2': {
      again: "I know, it's a lot to ask. So can you lend me the 300?",
      easy: "Just be straight with me. Is it a yes, or a no?",
      beats: [
        ["take the no with a bit of drama, then insist one time", "So that's a no? You can say it."],
        ["react to their exact reason: understand it, or tease them about it", "Is it the money, or is it me?"],
        ["think about their offer out loud and accept it if it is fair", "Okay, no cash. Can you help me some other way?"]
      ]
    }
  },
  june: {
    free: { again: "Take your time, I'm just cleaning up here. So what did you eat today?", easy: "Easy one. Did you cook, or did you buy something?" },
    '1-2': {
      again: "No rush, it's too early for both of us. So what time do you get up?",
      easy: "Are you up early, like seven, or late, like eleven?",
      beats: [
        ["compare that exact time with your 5 a.m. market run", "Is it still dark when you wake up?"],
        ["pick one of the two activities and ask how it really goes", "What do you do after breakfast? Work, or the gym?"],
        ["react to their evening and say how yours usually ends", "And at night? Do you go out, or stay in?"]
      ]
    },
    '2-1': {
      again: "Take your time, the menu's right there. What would you like?",
      easy: "The chicken tacos and the fish tacos are really good. Which one do you want?",
      beats: [
        ["repeat the order, say one item is sold out, and suggest another one", "Do you want something to drink with that?"],
        ["answer like the person who cooks it: what is in it and how it tastes", "Do you like spicy food, or not really?"],
        ["say the total and ask how they pay", "Is that everything? You can pay here."]
      ]
    },
    '3-3': {
      again: "Take a second, memories are slow. What did you do a lot when you were a kid?",
      easy: "Think about Sundays. Did you play outside, or stay with your family?",
      beats: [
        ["ask about one detail of that memory: a smell, a place, a person", "Who were you with, back then?"],
        ["say what changed for you too since your grandma's kitchen", "Do you still do it today, or did you stop?"],
        ["share honestly what you miss, and let them finish theirs", "Do you miss it, or are you happy it's over?"]
      ]
    },
    '4-4': {
      again: "Sorry, are you still there? What can I tell you about your order?",
      easy: "Do you want to know why it's late, or when it ships?",
      beats: [
        ["stay vague once, then give one precise date when they push", "Do you need it for a certain day?"],
        ["show that you understood their exact problem and say what you can speed up", "Is somebody waiting for it on your side?"],
        ["promise something concrete: a number, an email, a day", "Do you want me to send you something to follow it?"]
      ]
    },
    '5-2': {
      again: "I can hear you thinking. So, pineapple on pizza, yes or no?",
      easy: "Let's do just one. Is breakfast important for you, or not?",
      beats: [
        ["defend yourself with one funny, precise argument from your food truck", "So you're with me, or against me?"],
        ["attack their exact reason, not another one", "Why not? Is it too sweet?"],
        ["enjoy the win, then give them a point too", "Come on, is one of my arguments good?"]
      ]
    },
    '6-4': {
      again: "Please, take your time. What was the problem?",
      easy: "Was it the food, or the bill?",
      beats: [
        ["repeat the exact problem to show you listened, and ask if there is anything else", "Was everything okay with your dish?"],
        ["apologise first, and offer something concrete only once they ask for it", "What would you like me to do?"],
        ["confirm what you will do right now and thank them", "Is that okay for you?"]
      ]
    }
  },
  arthur: {
    free: { again: "No hurry at all. So, what's on your mind today?", easy: "Let's start small. Was today a good day, or a long one?" },
    '2-3': {
      again: "Please, take your time. Do you have a reservation?",
      easy: "Could I have your last name, please?",
      beats: [
        ["use the name, find the booking, and say the room will be ready in 30 minutes", "What name is the booking under?"],
        ["give the exact hours and where breakfast is served", "Would you like to know about breakfast?"],
        ["answer that precise request and explain how it works", "Do you need the wifi, or help with your bags?"]
      ]
    },
    '2-4': {
      again: "Take a breath, I'm here to help. What do you need today?",
      easy: "Do you need another flight, or would you like your money back?",
      beats: [
        ["acknowledge their exact situation, then offer the flight tomorrow morning", "When do you need to be in Paris?"],
        ["look again and propose one better option, with a time", "Is tomorrow morning okay, or is it too late?"],
        ["say clearly what the airline can cover and what they must do", "Do you have a place to sleep tonight?"]
      ]
    },
    '3-4': {
      again: "It's a big question, take your time. What do you want to do next year?",
      easy: "Is it more about work, or more about your life?",
      beats: [
        ["say what you find interesting in that plan, then ask what comes first", "What is one thing you want to change?"],
        ["test the first step kindly, as someone who has seen many plans fail", "What can you do this month?"],
        ["take the obstacle seriously and share one you had yourself", "What is the hard part? Time, or money?"]
      ]
    },
    '4-3': {
      again: "Hello, are you there? I'd like to know where my jacket is.",
      easy: "Can you check my order, or is there a problem?",
      beats: [
        ["calm down a little, but remind them how long you waited", "I waited two weeks. Do you think that's normal?"],
        ["give exactly the information they asked for, nothing more", "Do you need my order number, or my name?"],
        ["say whether that solution works for you and ask for a date", "So what can you do for me? A new jacket, or a refund?"]
      ]
    },
    '5-4': {
      again: "Think about it, there's no hurry. Do we spend too much time on our phones?",
      easy: "What about you? Is it one hour a day, or five?",
      beats: [
        ["sum up their view fairly, then say where you disagree", "So is the phone good, or bad for us?"],
        ["discuss that exact example and what it proves, or doesn't", "When did your phone really help you?"],
        ["admit what is strong in their answer before you answer back", "Do you think I'm wrong?"]
      ]
    },
    '6-3': {
      again: "Take a moment, that's perfectly fine. Could you tell me a little about yourself?",
      easy: "Let's start simply. What is your job at the moment?",
      beats: [
        ["pick one element of their experience and ask what they learned there", "Have you worked in a shop, or with customers?"],
        ["react to the example they gave, and ask for one if there was none", "What do your friends say you are good at?"],
        ["answer honestly about the job, in two short sentences", "Is there anything you would like to know about the job?"]
      ]
    }
  },
  kemi: {
    free: { again: "Take your time, I'm on a break anyway. What music are you listening to?", easy: "Just one name. Who did you listen to today?" }
  },
  kayla: {
    free: { again: "Okay no stress, I literally forget mine too. So what's your sign?", easy: "Wait, when's your birthday? Like, summer or winter?" }
  }
};
/* Secours si l'IA ne répond pas, et dernière relance, sans pression. */
const LEAD = ['No rush, take your time.', "It's okay, one more time."];
const REST_PRO = "That's quite all right. Take your time, I'll stay on the line.";
const REST = ["It's all good, no pressure. Take your time, I'm right here.", "Don't worry about it. Say it with easy words, or say it in French. I'm here."];

export const scriptOf = (friend, mission) => SCRIPTS[friend]?.[mission ? mission.id : 'free'] || null;
/** Relance écrite à l'avance, quand la question en suspens est celle du début. */
export const written = (friend, mission, asked, opener, level) => asked === opener ? scriptOf(friend, mission)?.[level > 1 ? 'easy' : 'again'] || '' : '';
export const restLine = (n, formal) => formal ? REST_PRO : REST[n % REST.length];
export const spare = (question, level) => question ? `${LEAD[level > 1 ? 1 : 0]} ${question}` : 'You still there? Tell me what you think.';
/** Le prochain objectif de la mission, tel que le perso l'amène. */
export function beat(friend, mission, done = []) {
  const at = mission ? mission.goals.findIndex((_, i) => !done.includes(i)) : -1, b = scriptOf(friend, mission)?.beats?.[at];
  return b ? `YOUR NEXT BEAT, only when the talk naturally gets there: the learner ${mission.goals[at][1]}. Once they do: ${b[0]}. If they struggle with it, an easy way in: "${b[1]}"` : '';
}
