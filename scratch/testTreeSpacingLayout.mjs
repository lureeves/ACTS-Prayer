import fs from 'fs';
import path from 'path';

console.log('================================================================');
console.log('   ACTS Prayer App - Tree Spacing & Proportional Layout Tests   ');
console.log('================================================================\n');

const modalPath = path.resolve('src/components/GuidedSessionModal.tsx');
const modalSource = fs.readFileSync(modalPath, 'utf-8');

const inlinePath = path.resolve('src/components/InlineEditableText.tsx');
const inlineSource = fs.readFileSync(inlinePath, 'utf-8');

// Test 1: Root card title container hugs content with w-fit and comfortable max-width
console.log('Test 1: Root card title container width & wrapping');
if (!modalSource.includes('w-fit') || !modalSource.includes('sm:max-w-[340px]')) {
  console.error('❌ Failed: Root title container does not use w-fit or sm:max-w-[340px]');
  process.exit(1);
}
console.log('  ✓ Root title container uses w-fit and proportional max-width to prevent premature line wrapping');

// Test 2: Connector line and rail spacing are uniform (32px total)
console.log('\nTest 2: Uniform and compact horizontal spacing between title and sub-prayers');
if (!modalSource.includes("totalRows > 1 ? 'w-4' : 'w-8'") && !modalSource.includes('totalRows > 1 ? "w-4" : "w-8"')) {
  console.error('❌ Failed: Connector line width is not proportional (w-4 for multi-row, w-8 for single-row)');
  process.exit(1);
}
if (!modalSource.includes("totalRows > 1 ? 'sm:pl-4' : ''") && !modalSource.includes('totalRows > 1 ? "sm:pl-4" : ""')) {
  console.error('❌ Failed: Sub-prayer container does not use sm:pl-4');
  process.exit(1);
}
if (!modalSource.includes('-left-4') || !modalSource.includes('w-4 h-[1.5px]')) {
  console.error('❌ Failed: Sub-prayer branch lines do not use -left-4 and w-4');
  process.exit(1);
}
console.log('  ✓ Connector spacing is strictly uniform (32px total) across both single and multi-card trees');

// Test 3: Inline sub-prayer input form connects seamlessly
console.log('\nTest 3: Sub-prayer inline input form connection');
if (!modalSource.includes('absolute -left-4 top-1/2 -translate-y-1/2 w-4 h-[1.5px] bg-amber-500/60')) {
  console.error('❌ Failed: Inline input form branch line does not connect to -left-4 rail');
  process.exit(1);
}
console.log('  ✓ Inline input form branch line aligns with -left-4 rail');

// Test 4: InlineEditableText does not allocate hidden width for pencil icon
console.log('\nTest 4: InlineEditableText pencil icon zero-width when hidden');
if (!inlineSource.includes('hidden group-hover/edit:inline')) {
  console.error('❌ Failed: Pencil icon still occupies DOM space when not hovered');
  process.exit(1);
}
console.log('  ✓ Pencil icon is hidden when not hovered (zero phantom width)');

console.log('\n================================================================');
console.log('   All Tree Spacing & Proportional Layout Tests Passed (100%)   ');
console.log('================================================================\n');

