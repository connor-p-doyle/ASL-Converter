/**
 * PERSON 4 — Vocabulary glossary for the Education & Kids Edition.
 *
 * Each entry has two definitions: a simple one for young children and a
 * classroom one for lessons. Keys are ASL gloss tokens. Words without a sign
 * in aslSignLibrary are fingerspelled by the avatar; the spotlight still
 * teaches their meaning.
 */
import { normalizeGloss } from './aslSignLibrary';

export type PartOfSpeech = 'noun' | 'verb' | 'adjective' | 'adverb' | 'question word' | 'time word';

export interface VocabEntry {
  word: string;
  partOfSpeech: PartOfSpeech;
  emoji: string;
  category: 'science' | 'animals' | 'feelings' | 'family' | 'time' | 'questions' | 'actions' | 'school' | 'places';
  kidDefinition: string;
  classroomDefinition: string;
}

const v = (
  gloss: string,
  word: string,
  partOfSpeech: PartOfSpeech,
  emoji: string,
  category: VocabEntry['category'],
  kidDefinition: string,
  classroomDefinition: string,
): [string, VocabEntry] => [gloss, { word, partOfSpeech, emoji, category, kidDefinition, classroomDefinition }];

export const VOCABULARY_GLOSSARY: Readonly<Record<string, VocabEntry>> = Object.fromEntries([
  // Science lesson words
  v('PLANT', 'plant', 'noun', '🌱', 'science', 'A green living thing that grows in dirt.', 'A living organism that makes its own food from sunlight through photosynthesis.'),
  v('GROW', 'grow', 'verb', '📈', 'science', 'To get bigger.', 'To increase in size or develop over time.'),
  v('WATER', 'water', 'noun', '💧', 'science', 'What we drink and what rain is made of.', 'A clear liquid (H₂O) that all living things need to survive.'),
  v('SUN', 'sun', 'noun', '☀️', 'science', 'The big bright light in the sky.', 'The star at the center of our solar system that gives Earth light and heat.'),
  v('SKY', 'sky', 'noun', '🌤️', 'science', 'The space above us where clouds float.', 'The atmosphere as seen from Earth’s surface.'),
  v('BLUE', 'blue', 'adjective', '🔵', 'science', 'The color of the sky on a sunny day.', 'A color; the sky looks blue because air scatters blue sunlight the most.'),
  v('EARTH', 'Earth', 'noun', '🌍', 'science', 'The planet we live on.', 'The third planet from the Sun and the only one known to support life.'),
  v('RAIN', 'rain', 'noun', '🌧️', 'science', 'Water that falls from clouds.', 'Liquid precipitation that falls when water vapor in clouds condenses.'),
  // School words
  v('LEARN', 'learn', 'verb', '🧠', 'school', 'To find out something new.', 'To gain knowledge or a skill by studying, practice, or experience.'),
  v('TEACHER', 'teacher', 'noun', '🧑‍🏫', 'school', 'A grown-up who helps you learn.', 'A person who guides students and leads lessons.'),
  v('STUDENT', 'student', 'noun', '🧑‍🎓', 'school', 'A kid who is learning at school.', 'A person who is studying at a school or class.'),
  v('SCHOOL', 'school', 'noun', '🏫', 'school', 'The place where you go to learn.', 'An institution where students are taught.'),
  v('BOOK', 'book', 'noun', '📚', 'school', 'Pages with words and pictures to read.', 'A written or printed work made of pages bound together.'),
  v('READ', 'read', 'verb', '📖', 'school', 'To look at words and understand them.', 'To look at and understand written language.'),
  v('QUESTION', 'question', 'noun', '❓', 'school', 'Something you ask to find out more.', 'A sentence that asks for information.'),
  v('UNDERSTAND', 'understand', 'verb', '💡', 'school', 'To get it!', 'To know the meaning of something.'),
  v('KNOW', 'know', 'verb', '🤓', 'school', 'To have something in your head.', 'To be aware of a fact or have information.'),
  // Question words
  v('WHY', 'why', 'question word', '🤔', 'questions', 'Asks for the reason.', 'A question word that asks for a reason or cause.'),
  v('WHO', 'who', 'question word', '🙋', 'questions', 'Asks which person.', 'A question word that asks about a person.'),
  v('WHAT', 'what', 'question word', '❔', 'questions', 'Asks about a thing.', 'A question word that asks for information about something.'),
  v('WHERE', 'where', 'question word', '📍', 'questions', 'Asks about a place.', 'A question word that asks about location.'),
  v('HOW', 'how', 'question word', '🛠️', 'questions', 'Asks the way something happens.', 'A question word that asks about method or manner.'),
  // Time words
  v('TODAY', 'today', 'time word', '📅', 'time', 'This day, right now.', 'The present day. In ASL, time words usually come first in a sentence.'),
  v('TOMORROW', 'tomorrow', 'time word', '🌅', 'time', 'The day after today.', 'The day after the present day.'),
  v('NOW', 'now', 'time word', '⏱️', 'time', 'Right this second!', 'At the present moment.'),
  // Animals, family, feelings, actions, places
  v('DOG', 'dog', 'noun', '🐶', 'animals', 'A furry pet that barks and wags its tail.', 'A domesticated mammal often kept as a pet.'),
  v('CAT', 'cat', 'noun', '🐱', 'animals', 'A soft pet that says meow.', 'A small domesticated mammal with soft fur and whiskers.'),
  v('BIRD', 'bird', 'noun', '🐦', 'animals', 'An animal with feathers that can fly.', 'A warm-blooded animal with feathers, wings, and a beak.'),
  v('MOM', 'mom', 'noun', '👩', 'family', 'Your mother, who loves you.', 'A mother; a female parent.'),
  v('FRIEND', 'friend', 'noun', '🧑‍🤝‍🧑', 'family', 'Someone you like to play with.', 'A person you know well and care about.'),
  v('HAPPY', 'happy', 'adjective', '😄', 'feelings', 'Feeling good and smiley.', 'Feeling or showing pleasure.'),
  v('LOVE', 'love', 'verb', '❤️', 'feelings', 'To care about someone a whole lot.', 'To have deep affection for someone or something.'),
  v('PLAY', 'play', 'verb', '⚽', 'actions', 'To have fun with games or toys.', 'To take part in a game or activity for enjoyment.'),
  v('EAT', 'eat', 'verb', '🍎', 'actions', 'To put food in your mouth and chew.', 'To take in food for energy.'),
  v('HELP', 'help', 'verb', '🤝', 'actions', 'To make something easier for someone.', 'To assist someone or make a task easier.'),
  v('NEED', 'need', 'verb', '🙏', 'actions', 'To have to have something.', 'To require something because it is essential.'),
  v('OUTSIDE', 'outside', 'adverb', '🌳', 'places', 'Out of the house, where the trees are.', 'Not inside a building; outdoors.'),
]);

export function getVocab(token: string): VocabEntry | undefined {
  return VOCABULARY_GLOSSARY[normalizeGloss(token)];
}

/** Pronouns and grammar helpers aren't worth spotlighting. */
const SKIP = new Set(['ME', 'MY', 'YOU', 'YOUR', 'WE', 'OUR', 'IT', 'CAN', 'WILL', 'NOT']);

export function isSpotlightWord(token: string): boolean {
  return !SKIP.has(normalizeGloss(token));
}
