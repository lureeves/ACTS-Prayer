import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { 
  archiveEntireTopic, 
  undoArchiveTopic, 
  moveCardsToArchive,
  addNewCard,
  addCardUpdate 
} from '../src/services/prayerOperations.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('================================================================');
console.log('   ACTS Prayer App - Archive All Requests & Archive Topic Test  ');
console.log('================================================================\n');

// Test 1: Service operations - archiveEntireTopic and undoArchiveTopic
console.log('Test 1: archiveEntireTopic and undoArchiveTopic operations');
let categories = [
  {
    name: 'Supplication',
    ordering: 3,
    createdDate: new Date().toISOString(),
    subjects: [
      {
        name: 'Test Topic',
        ordering: 0,
        createdDate: new Date().toISOString(),
        cards: [
          {
            text: 'Card 1',
            ordering: 0,
            createdDate: '2026-11-10T10:00:00.000Z',
            stackGroup: 'g1',
            threadId: 'g1',
            archived: false,
            seenCount: 0,
            isMarkdown: false
          },
          {
            text: 'Card 2',
            ordering: 1,
            createdDate: '2026-11-10T10:00:01.000Z',
            stackGroup: 'g1',
            threadId: 'g1',
            archived: false,
            seenCount: 0,
            isMarkdown: false
          }
        ]
      }
    ]
  }
];

const { updatedCategories: catAfterTopicArchive, archivedCards } = archiveEntireTopic(
  categories,
  'Supplication',
  'Test Topic'
);

const suppCat = catAfterTopicArchive.find(c => c.name === 'Supplication');
assert.equal(suppCat.subjects.some(s => s.name === 'Test Topic'), false, 'Test Topic must be removed from active Supplication');

const archiveCat = catAfterTopicArchive.find(c => c.name.toLowerCase() === 'archive');
assert.ok(archiveCat, 'Archive category must exist');
const archiveSub = archiveCat.subjects.find(s => s.name === 'Test Topic');
assert.ok(archiveSub, 'Test Topic must exist in Archive category');
assert.equal(archiveSub.cards.length, 2, 'All 2 cards must be in Archive');
assert.equal(archivedCards.length, 2, 'archivedCards must return 2 cards');
console.log('  ✓ archiveEntireTopic cleanly moved topic and its cards to Archive category');

// Test 2: Undo topic archive
console.log('\nTest 2: undoArchiveTopic operation');
const { updatedCategories: catAfterUndoTopic } = undoArchiveTopic(
  catAfterTopicArchive,
  'Supplication',
  'Test Topic',
  archivedCards
);

const restoredSupp = catAfterUndoTopic.find(c => c.name === 'Supplication');
const restoredSub = restoredSupp.subjects.find(s => s.name === 'Test Topic');
assert.ok(restoredSub, 'Test Topic must be restored in Supplication');
assert.equal(restoredSub.cards.length, 2, 'Both cards must be restored');
assert.equal(restoredSub.cards[0].archived, false, 'Restored cards must have active status');
console.log('  ✓ undoArchiveTopic successfully restored topic and cards');

// Test 3: GuidedSessionModal source inspection
console.log('\nTest 3: GuidedSessionModal contracts');
const modalSource = readFileSync(resolve(__dirname, '../src/components/GuidedSessionModal.tsx'), 'utf8');

assert.ok(!modalSource.includes('Archive Person & All Requests'), 'Should NOT have "Archive Person & All Requests"');
assert.ok(modalSource.includes('Archive Request'), 'Should have "Archive Request"');
assert.ok(modalSource.includes('Archive Sub-Request'), 'Should have "Archive Sub-Request"');
const actionMenuBlockMatch = modalSource.match(/ref=\{actionMenuRef\}[\s\S]*?<\/div>\s*\);\s*\}\)\(\)/);
assert.ok(actionMenuBlockMatch, 'Should find actionMenu block in GuidedSessionModal');
assert.ok(!actionMenuBlockMatch[0].includes('Archive Topic'), 'actionMenu on specific cards and subcards must NOT contain "Archive Topic"');
assert.ok(!modalSource.includes('>Archive Topic<'), 'Should NOT have "Archive Topic" button in prayer session header');
console.log('  ✓ GuidedSessionModal matches all user requirements');

// Test 4: SupplicationTree source inspection
console.log('\nTest 4: SupplicationTree contracts');
const treeSource = readFileSync(resolve(__dirname, '../src/components/SupplicationTree.tsx'), 'utf8');
assert.ok(treeSource.includes('onArchiveTopic'), 'SupplicationTree should accept onArchiveTopic prop');
assert.ok(treeSource.includes('Archive Topic'), 'SupplicationTree should render Archive Topic button in header');
console.log('  ✓ SupplicationTree provides Archive Topic option in header');

console.log('\n================================================================');
console.log('   All Archive All Requests & Archive Topic Tests Passed (100%) ');
console.log('================================================================');
