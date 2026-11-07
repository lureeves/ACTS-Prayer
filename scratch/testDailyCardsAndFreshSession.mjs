import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  generateSessionPlan,
  syncDailyRotation,
  getLocalDateString,
  getDaysDifference,
  selectSubjectSessionCards,
  advanceBatchRotationOffsets,
  getSubjectPrayerUnits
} from '../src/services/scheduler.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const backupPath = resolve(__dirname, '../Backup_03-11-26_18-56.json');
const rawData = JSON.parse(readFileSync(backupPath, 'utf8'));

const GREEN = '\x1b[32m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

console.log(`\n${BOLD}================================================================${RESET}`);
console.log(`${BOLD}   ACTS Prayer App - Daily Cards & Fresh Session Test Suite     ${RESET}`);
console.log(`${BOLD}================================================================${RESET}\n`);

// -------------------------------------------------------------
// Test 1: Daily Stability - Sessions on the same day have the SAME cards
// -------------------------------------------------------------
console.log(`${BOLD}Test 1: Sessions on the same day produce identical cards across prayer sessions${RESET}`);

const day1 = new Date('2026-11-06T09:00:00');
const initialOffsets = {
  Adoration: 0,
  Confession: 0,
  Thanksgiving: 0,
  Supplication: 0
};

const session1 = generateSessionPlan(rawData.Categories, day1, 3, initialOffsets, 0);

// Simulating multiple prayer sessions on the same day without advancing daily offsets
const day1Evening = new Date('2026-11-06T20:30:00');
const session2 = generateSessionPlan(rawData.Categories, day1Evening, 3, initialOffsets, 0);

assert.equal(
  session1.Adoration[0].subject.name,
  session2.Adoration[0].subject.name,
  'Adoration topic must remain identical across same-day sessions'
);
assert.equal(
  session1.Confession[0].subject.name,
  session2.Confession[0].subject.name,
  'Confession topic must remain identical across same-day sessions'
);
assert.equal(
  session1.Thanksgiving[0].subject.name,
  session2.Thanksgiving[0].subject.name,
  'Thanksgiving topic must remain identical across same-day sessions'
);
assert.deepEqual(
  session1.Supplication.map(s => s.subject.name),
  session2.Supplication.map(s => s.subject.name),
  'Supplication topics must remain identical across same-day sessions'
);

assert.deepEqual(
  session1.Adoration[0].cards.map(c => c.text),
  session2.Adoration[0].cards.map(c => c.text),
  'Adoration cards must remain identical across same-day sessions'
);
console.log(`  ${GREEN}✓${RESET} Morning and evening sessions on the same day receive the exact same cards`);

// -------------------------------------------------------------
// Test 2: New Day Transition - Every new day automatically issues new cards
// -------------------------------------------------------------
console.log(`\n${BOLD}Test 2: A new calendar day automatically advances rotation offsets and issues new cards${RESET}`);

const todayStr = '2026-11-06';
const nextDayStr = '2026-11-07';
const nextDayDate = new Date('2026-11-07T08:00:00');

const currentRotationState = {
  lastRotationDate: todayStr,
  offsets: {
    Adoration: 0,
    Confession: 0,
    Thanksgiving: 0,
    Supplication: 0
  },
  freshSetCount: 0
};

// Check daily sync transition on the next day
const { rotation: nextDayRotation, changed } = syncDailyRotation(
  currentRotationState,
  nextDayDate,
  3
);

assert.equal(changed, true, 'syncDailyRotation must report changed: true when date advances');
assert.equal(nextDayRotation.lastRotationDate, nextDayStr, 'lastRotationDate must update to new day');
assert.equal(nextDayRotation.offsets.Adoration, 1, 'Adoration offset must advance by 1 on new day');
assert.equal(nextDayRotation.offsets.Confession, 1, 'Confession offset must advance by 1 on new day');
assert.equal(nextDayRotation.offsets.Thanksgiving, 1, 'Thanksgiving offset must advance by 1 on new day');
assert.equal(nextDayRotation.offsets.Supplication, 3, 'Supplication offset must advance by supplicationTopicsLimit (3)');

const nextDayPlan = generateSessionPlan(
  rawData.Categories,
  nextDayDate,
  3,
  nextDayRotation.offsets,
  nextDayRotation.freshSetCount
);

assert.notEqual(
  nextDayPlan.Adoration[0].subject.name,
  session1.Adoration[0].subject.name,
  'Adoration card on Day 2 must be different from Day 1'
);
console.log(`  ${GREEN}✓${RESET} Day 1 Adoration: "${session1.Adoration[0].subject.name}" -> Day 2 Adoration: "${nextDayPlan.Adoration[0].subject.name}"`);
console.log(`  ${GREEN}✓${RESET} Offsets advanced automatically: Adoration +1, Confession +1, Thanksgiving +1, Supplication +3`);

// -------------------------------------------------------------
// Test 3: Fresh Set On Demand - User requests fresh set of prayer requests on the same day
// -------------------------------------------------------------
console.log(`\n${BOLD}Test 3: Requesting a Fresh Set on the same day advances rotation and issues fresh prayer requests${RESET}`);

const suppLimit = 3;
const freshOffsets = {
  Adoration: initialOffsets.Adoration + 1,
  Confession: initialOffsets.Confession + 1,
  Thanksgiving: initialOffsets.Thanksgiving + 1,
  Supplication: initialOffsets.Supplication + suppLimit
};
const freshSetCount = 1;

