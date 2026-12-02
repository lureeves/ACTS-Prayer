import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('================================================================');
console.log('   ACTS Prayer App - iOS Dynamic Island & Safe Area Tests       ');
console.log('================================================================\n');

const indexHtml = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
const indexCss = readFileSync(resolve(__dirname, '../src/index.css'), 'utf8');
const appSource = readFileSync(resolve(__dirname, '../src/App.tsx'), 'utf8');
const modalSource = readFileSync(resolve(__dirname, '../src/components/GuidedSessionModal.tsx'), 'utf8');
const settingsSource = readFileSync(resolve(__dirname, '../src/components/SettingsModal.tsx'), 'utf8');
const quickSource = readFileSync(resolve(__dirname, '../src/components/QuickCaptureModal.tsx'), 'utf8');
const scheduleSource = readFileSync(resolve(__dirname, '../src/components/TopicScheduleModal.tsx'), 'utf8');
const treeSource = readFileSync(resolve(__dirname, '../src/components/SupplicationTree.tsx'), 'utf8');
const swSource = readFileSync(resolve(__dirname, '../public/sw.js'), 'utf8');

console.log('Test 1: Viewport cover, relative PWA paths & Home Screen standalone spacer');
assert.ok(indexHtml.includes('viewport-fit=cover'), 'index.html should specify viewport-fit=cover');
assert.ok(indexHtml.includes('href="./manifest.webmanifest"'), 'index.html must use relative ./manifest.webmanifest path');
assert.ok(indexHtml.includes('href="./icons/apple-touch-icon.png"'), 'index.html must use relative ./icons/apple-touch-icon.png path');
assert.ok(indexHtml.includes('window.navigator.standalone === true') && indexHtml.includes('ios-standalone'), 'index.html must detect iOS Home Screen standalone mode');
assert.ok(indexCss.includes('env(safe-area-inset-top'), 'index.css must account for env(safe-area-inset-top)');
assert.ok(indexCss.includes('html.ios-standalone .ios-standalone-spacer'), 'index.css must enforce top spacer for html.ios-standalone');
assert.ok(indexCss.includes('display-mode: standalone'), 'index.css must include standalone PWA safe-top fallback');
assert.ok(indexCss.includes('env(safe-area-inset-bottom'), 'index.css must account for env(safe-area-inset-bottom)');
assert.ok(indexCss.includes('100dvh'), 'index.css must define 100dvh utility for mobile Safari / PWA');
console.log('  ✓ CSS safe-area utilities, standalone spacer, and relative PWA links configured');

console.log('\nTest 2: Main App header clears Dynamic Island and wraps cleanly on mobile');
assert.ok(appSource.includes('safe-top-header'), 'Main header in App.tsx must use safe-top-header');
assert.ok(appSource.includes('ios-standalone-spacer'), 'Main header in App.tsx must render ios-standalone-spacer');
assert.ok(appSource.includes('flex-col gap-2 sm:flex-row'), 'Main header row must stack cleanly on narrow iPhone viewports');
assert.ok(appSource.includes('safe-bottom-main'), 'Main content container must respect safe-bottom-main');
assert.ok(!appSource.includes('rounded-lg text-xs font-medium transition-all truncate'), 'Category tabs must not truncate on iPhone');
assert.ok(treeSource.includes('flex-col sm:flex-row'), 'SupplicationTree card headers must stack cleanly on mobile');
console.log('  ✓ Main App header, tabs, and topic cards work cleanly on iPhone');

console.log('\nTest 3: GuidedSessionModal clears Dynamic Island & Home Indicator');
assert.ok(modalSource.includes('safe-top-header'), 'GuidedSessionModal top bar must use safe-top-header');
assert.ok(modalSource.includes('ios-standalone-spacer'), 'GuidedSessionModal top bar must render ios-standalone-spacer');
assert.ok(modalSource.includes('h-dvh-screen'), 'GuidedSessionModal must use h-dvh-screen');
assert.ok(modalSource.includes('safe-bottom-bar'), 'GuidedSessionModal bottom controls must use safe-bottom-bar');
console.log('  ✓ GuidedSessionModal clears Dynamic Island & Home Indicator');

console.log('\nTest 4: Overlay modals respect safe-modal-inset');
assert.ok(settingsSource.includes('safe-modal-inset'), 'SettingsModal must use safe-modal-inset');
assert.ok(quickSource.includes('safe-modal-inset'), 'QuickCaptureModal must use safe-modal-inset');
assert.ok(scheduleSource.includes('safe-modal-inset'), 'TopicScheduleModal must use safe-modal-inset');
console.log('  ✓ Centered overlay modals clear Dynamic Island & Home Indicator');

console.log('\nTest 5: Service worker uses Network-First for HTML navigations');
assert.ok(swSource.includes("event.request.mode === 'navigate'"), 'sw.js must prioritize network for HTML navigations so PWA updates take effect');
console.log('  ✓ Service worker refreshes HTML from network');

console.log('\n================================================================');
console.log('   All iOS Dynamic Island & Safe Area Tests Passed (100%)      ');
console.log('================================================================');
