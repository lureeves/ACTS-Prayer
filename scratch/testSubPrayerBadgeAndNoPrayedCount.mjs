import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const GREEN = '\x1b[32m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

console.log(`\n${BOLD}========================================================================${RESET}`);
console.log(`${BOLD}   ACTS Prayer App - Greyed Out Sub-Prayer Badge & No Prayed Count Tests ${RESET}`);
console.log(`${BOLD}========================================================================\n${RESET}`);

const treeSource = readFileSync(resolve(__dirname, '../src/components/SupplicationTree.tsx'), 'utf8');
const catSource = readFileSync(resolve(__dirname, '../src/components/CategoryCardsView.tsx'), 'utf8');

// Test 1: SupplicationTree has greyed out sub-prayer badge
console.log('Test 1: SupplicationTree sub-prayer badge is greyed out');
assert.ok(
  treeSource.includes('{updates.length} {updates.length === 1 ? \'sub-prayer\' : \'sub-prayers\'}'),
  'SupplicationTree must render sub-prayer count'
);
assert.ok(
  !treeSource.includes('bg-blue-500/15'),
  'SupplicationTree sub-prayer badge must NOT use bright blue background'
);
assert.ok(
  !treeSource.includes('text-blue-300'),
  'SupplicationTree sub-prayer badge must NOT use bright blue text'
);
assert.ok(
  treeSource.includes('bg-neutral-800 text-neutral-400 border border-neutral-700/50'),
  'SupplicationTree sub-prayer badge must use greyed-out neutral styling'
);
console.log(`  ${GREEN}✓${RESET} SupplicationTree sub-prayer badge is styled with neutral grey classes`);

// Test 2: CategoryCardsView has greyed out sub-prayer badge
console.log('\nTest 2: CategoryCardsView sub-prayer badge is greyed out');
assert.ok(
  catSource.includes('{updates.length} {updates.length === 1 ? \'sub-prayer\' : \'sub-prayers\'}'),
  'CategoryCardsView must render sub-prayer count'
);
assert.ok(
  !catSource.includes('bg-blue-500/15 text-blue-300'),
  'CategoryCardsView sub-prayer badge must NOT use bright blue styling'
);
assert.ok(
  catSource.includes('bg-neutral-800 text-neutral-400 border border-neutral-700/50'),
  'CategoryCardsView sub-prayer badge must use greyed-out neutral styling'
);
console.log(`  ${GREEN}✓${RESET} CategoryCardsView sub-prayer badge is styled with neutral grey classes`);

// Test 3: "Prayed X times" is removed from all topics and cards in SupplicationTree
console.log('\nTest 3: "Prayed X times" is removed from SupplicationTree');
assert.ok(
  !treeSource.includes('Prayed '),
  'SupplicationTree must NOT contain "Prayed " anywhere on cards or topics'
);
console.log(`  ${GREEN}✓${RESET} "Prayed X times" completely removed from all cards and topics in SupplicationTree`);

// Test 4: "Prayed X times" is removed from all topics and cards in CategoryCardsView
console.log('\nTest 4: "Prayed X times" is removed from CategoryCardsView');
assert.ok(
  !catSource.includes('Prayed '),
  'CategoryCardsView must NOT contain "Prayed " anywhere on cards or topics'
);
console.log(`  ${GREEN}✓${RESET} "Prayed X times" completely removed from all cards and topics in CategoryCardsView`);

console.log(`\n${BOLD}${GREEN}All 4/4 Sub-Prayer Badge & Prayed Count Tests Passed (100%)!${RESET}\n`);

