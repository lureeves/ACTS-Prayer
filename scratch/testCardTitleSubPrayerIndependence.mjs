import assert from 'node:assert/strict';
import { addCardUpdate, editCardText } from '../src/services/prayerOperations.ts';

console.log('================================================================');
console.log('   ACTS Prayer App - Card Title & Sub-Prayer Independence Test   ');
console.log('================================================================\n');

// Mock data setup
let categories = [
  {
    name: 'Supplication',
    ordering: 3,
    createdDate: new Date().toISOString(),
    subjects: [
      {
        name: 'My Guys',
        ordering: 0,
        createdDate: new Date().toISOString(),
        cards: [
          {
            text: 'Dash',
            ordering: 0,
            createdDate: '2026-08-05T12:59:28.937Z',
            stackGroup: 'bb5264b3-e088-424b-975b-53b2e69be7d1',
            threadId: '3880d03c-d3f5-47d3-80ce-c761922e7032',
            archived: false,
            seenCount: 8,
            isMarkdown: false
          }
        ]
      }
    ]
  }
];

const getMyGuys = (cats) => cats.find(c => c.name === 'Supplication').subjects.find(s => s.name === 'My Guys');

// Test 1: Add first sub-prayer to "Dash"
console.log('Test 1: Converting standalone card "Dash" into root container with sub-prayer "Salvation"');
const dashCard = getMyGuys(categories).cards[0];
const { updatedCategories: catAfterSub1, newCard: subPrayer1 } = addCardUpdate(categories, 'My Guys', dashCard, 'Salvation');
categories = catAfterSub1;

const myGuysCards1 = getMyGuys(categories).cards;
assert.equal(myGuysCards1.length, 2, 'Should have 2 cards in My Guys (root container + sub-prayer)');
const rootCard = myGuysCards1.find(c => c.createdDate === dashCard.createdDate);
assert.ok(rootCard, 'Root card must exist');
assert.equal(rootCard.text, 'Dash', 'Root card text must remain "Dash"');
assert.equal(rootCard.archived, true, 'Root card should be archived: true (container only)');

assert.ok(subPrayer1, 'Sub-prayer card must be returned');
assert.equal(subPrayer1.text, 'Salvation', 'Sub-prayer text must be "Salvation"');
assert.equal(subPrayer1.archived, false, 'Sub-prayer card must be active (archived: false)');
console.log('  ✓ Standalone card "Dash" became root container with sub-prayer "Salvation"');

// Test 2: In-session grouping simulation (as in GuidedSessionModal.groupSessionCards)
console.log('\nTest 2: GuidedSessionModal grouping simulation');
const simulateGroupSessionCards = (cards, allSubjectCards) => {
  const groups = {};
  const groupOrder = [];

  cards.forEach((card, idx) => {
    const key = card.stackGroup || card.threadId || `card-${card.createdDate}-${idx}`;
    if (!groups[key]) {
      groups[key] = { cards: [] };
      groupOrder.push(key);

      const threadAll = (allSubjectCards || []).filter(c => (c.stackGroup || c.threadId) === key);
      if (threadAll.length > 1) {
        const sorted = [...threadAll].sort((a, b) => new Date(a.createdDate).getTime() - new Date(b.createdDate).getTime());
        const root = sorted[0];
        groups[key].rootTitle = root.text;
        groups[key].rootCard = root;

        const activeSubPrayers = threadAll.filter(c => c.createdDate !== root.createdDate && !c.archived);
        if (activeSubPrayers.length > 0) {
          groups[key].cards = activeSubPrayers;
        } else {
          groups[key].rootTitle = undefined;
          groups[key].rootCard = root;
          groups[key].cards = [root];
        }
      } else {
        groups[key].rootCard = card;
        groups[key].cards = [card];
      }
    }
  });

  return groupOrder.map(key => ({
    groupId: key,
    rootTitle: groups[key].rootTitle,
    rootCard: groups[key].rootCard,
    cards: groups[key].cards
  }));
};

// Even if active cards passed into session contain root card or sub-prayer:
const sessionGroups = simulateGroupSessionCards([subPrayer1], myGuysCards1);
assert.equal(sessionGroups.length, 1, 'Should have 1 group');
assert.equal(sessionGroups[0].rootTitle, 'Dash', 'Group title on left must be "Dash"');
assert.equal(sessionGroups[0].cards.length, 1, 'Group sub-cards must have exactly 1 card');
assert.equal(sessionGroups[0].cards[0].text, 'Salvation', 'First sub-card on right must be "Salvation", NOT "Dash"');
assert.notEqual(sessionGroups[0].cards[0].createdDate, sessionGroups[0].rootCard.createdDate, 'Sub-card must NOT be rootCard');
console.log('  ✓ Left title is "Dash" and Right branch is "Salvation" (Dash is not stuck as first sub-prayer)');

// Test 3: Editing the title ("Dash" -> "Dash Reeves") does NOT change sub-prayer
console.log('\nTest 3: Editing card title independently');
const { updatedCategories: catAfterEditTitle, updatedCard: editedTitleCard } = editCardText(
  categories,
  'Supplication',
  'My Guys',
  sessionGroups[0].rootCard,
  'Dash Reeves'
);
categories = catAfterEditTitle;
assert.equal(editedTitleCard.text, 'Dash Reeves');

const myGuysCards2 = getMyGuys(categories).cards;
const currentSubPrayer = myGuysCards2.find(c => c.createdDate === subPrayer1.createdDate);
assert.equal(currentSubPrayer.text, 'Salvation', 'Sub-prayer text must STILL be "Salvation" after title edit');
console.log('  ✓ Changing title to "Dash Reeves" left sub-prayer "Salvation" completely intact');

// Test 4: Editing sub-prayer ("Salvation" -> "Personal salvation") does NOT change card title
console.log('\nTest 4: Editing sub-prayer independently');
const { updatedCategories: catAfterEditSub, updatedCard: editedSubCard } = editCardText(
  categories,
  'Supplication',
  'My Guys',
  currentSubPrayer,
  'Personal salvation'
);
categories = catAfterEditSub;
assert.equal(editedSubCard.text, 'Personal salvation');

const currentRoot = getMyGuys(categories).cards.find(c => c.createdDate === rootCard.createdDate);
assert.equal(currentRoot.text, 'Dash Reeves', 'Root title card must STILL be "Dash Reeves" after sub-prayer edit');
console.log('  ✓ Changing sub-prayer to "Personal salvation" left title "Dash Reeves" completely intact');

// Test 5: Adding a 2nd sub-prayer ("Stronger relationship with him")
console.log('\nTest 5: Adding 2nd sub-prayer');
const { updatedCategories: catAfterSub2, newCard: subPrayer2 } = addCardUpdate(
  categories,
  'My Guys',
  currentRoot,
  'Stronger relationship with him'
);
categories = catAfterSub2;

const sessionGroupsAfterSub2 = simulateGroupSessionCards([editedSubCard, subPrayer2], getMyGuys(categories).cards);
assert.equal(sessionGroupsAfterSub2[0].rootTitle, 'Dash Reeves');
assert.equal(sessionGroupsAfterSub2[0].cards.length, 2);
assert.equal(sessionGroupsAfterSub2[0].cards[0].text, 'Personal salvation');
assert.equal(sessionGroupsAfterSub2[0].cards[1].text, 'Stronger relationship with him');
console.log('  ✓ 2 sub-prayers rendered on branches, title remains "Dash Reeves"');

console.log('\n================================================================');
console.log('   All 5 Title & Sub-Prayer Independence Tests Passed (100%)!   ');
console.log('================================================================');
