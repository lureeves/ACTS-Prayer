import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Import pure operations under test
import {
  moveCardsToArchive,
  undoArchiveCards,
  normalizeName
} from '../src/services/prayerOperations.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const backupPath = resolve(__dirname, '../Backup_03-11-26_18-56.json');
const modalSource = readFileSync(resolve(__dirname, '../src/components/GuidedSessionModal.tsx'), 'utf8');
const appSource = readFileSync(resolve(__dirname, '../src/App.tsx'), 'utf8');
const cssSource = readFileSync(resolve(__dirname, '../src/index.css'), 'utf8');

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const RESET = '\x1b[0m';

let totalTests = 0;
let passedTests = 0;

function runTest(testName, fn) {
  totalTests++;
  try {
    fn();
    passedTests++;
    console.log(`  ${GREEN}✓${RESET} ${testName}`);
  } catch (err) {
    console.error(`  ${RED}✗${RESET} ${testName}`);
    console.error(`    ${RED}${err.message}${RESET}`);
    throw err;
  }
}

function loadBackupData() {
  const raw = readFileSync(backupPath, 'utf8');
  return JSON.parse(raw);
}

console.log('\n================================================================');
console.log('   ACTS Prayer App - Discrete Undo Archive Test Suite           ');
console.log('================================================================\n');

console.log('Suite 1: Pure Operations - undoArchiveCards functional tests');

runTest('1.1 Archiving a sub-prayer and clicking Undo restores it and removes from Archive', () => {
  const data = loadBackupData();
  const friendsSub = data.Categories.find(c => c.name === 'Supplication')
    .subjects.find(s => s.name === 'Friends');

  // Find a sub-prayer in Luke Larco
  const subPrayer = friendsSub.cards.find(c => !c.archived && c.stackGroup);
  assert.ok(subPrayer, 'Should find active sub-prayer in Luke Larco');

  // 1. Archive the sub-prayer
  const { updatedCategories: afterArchive, archivedCards } = moveCardsToArchive(
    data.Categories,
    'Friends',
    subPrayer,
    false
  );

  const archiveCatAfterArch = afterArchive.find(c => c.name.toLowerCase() === 'archive');
  const archiveFriendsAfterArch = archiveCatAfterArch?.subjects.find(s => normalizeName(s.name) === 'friends');
  assert.ok(
    archiveFriendsAfterArch?.cards.some(c => c.createdDate === subPrayer.createdDate),
    'Card should be in Archive category after moveCardsToArchive'
  );

  // 2. Undo archive
  const { updatedCategories: afterUndo } = undoArchiveCards(
    afterArchive,
    'Friends',
    archivedCards
  );

  // Verify removed from Archive
  const archiveCatAfterUndo = afterUndo.find(c => c.name.toLowerCase() === 'archive');
  const archiveFriendsAfterUndo = archiveCatAfterUndo?.subjects.find(s => normalizeName(s.name) === 'friends');
  const stillInArchive = archiveFriendsAfterUndo?.cards.some(c => c.createdDate === subPrayer.createdDate);
  assert.strictEqual(stillInArchive, false || undefined, 'Card must be removed from Archive category on undo');

  // Verify restored into Friends
  const friendsAfterUndo = afterUndo.find(c => c.name === 'Supplication')
    .subjects.find(s => s.name === 'Friends');
  const restored = friendsAfterUndo.cards.find(c => c.createdDate === subPrayer.createdDate);
  assert.ok(restored, 'Card must be back in Friends topic');
  assert.strictEqual(restored.archived, false, 'Restored sub-prayer must have archived: false');
  assert.strictEqual(restored.userArchived, false, 'Restored sub-prayer must have userArchived: false');
});

