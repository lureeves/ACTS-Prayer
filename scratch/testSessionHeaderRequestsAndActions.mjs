import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { getSubjectPrayerUnits } from '../src/services/scheduler.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('================================================================');
console.log('   ACTS Prayer App - Session Header Requests & Actions Test     ');
console.log('================================================================\n');

// 1. Math / Unit Counting Verification: 11 total requests with 4 sub-cards (15 total cards)
console.log('Test 1: Verification of 11 requests with 4 sub-cards');

const mockCards = [
  // 9 standalone cards
  { text: 'Micah', createdDate: '2026-01-01T00:00:00Z', archived: false },
  { text: 'TOB', createdDate: '2026-01-01T00:01:00Z', archived: false },
  { text: 'Brony', createdDate: '2026-01-01T00:02:00Z', archived: false },
  { text: 'Hudson', createdDate: '2026-01-01T00:03:00Z', archived: false },
  { text: 'Landen', createdDate: '2026-01-01T00:04:00Z', archived: false },
  { text: 'Jordan', createdDate: '2026-01-01T00:05:00Z', archived: false },
  { text: 'Country Peace', createdDate: '2026-01-01T00:06:00Z', archived: false },
  { text: 'State officials', createdDate: '2026-01-01T00:07:00Z', archived: false },
  { text: 'Family', createdDate: '2026-01-01T00:08:00Z', archived: false },

  // Thread 1: Thiggy (root + 2 sub-cards = 3 cards, 1 unit, 2 sub-cards)
  { text: 'Thiggy', stackGroup: 'group-thiggy', createdDate: '2026-01-01T00:09:00Z', archived: false },
  { text: 'Prayer for focus', stackGroup: 'group-thiggy', createdDate: '2026-01-01T00:10:00Z', archived: false },
  { text: 'Deeper love for God', stackGroup: 'group-thiggy', createdDate: '2026-01-01T00:11:00Z', archived: false },

  // Thread 2: Caleb (root + 2 sub-cards = 3 cards, 1 unit, 2 sub-cards)
  { text: 'Caleb', stackGroup: 'group-caleb', createdDate: '2026-01-01T00:12:00Z', archived: false },
  { text: 'Godly friends', stackGroup: 'group-caleb', createdDate: '2026-01-01T00:13:00Z', archived: false },
  { text: 'Remove depression', stackGroup: 'group-caleb', createdDate: '2026-01-01T00:14:00Z', archived: false }
];

assert.equal(mockCards.length, 15, 'Total raw cards should be 15');
const prayerUnits = getSubjectPrayerUnits(mockCards);
assert.equal(prayerUnits.length, 11, 'Total prayer units (requests) must be 11');
console.log(`  ✓ 15 total cards correctly grouped into ${prayerUnits.length} requests (11 units)`);

// 2. GuidedSessionModal source inspections
console.log('\nTest 2: GuidedSessionModal code contract checks');
const modalSource = readFileSync(resolve(__dirname, '../src/components/GuidedSessionModal.tsx'), 'utf8');

// Check import of getSubjectPrayerUnits
assert.ok(modalSource.includes('getSubjectPrayerUnits'), 'GuidedSessionModal should import getSubjectPrayerUnits');

// Check header badge formatting
assert.ok(modalSource.includes('topicRequestsCount === 1 ? \'request\' : \'requests\''), 'Header badge should say "request" / "requests"');
assert.ok(!modalSource.includes('activeItem.cards.length === 1 ? \'card\' : \'cards\''), 'Header badge should no longer say "card" / "cards"');
console.log('  ✓ Header badge uses requests count and "requests" label');

// Check that plus beside person\'s name is removed
const rootTitleBlockMatch = modalSource.match(/InlineEditableText[\s\S]*?value=\{group\.rootTitle\}[\s\S]*?<MoreHorizontal/);
assert.ok(rootTitleBlockMatch, 'Should find rootTitle and openActionMenu section');
assert.ok(!rootTitleBlockMatch[0].includes('title="Add sub-prayer for this person"'), 'Plus button by person\'s name must be removed');
assert.ok(rootTitleBlockMatch[0].includes('openActionMenu'), 'Ellipsis button with openActionMenu by person\'s name remains accessible');
console.log('  ✓ Plus by person\'s name is removed; ellipsis button is retained');

// Check action menu still has Add Sub-prayer
assert.ok(modalSource.includes('<span>Add Sub-prayer</span>'), 'Action menu provides "Add Sub-prayer" via ellipsis');
console.log('  ✓ Add Sub-prayer accessible via ellipsis menu');

// Check Archive Topic button removed while praying
assert.ok(!modalSource.includes('>Archive Topic<'), 'Archive Topic button must NOT be present in session header while praying');
console.log('  ✓ Archive Topic button is removed while praying');

// Check Action menu labels
assert.ok(modalSource.includes('<span>Archive Request</span>'), 'Multi-thread archive button must say "Archive Request"');
assert.ok(modalSource.includes('<span>Archive Sub-Request</span>'), 'Sub-prayer archive button must say "Archive Sub-Request"');
assert.ok(!modalSource.includes('<span>Archive All Requests</span>'), '"Archive All Requests" should no longer exist');
assert.ok(!modalSource.includes('<span>Archive This Request</span>'), '"Archive This Request" should no longer exist');
console.log('  ✓ Action menu labels updated to "Archive Request" and "Archive Sub-Request"');

// Check Pencil icon is disabled during prayer while editing remains
console.log('\nTest 3: Pencil icon hidden during prayer');
const inlineSource = readFileSync(resolve(__dirname, '../src/components/InlineEditableText.tsx'), 'utf8');
assert.ok(inlineSource.includes('showPencil'), 'InlineEditableText supports showPencil prop');
assert.ok(inlineSource.includes('{showPencil && ('), 'Pencil icon guarded by showPencil');
assert.ok(modalSource.includes('showPencil={false}'), 'GuidedSessionModal explicitly disables pencil icon');
console.log('  ✓ Pencil icon removed for requests and sub-requests while praying, editing preserved');

console.log('\n================================================================');
console.log('   All Session Header Requests & Actions Tests Passed (100%)    ');
console.log('================================================================');
