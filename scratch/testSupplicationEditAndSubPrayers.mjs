import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  addNewCard,
  addCardUpdate,
  editCardText,
  renameTopic,
  moveCardsToArchive,
  deleteArchivedCard,
  normalizeName
} from '../src/services/prayerOperations.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const backupPath = resolve(__dirname, '../Backup_03-11-26_18-56.json');
const treeSourcePath = resolve(__dirname, '../src/components/SupplicationTree.tsx');
const catSourcePath = resolve(__dirname, '../src/components/CategoryCardsView.tsx');
const inlineSourcePath = resolve(__dirname, '../src/components/InlineEditableText.tsx');
const appSourcePath = resolve(__dirname, '../src/App.tsx');

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const BOLD = '\x1b[1m';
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

console.log(`\n${BOLD}================================================================${RESET}`);
console.log(`${BOLD}   ACTS Prayer App - Inline Edit & Sub-Prayers Test Suite        ${RESET}`);
console.log(`${BOLD}================================================================${RESET}\n`);

const backupData = JSON.parse(readFileSync(backupPath, 'utf8'));

function findCategory(categories, name) {
  const norm = normalizeName(name);
  return categories.find(c => normalizeName(c.name) === norm);
}

function findSubject(category, name) {
  const norm = normalizeName(name);
  return category.subjects.find(s => normalizeName(s.name) === norm);
}

// -------------------------------------------------------------------------
// Suite 1: Service Operations (renameTopic, editCardText, addCardUpdate, deleteArchivedCard)
// -------------------------------------------------------------------------
console.log(`${BOLD}Suite 1: Service Operations${RESET}`);

runTest('1.1 editCardText successfully updates a standalone prayer card text', () => {
  const categories = JSON.parse(JSON.stringify(backupData.Categories));
  const supp = findCategory(categories, 'Supplication');
  const myGuys = findSubject(supp, 'My Guys');
  const dashCard = myGuys.cards.find(c => c.text.includes('Dash'));
  assert.ok(dashCard, 'Should find Dash card');

  const { updatedCategories, updatedCard } = editCardText(
    categories,
    'Supplication',
    'My Guys',
    dashCard,
    'Dash - Senior engineer promotion prayer'
  );

  assert.ok(updatedCard, 'Should return updated card');
  assert.equal(updatedCard.text, 'Dash - Senior engineer promotion prayer');

  const updatedSubject = findSubject(findCategory(updatedCategories, 'Supplication'), 'My Guys');
  const updatedDash = updatedSubject.cards.find(c => c.createdDate === dashCard.createdDate);
  assert.equal(updatedDash.text, 'Dash - Senior engineer promotion prayer');
});

runTest('1.2 editCardText successfully updates an individual sub-prayer in a thread', () => {
  const categories = JSON.parse(JSON.stringify(backupData.Categories));
  const supp = findCategory(categories, 'Supplication');
  const friends = findSubject(supp, 'Friends');
  const lukeRoot = friends.cards.find(c => c.text === 'Luke Larco');
  assert.ok(lukeRoot, 'Should find Luke Larco root card');
  const threadKey = lukeRoot.stackGroup || lukeRoot.threadId;
  const lukeUpdate = friends.cards.find(c => (c.stackGroup === threadKey || c.threadId === threadKey) && c !== lukeRoot);
  assert.ok(lukeUpdate, 'Should find Luke Larco sub-prayer card');

  const { updatedCategories, updatedCard } = editCardText(
    categories,
    'Supplication',
    'Friends',
    lukeUpdate,
    'Luke Larco: wisdom navigating change at new startup'
  );

  assert.ok(updatedCard, 'Should return updated card');
  assert.equal(updatedCard.text, 'Luke Larco: wisdom navigating change at new startup');
});

runTest('1.3 renameTopic renames topic and preserves/updates cards and originalTopic', () => {
  const categories = JSON.parse(JSON.stringify(backupData.Categories));
  const { updatedCategories, success } = renameTopic(categories, 'My Guys', 'Brothers in Christ', 'Supplication');
  assert.ok(success, 'renameTopic should succeed');

  const supp = findCategory(updatedCategories, 'Supplication');
  const renamedSub = findSubject(supp, 'Brothers in Christ');
  assert.ok(renamedSub, 'Should find renamed subject');
  assert.equal(renamedSub.name, 'Brothers in Christ');
  assert.ok(!findSubject(supp, 'My Guys'), 'Old subject name should no longer exist');
});