const freshSessionPlan = generateSessionPlan(
  rawData.Categories,
  day1,
  suppLimit,
  freshOffsets,
  freshSetCount
);

assert.notEqual(
  freshSessionPlan.Adoration[0].subject.name,
  session1.Adoration[0].subject.name,
  'Fresh Set must issue a different Adoration topic/card'
);
console.log(`  ${GREEN}✓${RESET} Same-day Initial: "${session1.Adoration[0].subject.name}" -> Fresh Set: "${freshSessionPlan.Adoration[0].subject.name}"`);

// -------------------------------------------------------------
// Test 4: Batch-limited subjects advance properly on new day / fresh set
// -------------------------------------------------------------
console.log(`\n${BOLD}Test 4: Batch-limited topics (e.g. 5 friends out of 23) advance sequentially${RESET}`);

const mockCategories = JSON.parse(JSON.stringify(rawData.Categories));
const suppCat = mockCategories.find(c => c.name === 'Supplication');
const friendsSub = suppCat.subjects.find(s => s.name === 'Friends');
friendsSub.sessionCardLimit = 5;
friendsSub.cardSelectionMode = 'sequential';
friendsSub.cardRotationOffset = 0;

const batch1 = selectSubjectSessionCards(friendsSub);
const units1 = getSubjectPrayerUnits(batch1);
assert.equal(units1.length, 5, 'Initial batch has 5 friends');

// Advance batch offsets by 1 session
const advancedCategories = advanceBatchRotationOffsets(mockCategories, 1);
const advancedFriends = advancedCategories
  .find(c => c.name === 'Supplication')
  .subjects.find(s => s.name === 'Friends');

assert.equal(advancedFriends.cardRotationOffset, 5, 'cardRotationOffset must advance by 5');
const batch2 = selectSubjectSessionCards(advancedFriends);
const units2 = getSubjectPrayerUnits(batch2);
assert.equal(units2.length, 5, 'Second batch has 5 friends');
assert.notEqual(
  units1[0].rootTitle,
  units2[0].rootTitle,
  'Second batch must start with a different friend than first batch'
);
console.log(`  ${GREEN}✓${RESET} Batch 1 start: "${units1[0].rootTitle}" -> Batch 2 start: "${units2[0].rootTitle}"`);

// -------------------------------------------------------------
// Test 5: Deterministic random selection for cardSelectionMode: 'random'
// -------------------------------------------------------------
console.log(`\n${BOLD}Test 5: Random selection mode is deterministic per day and re-rolls on new day or fresh set${RESET}`);

const randomSub = {
  ...friendsSub,
  cardSelectionMode: 'random'
};

const randDay1Run1 = selectSubjectSessionCards(randomSub, '2026-11-06_Friends_0');
const randDay1Run2 = selectSubjectSessionCards(randomSub, '2026-11-06_Friends_0');
const randDay2 = selectSubjectSessionCards(randomSub, '2026-11-07_Friends_0');
const randDay1Fresh = selectSubjectSessionCards(randomSub, '2026-11-06_Friends_1');

assert.deepEqual(
  randDay1Run1.map(c => c.text),
  randDay1Run2.map(c => c.text),
  'Random card selection must be 100% deterministic on the same day'
);
assert.notDeepEqual(
  randDay1Run1.map(c => c.text),
  randDay2.map(c => c.text),
  'Random card selection must differ on a new day'
);
assert.notDeepEqual(
  randDay1Run1.map(c => c.text),
  randDay1Fresh.map(c => c.text),
  'Random card selection must differ on fresh set on the same day'
);
console.log(`  ${GREEN}✓${RESET} Random card selection remains rock-solid stable across same-day sessions and cleanly re-rolls on a new day or fresh set`);

// -------------------------------------------------------------
// Test 6: Verify App.tsx contract and UI elements
// -------------------------------------------------------------
console.log(`\n${BOLD}Test 6: Verify App.tsx does not rotate on topic prayed and renders Fresh Session button${RESET}`);

const appCode = readFileSync(resolve(__dirname, '../src/App.tsx'), 'utf8');

// Ensure handleTopicPrayed does NOT alter dailyRotation offsets
const handleTopicPrayedMatch = appCode.match(/const handleTopicPrayed =[\s\S]*?persistState\(/);
assert.ok(handleTopicPrayedMatch, 'handleTopicPrayed must exist');
assert.ok(
  !handleTopicPrayedMatch[0].includes('newOffsets'),
  'handleTopicPrayed must NOT calculate or update newOffsets'
);
assert.ok(
  !handleTopicPrayedMatch[0].includes('dailyRotation:'),
  'handleTopicPrayed must NOT mutate Metadata.dailyRotation'
);
console.log(`  ${GREEN}✓${RESET} handleTopicPrayed does NOT advance daily offsets or mutate dailyRotation`);

// Ensure handleStartFreshSession is defined and wired
assert.ok(
  appCode.includes('handleStartFreshSession'),
  'App.tsx must define handleStartFreshSession'
);
assert.ok(
  appCode.includes('Fresh Session'),
  'App.tsx must render "Fresh Session" button'
);
assert.ok(
  appCode.includes('onClick={handleStartFreshSession}'),
  'App.tsx must wire handleStartFreshSession to the Fresh Session button'
);
console.log(`  ${GREEN}✓${RESET} "Fresh Session" button is rendered and wired in the header for on-demand new prayer requests`);

console.log(`\n${BOLD}${GREEN}All 6/6 Daily Cards & Fresh Session Tests Passed Successfully (100%)!${RESET}\n`);
