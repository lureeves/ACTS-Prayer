import assert from 'assert';
import { moveCardsToArchive } from '../src/services/prayerOperations.ts';

console.log('\n======================================================');
console.log('   ACTS Prayer App - Sub-Prayer vs Person Archive     ');
console.log('======================================================\n');

// Setup mock category with "Pastor John" thread
const mockCategories = [
  {
    name: 'Supplication',
    ordering: 3,
    createdDate: '2026-08-01T00:00:00.000Z',
    subjects: [
      {
        name: 'Church preparation',
        ordering: 0,
        createdDate: '2026-08-01T00:00:00.000Z',
        cards: [
          {
            text: 'Pastor John',
            ordering: 0,
            createdDate: '2026-11-06T10:00:00.000Z',
            stackGroup: 'thread-pastor-john-123',
            threadId: 'thread-pastor-john-123',
            archived: false,
            seenCount: 1,
            isMarkdown: false
          },
          {
            text: 'True North',
            ordering: 1,
            createdDate: '2026-11-06T10:05:00.000Z',
            stackGroup: 'thread-pastor-john-123',
            threadId: 'thread-pastor-john-123',
            archived: false,
            seenCount: 1,
            isMarkdown: false
          }
        ]
      }
    ]
  },
  {
    name: 'Archive',
    ordering: 999,
    createdDate: '2026-08-01T00:00:00.000Z',
    subjects: []
  }
];

const subPrayer1 = mockCategories[0].subjects[0].cards[0]; // "Pastor John"
const subPrayer2 = mockCategories[0].subjects[0].cards[1]; // "True North"

console.log('Test 1: Archiving first sub-prayer under a person with isEntireThread = false');
const { updatedCategories, archivedCards } = moveCardsToArchive(
  mockCategories,
  'Church preparation',
  subPrayer1,
  false // isEntireThread is false!
);

const supp = updatedCategories.find(c => c.name === 'Supplication');
const church = supp.subjects.find(s => s.name === 'Church preparation');
const archive = updatedCategories.find(c => c.name === 'Archive');
const archiveChurch = archive.subjects.find(s => s.name === 'Church preparation');

// 1. Exactly 1 card archived
assert.strictEqual(archivedCards.length, 1, 'Only 1 card should be archived');
assert.strictEqual(archivedCards[0].text, 'Pastor John', 'The archived card must be Pastor John');

// 2. Archive contains the archived sub-prayer
assert.strictEqual(archiveChurch.cards.length, 1, 'Archive should contain 1 card');
assert.strictEqual(archiveChurch.cards[0].text, 'Pastor John');

// 3. Church preparation still contains the remaining sub-prayer "True North" and container
const activeCards = church.cards.filter(c => !c.archived);
assert.strictEqual(activeCards.length, 1, 'Church preparation must have 1 active card');
assert.strictEqual(activeCards[0].text, 'True North', 'The active card must be True North');

// 4. Thread container preserved so True North still has Pastor John as person name
const threadCards = church.cards.filter(c => c.stackGroup === 'thread-pastor-john-123');
assert.strictEqual(threadCards.length, 2, 'Must retain container card and True North');
const containerCard = threadCards.find(c => c.archived);
assert.ok(containerCard, 'Container card must exist with archived: true');
assert.strictEqual(containerCard.text, 'Pastor John', 'Container card retains person name Pastor John');
console.log('  ✓ Only the first sub-prayer is archived; person name and other sub-prayer remain intact!');

console.log('\nTest 2: Archiving the person name with isEntireThread = true');
const { updatedCategories: catAfterFullArchive, archivedCards: fullArchivedCards } = moveCardsToArchive(
  updatedCategories,
  'Church preparation',
  containerCard,
  true // isEntireThread is true!
);

const suppAfterFull = catAfterFullArchive.find(c => c.name === 'Supplication');
const churchAfterFull = suppAfterFull.subjects.find(s => s.name === 'Church preparation');
const remainingInThread = churchAfterFull.cards.filter(c => c.stackGroup === 'thread-pastor-john-123');
assert.strictEqual(remainingInThread.length, 0, 'All cards in thread must be removed when archiving person');

const archiveAfterFull = catAfterFullArchive.find(c => c.name === 'Archive');
const archiveChurchAfterFull = archiveAfterFull.subjects.find(s => s.name === 'Church preparation');
assert.strictEqual(archiveChurchAfterFull.cards.length, 2, 'Archive should contain both Pastor John and True North');
console.log('  ✓ Archiving the person name archives both the name and all existing sub-prayers!');

console.log('\n======================================================');
console.log('   All Sub-Prayer vs Person Tests Passed! (100%)      ');
console.log('======================================================\n');