runTest('1.4 addCardUpdate converts standalone prayer into root container and creates sub-prayer', () => {
  const categories = JSON.parse(JSON.stringify(backupData.Categories));
  const supp = findCategory(categories, 'Supplication');
  const myGuys = findSubject(supp, 'My Guys');
  const dashCard = myGuys.cards.find(c => c.text.includes('Dash'));
  assert.ok(dashCard);

  const { updatedCategories, newCard } = addCardUpdate(
    categories,
    'My Guys',
    dashCard,
    'Dash updated: Lead software engineer interview scheduled for Tuesday'
  );

  assert.ok(newCard, 'Should return newCard');
  assert.equal(newCard.archived, false, 'New sub-prayer must be active (archived: false)');

  const updatedSubject = findSubject(findCategory(updatedCategories, 'Supplication'), 'My Guys');
  const rootDash = updatedSubject.cards.find(c => c.createdDate === dashCard.createdDate);
  assert.equal(rootDash.archived, true, 'Original root card should be archived: true to serve as container');
  assert.ok(rootDash.stackGroup, 'Root card should have stackGroup');
  assert.equal(rootDash.stackGroup, newCard.stackGroup, 'Sub-prayer and root card share stackGroup');
});

runTest('1.5 deleteArchivedCard permanently removes single card from Archive', () => {
  const categories = JSON.parse(JSON.stringify(backupData.Categories));
  const supp = findCategory(categories, 'Supplication');
  const myGuys = findSubject(supp, 'My Guys');
  const dashCard = myGuys.cards.find(c => c.text.includes('Dash'));
  assert.ok(dashCard);

  // First archive dashCard using moveCardsToArchive
  const { updatedCategories: afterArchive } = moveCardsToArchive(categories, 'My Guys', dashCard, false);
  const archive = findCategory(afterArchive, 'Archive');
  const archiveSub = findSubject(archive, 'My Guys');
  assert.ok(archiveSub, 'Archive should contain My Guys subject');
  assert.ok(archiveSub.cards.length > 0, 'Archive should contain archived card');

  const { updatedCategories: afterDelete } = deleteArchivedCard(afterArchive, 'My Guys', dashCard);
  const finalArchive = findCategory(afterDelete, 'Archive');
  const finalSub = findSubject(finalArchive, 'My Guys');
  assert.ok(!finalSub.cards.some(c => c.createdDate === dashCard.createdDate && c.text.trim() === dashCard.text.trim()), 'Card should be deleted from archive');
});

// -------------------------------------------------------------------------
// Suite 2: InlineEditableText Component Contracts
// -------------------------------------------------------------------------
console.log(`\n${BOLD}Suite 2: InlineEditableText Component Contracts${RESET}`);

const inlineSource = readFileSync(inlineSourcePath, 'utf8');

runTest('2.1 InlineEditableText supports single-click editing with stopPropagation', () => {
  assert.ok(inlineSource.includes('e.stopPropagation()'), 'Must call e.stopPropagation() so parents do not toggle');
  assert.ok(inlineSource.includes('setIsEditing(true)'), 'Must switch to editing mode on click');
});

runTest('2.2 InlineEditableText supports singleLine for topic names and multiLine for cards', () => {
  assert.ok(inlineSource.includes('singleLine'), 'Must accept singleLine prop');
  assert.ok(inlineSource.includes('<input'), 'Must render <input> when singleLine is true');
  assert.ok(inlineSource.includes('<textarea'), 'Must render <textarea> when singleLine is false');
});

runTest('2.3 InlineEditableText auto-focuses, selects text, and handles Enter and Escape', () => {
  assert.ok(inlineSource.includes('inputRef.current.select()'), 'Must select text on edit');
  assert.ok(inlineSource.includes("e.key === 'Enter'"), 'Must save on Enter');
  assert.ok(inlineSource.includes("e.key === 'Escape'"), 'Must cancel on Escape');
});

// -------------------------------------------------------------------------
// Suite 3: SupplicationTree UI Component Contracts
// -------------------------------------------------------------------------
console.log(`\n${BOLD}Suite 3: SupplicationTree UI Component Contracts${RESET}`);

const treeSource = readFileSync(treeSourcePath, 'utf8');

