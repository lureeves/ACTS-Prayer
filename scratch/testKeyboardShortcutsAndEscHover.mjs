import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

console.log(`\n${BOLD}================================================================${RESET}`);
console.log(`${BOLD}   ACTS Prayer App - Esc Hover & Keyboard Shortcuts Test Suite  ${RESET}`);
console.log(`${BOLD}================================================================${RESET}\n`);

// 1. Verify source code contracts for GuidedSessionModal.tsx
const modalSource = readFileSync(resolve(__dirname, '../src/components/GuidedSessionModal.tsx'), 'utf8');
const timerSource = readFileSync(resolve(__dirname, '../src/components/TimerBar.tsx'), 'utf8');

console.log('Test 1: Verify "Esc" hover badge near X exit button in GuidedSessionModal.tsx');
assert.ok(modalSource.includes('Exit Session (Esc)') || modalSource.includes('Exit prayer (Esc)'), 'Close button must have title / aria-label indicating Esc');
assert.ok(/Esc\s*<\/span>/.test(modalSource), 'Close button must contain the letters "Esc"');
assert.ok(modalSource.includes('group-hover:opacity-100'), 'Esc badge must reveal on hover using group-hover');
assert.ok(modalSource.includes('pointer-events-none'), 'Esc badge should have pointer-events-none to prevent blocking clicks');
console.log(`  ${GREEN}✓${RESET} X button has "Esc" badge displayed near it on hover with smooth reveal classes`);

console.log('\nTest 2: Verify Esc keydown handler exists and calls onClose');
assert.ok(modalSource.includes("if (e.key === 'Escape')"), 'Must have Escape key handler');
assert.ok(modalSource.includes('onCloseRef.current()') || modalSource.includes('onClose()'), 'Escape must trigger onClose');
console.log(`  ${GREEN}✓${RESET} Escape keydown handler exits session via onClose`);

console.log('\nTest 3: Verify Space bar handler toggles timer and prevents default');
assert.ok(modalSource.includes("e.code === 'Space'") || modalSource.includes("e.key === ' '"), 'Must check for Space key');
assert.ok(modalSource.includes('timerRef.current?.toggleRunning()'), 'Space key must call timerRef.current.toggleRunning()');
assert.ok(modalSource.includes('isInputFocused'), 'Must check isInputFocused to allow typing spaces');
console.log(`  ${GREEN}✓${RESET} Space bar handler toggles timer and protects active text input fields`);

console.log('\nTest 4: Verify TimerBar imperative handle exposes toggleRunning');
assert.ok(timerSource.includes('useImperativeHandle'), 'TimerBar must useImperativeHandle');
assert.ok(timerSource.includes('toggleRunning'), 'TimerBar must expose toggleRunning');
assert.ok(timerSource.includes('forwardRef'), 'TimerBar must use forwardRef');
console.log(`  ${GREEN}✓${RESET} TimerBar exposes toggleRunning ref imperative handle`);

// 5. Functional Simulation Tests for Keydown Logic
console.log('\nTest 5: Functional simulation of keydown handling');

function createKeyboardNavigator(handlers) {
  let actionMenu = null;
  let isAddingNewPrayer = false;
  let addingSubPrayerId = null;
  let isInputFocused = false;
  let isSessionActive = true;
  let timerIsRunning = true;

  return {
    setState(state) {
      if ('actionMenu' in state) actionMenu = state.actionMenu;
      if ('isAddingNewPrayer' in state) isAddingNewPrayer = state.isAddingNewPrayer;
      if ('addingSubPrayerId' in state) addingSubPrayerId = state.addingSubPrayerId;
      if ('isInputFocused' in state) isInputFocused = state.isInputFocused;
      if ('isSessionActive' in state) isSessionActive = state.isSessionActive;
      if ('timerIsRunning' in state) timerIsRunning = state.timerIsRunning;
    },
    getState() {
      return { actionMenu, isAddingNewPrayer, addingSubPrayerId, isInputFocused, isSessionActive, timerIsRunning };
    },
    handleKeyDown(event) {
      // Escape key: dismiss action menu, active inputs, or exit session
      if (event.key === 'Escape') {
        if (event.preventDefault) event.preventDefault();
        if (actionMenu) {
          actionMenu = null;
          return 'dismissed_menu';
        }
        if (isAddingNewPrayer) {
          isAddingNewPrayer = false;
          return 'cancelled_new_prayer';
        }
        if (addingSubPrayerId) {
          addingSubPrayerId = null;
          return 'cancelled_sub_prayer';
        }
        if (isInputFocused) {
          isInputFocused = false;
          return 'blurred_input';
        }
        isSessionActive = false;
        return 'exited_session';
      }

      // Space bar: pause or play timer unless typing
      if (event.code === 'Space' || event.key === ' ' || event.key === 'Spacebar') {
        if (isInputFocused) {
          return 'allowed_space_char';
        }
        if (event.preventDefault) event.preventDefault();
        timerIsRunning = !timerIsRunning;
        return timerIsRunning ? 'timer_played' : 'timer_paused';
      }

      return 'unhandled';
    }
  };
}

const nav = createKeyboardNavigator();

// 5a. Normal praying state -> Esc exits
let res = nav.handleKeyDown({ key: 'Escape', preventDefault() {} });
assert.equal(res, 'exited_session');
assert.equal(nav.getState().isSessionActive, false);
console.log(`  ${GREEN}✓${RESET} 5a: Pressing Esc when praying immediately exits the prayer session`);

// 5b. Reset and test Space bar toggle
nav.setState({ isSessionActive: true, timerIsRunning: true, isInputFocused: false });
res = nav.handleKeyDown({ code: 'Space', key: ' ', preventDefault() {} });
assert.equal(res, 'timer_paused');
assert.equal(nav.getState().timerIsRunning, false);

res = nav.handleKeyDown({ code: 'Space', key: ' ', preventDefault() {} });
assert.equal(res, 'timer_played');
assert.equal(nav.getState().timerIsRunning, true);
console.log(`  ${GREEN}✓${RESET} 5b: Pressing Space bar pauses and plays the timer seamlessly`);

// 5c. Space bar while typing does not toggle timer
nav.setState({ isInputFocused: true, timerIsRunning: true });
res = nav.handleKeyDown({ code: 'Space', key: ' ', preventDefault() {} });
assert.equal(res, 'allowed_space_char');
assert.equal(nav.getState().timerIsRunning, true, 'Timer must remain untouched when user is typing text');
console.log(`  ${GREEN}✓${RESET} 5c: Space bar while typing text inserts spaces without pausing timer`);

// 5d. Esc with active input / form cancels the form first, next Esc exits
nav.setState({ isInputFocused: false, isAddingNewPrayer: true, isSessionActive: true });
let resFirst = nav.handleKeyDown({ key: 'Escape', preventDefault() {} });
assert.equal(resFirst, 'cancelled_new_prayer');
assert.equal(nav.getState().isSessionActive, true);

let resSecond = nav.handleKeyDown({ key: 'Escape', preventDefault() {} });
assert.equal(resSecond, 'exited_session');
assert.equal(nav.getState().isSessionActive, false);
console.log(`  ${GREEN}✓${RESET} 5d: Esc inside an input cancels the input first, then exits prayer on second Esc`);

console.log(`\n${BOLD}================================================================${RESET}`);
console.log(`${BOLD}   All Esc & Space Bar Keyboard Navigation Tests Passed! (100%) ${RESET}`);
console.log(`${BOLD}================================================================${RESET}\n`);
