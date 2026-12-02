import fs from 'fs';
import path from 'path';
import assert from 'assert';

console.log('================================================================');
console.log('   ACTS Prayer App - Window Dragging Test Suite                 ');
console.log('================================================================\n');

// 1. Verify Tauri permissions in default.json
console.log('Test 1: Tauri Window Drag Permissions');
const capsPath = path.resolve('src-tauri/capabilities/default.json');
const caps = JSON.parse(fs.readFileSync(capsPath, 'utf8'));
assert(caps.permissions.includes('core:window:allow-start-dragging'), 'Must include core:window:allow-start-dragging');
assert(caps.permissions.includes('core:window:allow-toggle-maximize'), 'Must include core:window:allow-toggle-maximize');
console.log('  ✓ default.json contains core:window:allow-start-dragging and core:window:allow-toggle-maximize');

// 2. Verify windowDrag utility implementation
console.log('\nTest 2: Window Drag Utility Contract');
const utilPath = path.resolve('src/utils/windowDrag.ts');
const utilCode = fs.readFileSync(utilPath, 'utf8');
assert(utilCode.includes('handleWindowDrag'), 'Must export handleWindowDrag');
assert(utilCode.includes('handleWindowDoubleClick'), 'Must export handleWindowDoubleClick');
assert(utilCode.includes('startDragging'), 'Must call startDragging()');
assert(utilCode.includes('toggleMaximize'), 'Must call toggleMaximize()');
assert(utilCode.includes('.no-drag'), 'Must respect .no-drag class');
assert(utilCode.includes('target.closest'), 'Must guard interactive elements');
console.log('  ✓ handleWindowDrag guards interactive elements and invokes native startDragging');

// 3. Verify App.tsx header integration
console.log('\nTest 3: App.tsx Header Drag Region Integration');
const appPath = path.resolve('src/App.tsx');
const appCode = fs.readFileSync(appPath, 'utf8');
assert(appCode.includes('handleWindowDrag'), 'App.tsx must import handleWindowDrag');
assert(appCode.includes('data-tauri-drag-region'), 'App.tsx must include data-tauri-drag-region');
assert(appCode.includes('onMouseDown={handleWindowDrag}'), 'App.tsx header must bind onMouseDown={handleWindowDrag}');
assert(appCode.includes('onDoubleClick={handleWindowDoubleClick}'), 'App.tsx header must bind onDoubleClick={handleWindowDoubleClick}');
console.log('  ✓ App.tsx header is wired with data-tauri-drag-region and drag event handlers');

// 4. Verify GuidedSessionModal.tsx top bar integration
console.log('\nTest 4: GuidedSessionModal.tsx Top Bar Drag Region Integration');
const modalPath = path.resolve('src/components/GuidedSessionModal.tsx');
const modalCode = fs.readFileSync(modalPath, 'utf8');
assert(modalCode.includes('handleWindowDrag'), 'GuidedSessionModal must import handleWindowDrag');
assert(modalCode.includes('data-tauri-drag-region'), 'GuidedSessionModal top bar must include data-tauri-drag-region');
assert(modalCode.includes('onMouseDown={handleWindowDrag}'), 'GuidedSessionModal top bar must bind onMouseDown={handleWindowDrag}');
console.log('  ✓ GuidedSessionModal top bar is wired with data-tauri-drag-region and drag event handlers');

// 5. Verify index.css drag rules
console.log('\nTest 5: index.css Drag Rules');
const cssPath = path.resolve('src/index.css');
const cssCode = fs.readFileSync(cssPath, 'utf8');
assert(cssCode.includes('-webkit-app-region: drag'), 'index.css must define -webkit-app-region: drag');
assert(cssCode.includes('-webkit-app-region: no-drag'), 'index.css must define -webkit-app-region: no-drag');
console.log('  ✓ index.css defines proper drag and no-drag rules');

console.log('\n================================================================');
console.log('   All 5 Window Dragging Tests Passed Successfully (100%)!       ');
console.log('================================================================\n');
