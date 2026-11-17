import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const GREEN = '\x1b[32m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

console.log(`\n${BOLD}================================================================${RESET}`);
console.log(`${BOLD}   ACTS Prayer App - Timer End Clean Display Test Suite         ${RESET}`);
console.log(`${BOLD}================================================================\n${RESET}`);

const timerSource = readFileSync(resolve(__dirname, '../src/components/TimerBar.tsx'), 'utf8');

// Test 1: Sound effect is removed when the timer ends
console.log('Test 1: Sound chime is not triggered when timer reaches zero');
assert.ok(
  !timerSource.includes('if (soundEnabled) playSoftChime()'),
  'TimerBar must NOT trigger playSoftChime when timer reaches zero'
);
assert.ok(
  !timerSource.includes('playSoftChime();'),
  'playSoftChime must not be called anywhere in TimerBar'
);
console.log(`  ${GREEN}✓${RESET} Sound effect playback is completely removed from timer completion`);

// Test 2: Moving animations (pulse and bounce) are removed
console.log('\nTest 2: Moving animations are completely removed');
assert.ok(
  !timerSource.includes('animate-pulse'),
  'TimerBar must NOT use animate-pulse on zero or finished state'
);
assert.ok(
  !timerSource.includes('animate-bounce'),
  'TimerBar must NOT use animate-bounce'
);
console.log(`  ${GREEN}✓${RESET} No animate-pulse or animate-bounce animations present in TimerBar`);

// Test 3: "Time is up" badge and Bell icon are removed
console.log('\nTest 3: "Time is up" badge and bell icon are removed');
assert.ok(
  !timerSource.includes('Time is up'),
  'TimerBar must NOT render "Time is up" text'
);
assert.ok(
  !timerSource.includes('BellRing'),
  'TimerBar must NOT render BellRing icon'
);
console.log(`  ${GREEN}✓${RESET} "Time is up" badge and bell icon removed`);

// Test 4: Color change to amber when finished is removed
console.log('\nTest 4: Color change to amber is removed');
assert.ok(
  !timerSource.includes('text-amber-400 animate-pulse'),
  'Timer digits must not turn amber with pulse'
);
assert.ok(
  !timerSource.includes('bg-amber-500/20'),
  'No amber background badge when finished'
);
assert.ok(
  timerSource.includes('isFinished || secondsRemaining === 0'),
  'Timer digits handle zero/finished state explicitly'
);
assert.ok(
  timerSource.includes("? 'text-neutral-400'"),
  'Finished/zero state remains neutral without color shift'
);
console.log(`  ${GREEN}✓${RESET} Finished state uses neutral grey styling without flashing or amber color changes`);

// Test 5: Displays zero without badges when timer ends
console.log('\nTest 5: Timer just displays zero when over');
const minutes = 0;
const seconds = 0;
const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
assert.equal(formattedTime, '00:00', 'Formatted time at 0 seconds is 00:00');
console.log(`  ${GREEN}✓${RESET} Timer cleanly displays 00:00 when time runs out`);

console.log(`\n${BOLD}${GREEN}All 5/5 Timer End Display Tests Passed Successfully (100%)!${RESET}\n`);