runTest('1.2 Archiving an entire person (thread) and clicking Undo restores person & all sub-cards', () => {
  const data = loadBackupData();
  const friendsSub = data.Categories.find(c => c.name === 'Supplication')
    .subjects.find(s => s.name === 'Friends');

  // Find James Goodrich root card
  const jamesCard = friendsSub.cards.find(c => c.text === 'James Goodrich');
  assert.ok(jamesCard, 'Should find James Goodrich');

  // 1. Archive entire person
  const { updatedCategories: afterArchive, archivedCards } = moveCardsToArchive(
    data.Categories,
    'Friends',
    jamesCard,
    true
  );
  assert.ok(archivedCards.length > 1, 'Archiving person should archive all thread cards');

  // 2. Undo archive
  const { updatedCategories: afterUndo } = undoArchiveCards(
    afterArchive,
    'Friends',
    archivedCards
  );

  // Verify all thread cards removed from Archive
  const archiveCat = afterUndo.find(c => c.name.toLowerCase() === 'archive');
  const archiveFriends = archiveCat?.subjects.find(s => normalizeName(s.name) === 'friends');
  for (const c of archivedCards) {
    const found = archiveFriends?.cards.some(ac => ac.createdDate === c.createdDate);
    assert.strictEqual(found, false || undefined, `Card ${c.text} must be removed from Archive`);
  }

  // Verify person & updates restored into Friends
  const restoredFriends = afterUndo.find(c => c.name === 'Supplication')
    .subjects.find(s => s.name === 'Friends');
  const restoredRoot = restoredFriends.cards.find(c => c.createdDate === jamesCard.createdDate);
  assert.ok(restoredRoot, 'James Goodrich root card must be back in Friends');
  assert.strictEqual(restoredRoot.archived, true, 'Root card in multi-update thread must be archived: true container');

  for (const c of archivedCards.filter(c => c.createdDate !== jamesCard.createdDate)) {
    const restoredUpdate = restoredFriends.cards.find(rc => rc.createdDate === c.createdDate);
    assert.ok(restoredUpdate, `Update "${c.text}" must be restored back into Friends`);
    assert.strictEqual(restoredUpdate.archived, false, 'Restored update must have active status');
  }
});

runTest('1.3 Archiving a standalone prayer (Dash) and clicking Undo restores it to My Guys', () => {
  const data = loadBackupData();
  const guysSub = data.Categories.find(c => c.name === 'Supplication')
    .subjects.find(s => s.name === 'My Guys');

  const dashCard = guysSub.cards.find(c => c.text.includes('Dash'));
  assert.ok(dashCard, 'Should find standalone Dash card');

  // 1. Archive standalone card
  const { updatedCategories: afterArchive, archivedCards } = moveCardsToArchive(
    data.Categories,
    'My Guys',
    dashCard,
    true
  );

  // 2. Undo archive
  const { updatedCategories: afterUndo } = undoArchiveCards(
    afterArchive,
    'My Guys',
    archivedCards
  );

  const restoredGuys = afterUndo.find(c => c.name === 'Supplication')
    .subjects.find(s => s.name === 'My Guys');
  const restoredDash = restoredGuys.cards.find(c => c.createdDate === dashCard.createdDate);
  assert.ok(restoredDash, 'Dash must be restored back into My Guys');
  assert.strictEqual(restoredDash.archived, false, 'Standalone prayer must have archived: false');
});

console.log('\nSuite 2: UI Contract - GuidedSessionModal & App discrete Undo integration');

runTest('2.1 GuidedSessionModal renders discrete Undo pill with 5s fade class and hover pause', () => {
  assert.ok(modalSource.includes('undoToast && ('), 'GuidedSessionModal must conditionally render undoToast');
  assert.ok(modalSource.includes('animate-undo-fade'), 'Discrete undo pill must use animate-undo-fade CSS animation');
  assert.ok(modalSource.includes('onMouseEnter={handleUndoMouseEnter}'), 'Must bind onMouseEnter to pause timer');
  assert.ok(modalSource.includes('onMouseLeave={handleUndoMouseLeave}'), 'Must bind onMouseLeave to resume timer');
  assert.ok(modalSource.includes('onClick={handleUndo}'), 'Must bind onClick to handleUndo');
  assert.ok(modalSource.includes('<RotateCcw'), 'Must display RotateCcw undo icon');
  assert.ok(modalSource.includes('<span>Undo</span>'), 'Must display "Undo" label');
});

runTest('2.2 CSS defines @keyframes undoSlowFade and hover pause rule', () => {
  assert.ok(cssSource.includes('@keyframes undoSlowFade'), 'CSS must define undoSlowFade animation');
  assert.ok(cssSource.includes('.animate-undo-fade'), 'CSS must define .animate-undo-fade class');
  assert.ok(cssSource.includes('animation: undoSlowFade 5s'), 'Animation duration must be 5 seconds');
  assert.ok(cssSource.includes('animation-play-state: paused !important'), 'Hover must pause animation');
  assert.ok(cssSource.includes('opacity: 1 !important'), 'Hover must make button fully visible (opacity 1)');
});

runTest('2.3 App.tsx connects onUndoArchive to undoArchiveCards and persists data', () => {
  assert.ok(appSource.includes('onUndoArchive={handleUndoArchive}'), 'App.tsx must pass onUndoArchive to GuidedSessionModal');
  assert.ok(appSource.includes('undoArchiveCards(prayerData.Categories, subjectName, cardsToRestore)'), 'App.tsx must invoke undoArchiveCards');
  assert.ok(appSource.includes('persistState({ ...prayerData, Categories: updatedCategories })'), 'Must persist restored state');
});

console.log(`\n${GREEN}All ${passedTests}/${totalTests} Discrete Undo Tests Passed Successfully (100%)!${RESET}\n`);