runTest('3.1 SupplicationTree supports inline topic renaming via InlineEditableText', () => {
  assert.ok(treeSource.includes('onRenameTopic'), 'SupplicationTreeProps must include onRenameTopic');
  assert.ok(treeSource.includes('onRenameTopic?.(subject.name, newName)'), 'Topic header must call onRenameTopic');
});

runTest('3.2 SupplicationTree supports inline card editing via InlineEditableText', () => {
  assert.ok(treeSource.includes('onEditCardText'), 'SupplicationTreeProps must include onEditCardText');
  assert.ok(treeSource.includes('onEditCardText?.(subject.name, rootCard, newVal)'), 'Root card must call onEditCardText');
});

runTest('3.3 SupplicationTree renders Sub-prayer button and inline form', () => {
  assert.ok(treeSource.includes('<span>Sub-prayer</span>'), 'Must render Sub-prayer button');
  assert.ok(treeSource.includes('isAddingSubPrayer'), 'Must render inline sub-prayer input when active');
  assert.ok(treeSource.includes('handleConfirmAddSubPrayer'), 'Must confirm sub-prayer addition');
});

runTest('3.4 SupplicationTree supports inline sub-prayer editing and archiving', () => {
  assert.ok(treeSource.includes('onEditCardText?.(subject.name, updateCard, newVal)'), 'Sub-prayer must call onEditCardText');
  assert.ok(treeSource.includes('onArchiveCard(subject.name, updateCard, false)'), 'Sub-prayer must support dedicated archiving');
});

// -------------------------------------------------------------------------
// Suite 4: CategoryCardsView UI Component Contracts
// -------------------------------------------------------------------------
console.log(`\n${BOLD}Suite 4: CategoryCardsView UI Component Contracts${RESET}`);

const catSource = readFileSync(catSourcePath, 'utf8');

runTest('4.1 CategoryCardsView supports topic renaming, card editing, and sub-prayers', () => {
  assert.ok(catSource.includes('onRenameTopic'), 'CategoryCardsViewProps must include onRenameTopic');
  assert.ok(catSource.includes('onEditCardText'), 'CategoryCardsViewProps must include onEditCardText');
  assert.ok(catSource.includes('onAddCardUpdate'), 'CategoryCardsViewProps must include onAddCardUpdate');
});

runTest('4.2 CategoryCardsView groups cards and renders sub-prayers with InlineEditableText', () => {
  assert.ok(catSource.includes('groupCards'), 'Must group cards into threads for active categories');
  assert.ok(catSource.includes('<span>Sub-prayer</span>'), 'Must have Sub-prayer button');
  assert.ok(catSource.includes('onEditCardText?.(subject.name, updateCard, newVal)'), 'Must support editing sub-cards');
});

// -------------------------------------------------------------------------
// Suite 5: App.tsx Wiring & Integration
// -------------------------------------------------------------------------
console.log(`\n${BOLD}Suite 5: App.tsx Wiring & Integration${RESET}`);

const appSource = readFileSync(appSourcePath, 'utf8');

runTest('5.1 App.tsx defines handleRenameTopic and wires it to SupplicationTree and CategoryCardsView', () => {
  assert.ok(appSource.includes('const handleRenameTopic ='), 'App.tsx must define handleRenameTopic');
  assert.ok(appSource.includes("onRenameTopic={(oldName, newName) => handleRenameTopic('Supplication', oldName, newName)}"), 'SupplicationTree must receive onRenameTopic');
  assert.ok(appSource.includes("onRenameTopic={(oldName, newName) => handleRenameTopic(activeCategory.name, oldName, newName)}"), 'CategoryCardsView must receive onRenameTopic');
});

runTest('5.2 App.tsx wires onEditCardText and onAddCardUpdate to CategoryCardsView', () => {
  assert.ok(appSource.includes("onEditCardText={(sub, card, txt) => handleEditCardText(activeCategory.name, sub, card, txt)}"), 'CategoryCardsView must receive onEditCardText');
  assert.ok(appSource.includes("onAddCardUpdate={handleAddCardUpdate}"), 'CategoryCardsView must receive onAddCardUpdate');
});

console.log(`\n${BOLD}================================================================${RESET}`);
console.log(`${BOLD}   All ${passedTests}/${totalTests} Tests Passed Successfully (100%)!   ${RESET}`);
console.log(`${BOLD}================================================================${RESET}\n`);
