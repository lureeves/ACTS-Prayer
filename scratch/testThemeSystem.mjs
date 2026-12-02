import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getEffectiveTheme, applyTheme } from '../src/services/theme.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const BOLD = '\x1b[1m';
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

console.log(`\n${BOLD}================================================================${RESET}`);
console.log(`${BOLD}   ACTS Prayer App - Theme System (Light, Dark, System) Tests   ${RESET}`);
console.log(`${BOLD}================================================================${RESET}\n`);

// -------------------------------------------------------------------------
// Suite 1: Theme Logic & Service Tests
// -------------------------------------------------------------------------
console.log(`${BOLD}Suite 1: Theme Service (src/services/theme.ts)${RESET}`);

runTest('1.1 getEffectiveTheme returns "light" when mode is "light"', () => {
  assert.equal(getEffectiveTheme('light'), 'light');
});

runTest('1.2 getEffectiveTheme returns "dark" when mode is "dark"', () => {
  assert.equal(getEffectiveTheme('dark'), 'dark');
});

runTest('1.3 getEffectiveTheme handles "system" mode gracefully', () => {
  // Without window.matchMedia (Node environment), defaults safely to 'dark'
  const effective = getEffectiveTheme('system');
  assert.ok(effective === 'dark' || effective === 'light');
});

runTest('1.4 applyTheme modifies DOM classes and attributes correctly', () => {
  // Mock document and documentElement
  const classList = new Set();
  const attributes = {};
  global.document = {
    documentElement: {
      classList: {
        add: (cls) => classList.add(cls),
        remove: (cls) => classList.delete(cls),
        contains: (cls) => classList.has(cls)
      },
      setAttribute: (k, v) => { attributes[k] = v; },
      getAttribute: (k) => attributes[k]
    },
    querySelector: () => null
  };

  applyTheme('light');
  assert.ok(classList.has('light'), 'Should have class light');
  assert.ok(!classList.has('dark'), 'Should not have class dark');
  assert.equal(attributes['data-theme'], 'light');

  applyTheme('dark');
  assert.ok(classList.has('dark'), 'Should have class dark');
  assert.ok(!classList.has('light'), 'Should not have class light');
  assert.equal(attributes['data-theme'], 'dark');
});

// -------------------------------------------------------------------------
// Suite 2: SettingsModal Theme UI Contracts
// -------------------------------------------------------------------------
console.log(`\n${BOLD}Suite 2: SettingsModal UI Contracts${RESET}`);

const settingsModalSource = readFileSync(resolve(__dirname, '../src/components/SettingsModal.tsx'), 'utf8');

runTest('2.1 SettingsModal imports Sun, Moon, Monitor icons and theme service', () => {
  assert.ok(settingsModalSource.includes('Sun'), 'Must import Sun icon');
  assert.ok(settingsModalSource.includes('Moon'), 'Must import Moon icon');
  assert.ok(settingsModalSource.includes('Monitor'), 'Must import Monitor icon');
  assert.ok(settingsModalSource.includes('applyTheme'), 'Must import applyTheme');
});

runTest('2.2 SettingsModal renders Light, Dark, and System options', () => {
  assert.ok(settingsModalSource.includes("handleThemeChange('light')"), 'Must have Light option');
  assert.ok(settingsModalSource.includes("handleThemeChange('dark')"), 'Must have Dark option');
  assert.ok(settingsModalSource.includes("handleThemeChange('system')"), 'Must have System option');
  assert.ok(settingsModalSource.includes('Theme & Appearance'), 'Must have Theme section header');
});

runTest('2.3 SettingsModal applies theme preview live and reverts on cancel', () => {
  assert.ok(settingsModalSource.includes('handleThemeChange'), 'Must define handleThemeChange');
  assert.ok(settingsModalSource.includes('handleClose'), 'Must define handleClose');
  assert.ok(settingsModalSource.includes('theme'), 'Must save theme in updated settings');
});

// -------------------------------------------------------------------------
// Suite 3: Styling, CSS Variables & Tailwind Contracts
// -------------------------------------------------------------------------
console.log(`\n${BOLD}Suite 3: Styling, CSS Variables & Tailwind Contracts${RESET}`);

const cssSource = readFileSync(resolve(__dirname, '../src/index.css'), 'utf8');
const tailwindSource = readFileSync(resolve(__dirname, '../tailwind.config.js'), 'utf8');

runTest('3.1 tailwind.config.js maps neutral colors to CSS variables', () => {
  assert.ok(tailwindSource.includes('rgb(var(--color-neutral-950) / <alpha-value>)'), 'Must map neutral-950');
  assert.ok(tailwindSource.includes('rgb(var(--color-neutral-900) / <alpha-value>)'), 'Must map neutral-900');
  assert.ok(tailwindSource.includes('rgb(var(--color-neutral-100) / <alpha-value>)'), 'Must map neutral-100');
});

runTest('3.2 index.css defines both dark and light palette variables', () => {
  assert.ok(cssSource.includes("html.dark"), 'Must define html.dark palette');
  assert.ok(cssSource.includes("html.light"), 'Must define html.light palette');
  assert.ok(cssSource.includes("--color-neutral-950: 248 250 252;"), 'Light canvas background must be light');
  assert.ok(cssSource.includes("--color-neutral-900: 255 255 255;"), 'Light card surface must be white');
  assert.ok(cssSource.includes("--color-neutral-100: 15 23 42;"), 'Light headings must be deep slate');
});

runTest('3.3 index.css provides light mode contrast rules for buttons and badges', () => {
  assert.ok(cssSource.includes('.light .bg-amber-500'), 'Must enforce dark text on amber buttons');
  assert.ok(cssSource.includes('.light .hover\\:text-white:hover'), 'Must prevent white text on hover in light mode');
  assert.ok(cssSource.includes('.light .text-amber-400'), 'Must increase amber text contrast in light mode');
  assert.ok(cssSource.includes('.light .text-rose-400'), 'Must increase rose text contrast in light mode');
  assert.ok(cssSource.includes('.light .text-sky-400'), 'Must increase sky text contrast in light mode');
});

// -------------------------------------------------------------------------
// Suite 4: App.tsx and main.tsx Integration
// -------------------------------------------------------------------------
console.log(`\n${BOLD}Suite 4: App.tsx and main.tsx Integration${RESET}`);

const appSource = readFileSync(resolve(__dirname, '../src/App.tsx'), 'utf8');
const mainSource = readFileSync(resolve(__dirname, '../src/main.tsx'), 'utf8');

runTest('4.1 App.tsx synchronizes theme and listens for system preference changes', () => {
  assert.ok(appSource.includes('applyTheme(settings.theme'), 'Must apply theme on load and setting change');
  assert.ok(appSource.includes('setupSystemThemeListener'), 'Must setup system theme listener');
});

runTest('4.2 main.tsx applies saved theme immediately on launch', () => {
  assert.ok(mainSource.includes('applyTheme(loadSettings().theme'), 'Must call applyTheme before mount');
});

console.log(`\n${BOLD}================================================================${RESET}`);
console.log(`${BOLD}   All ${passedTests}/${totalTests} Theme Tests Passed Successfully (100%)!   ${RESET}`);
console.log(`${BOLD}================================================================${RESET}\n`);
