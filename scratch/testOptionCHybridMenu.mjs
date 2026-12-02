import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const guidedModalPath = resolve(__dirname, '../src/components/GuidedSessionModal.tsx');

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

console.log('\n======================================================');
console.log('   ACTS Prayer App - Option C (Hybrid Menu) Tests     ');
console.log('======================================================\n');

const modalSource = readFileSync(guidedModalPath, 'utf8');

runTest('1. Card containers have onContextMenu right-click handlers attached', () => {
  // Tree outer group container has onContextMenu for person/group
  assert.ok(
    modalSource.includes('onContextMenu={(e) => openContextMenu(e, group.rootCard || group.cards[0], true, groupIdentifier)}'),
    'Outer tree card container should have onContextMenu for the root card / person'
  );

  // Sub-prayer cards have onContextMenu with isRootCard = false
  assert.ok(
    modalSource.includes('onContextMenu={(e) => openContextMenu(e, card, false, groupIdentifier)}'),
    'Tree subcard container should have onContextMenu for the sub-prayer card'
  );

  // Standalone cards have onContextMenu with isRootCard = true
  assert.ok(
    modalSource.includes('onContextMenu={(e) => openContextMenu(e, card, true, standaloneId)}'),
    'Standalone card container should have onContextMenu for standalone prayer card'
  );
});

runTest('2. Subtle 3-dot trigger buttons are rendered on all card types', () => {
  // Tree person node has subtle 3-dot trigger
  assert.ok(
    modalSource.includes('openActionMenu(e, group.rootCard || group.cards[0], true, groupIdentifier)'),
    'Person node must render openActionMenu 3-dot trigger'
  );

  // Sub-prayer card has subtle 3-dot trigger
  assert.ok(
    modalSource.includes('openActionMenu(e, card, false, groupIdentifier)'),
    'Sub-prayer card must render openActionMenu 3-dot trigger'
  );

  // Standalone card has subtle 3-dot trigger
  assert.ok(
    modalSource.includes('openActionMenu(e, card, true, standaloneId)'),
    'Standalone card must render openActionMenu 3-dot trigger'
  );

  // Subtle styling is applied (opacity-40 at rest, group-hover brightening, hover full)
  assert.ok(
    modalSource.includes('opacity-40 group-hover:opacity-80 hover:!opacity-100'),
    '3-dot trigger should use subtle opacity classes'
  );
});

runTest('3. openContextMenu protects active text editing (input/textarea)', () => {
  assert.ok(
    modalSource.includes("target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable"),
    'openContextMenu must allow standard browser cut/copy/paste inside textareas and inputs'
  );
});

runTest('4. openActionMenu toggles closed if clicked on same card trigger', () => {
  assert.ok(
    modalSource.includes('actionMenu.card.createdDate === card.createdDate && actionMenu.isRootCard === isRootCard'),
    'openActionMenu should toggle menu closed if already open for this card'
  );
});

runTest('5. Floating action menu contains stage-aware actions and clean dismiss handlers', () => {
  // Add Sub-prayer option for Supplication
  assert.ok(
    modalSource.includes("currentStage === 'Supplication'") && modalSource.includes('Add Sub-prayer'),
    'Action menu should offer Add Sub-prayer in Supplication'
  );
  assert.ok(
    modalSource.includes('Add Sub-prayer'),
    'Action menu button label should include Add Sub-prayer'
  );

  // Archive option adapts to stage and card type
  assert.ok(
    modalSource.includes("currentStage === 'Adoration'"),
    'Archive option checks for Adoration'
  );
  assert.ok(
    modalSource.includes('Archive Verse'),
    'Archive option includes Archive Verse for Adoration'
  );
  assert.ok(
    modalSource.includes('Archive Request'),
    'Archive option includes Archive Request for root cards and threads'
  );
  assert.ok(
    modalSource.includes('Archive Sub-Request'),
    'Archive option includes Archive Sub-Request for subcards'
  );
  assert.ok(
    !modalSource.match(/ref=\{actionMenuRef\}[\s\S]*?<\/div>\s*\);\s*\}\)\(\)/)?.[0].includes('Archive Topic'),
    'Card and subcard action menu must NOT include Archive Topic'
  );

  // Window dismiss listeners: click, contextmenu, scroll
  assert.ok(
    modalSource.includes("window.addEventListener('click', handleGlobalClick)"),
    'Window should listen for click to dismiss'
  );
  assert.ok(
    modalSource.includes("window.addEventListener('contextmenu', handleGlobalContextMenu)"),
    'Window should listen for contextmenu to dismiss'
  );
  assert.ok(
    modalSource.includes("window.addEventListener('scroll', handleScroll, true)"),
    'Window should listen for scroll to dismiss'
  );

  // Escape key closes actionMenu first
  assert.ok(
    modalSource.includes("if (actionMenu) {\n          setActionMenu(null);\n          return;\n        }"),
    'Escape key must close action menu first'
  );
});

console.log(`\n${GREEN}All ${passedTests}/${totalTests} Option C Tests Passed! (100%)${RESET}\n`);
