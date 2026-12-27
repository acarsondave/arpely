import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';

// Folder boundaries. Screens are the feature folders under src/; a new screen goes in this list.
const SCREENS = ['today', 'onboard', 'practice', 'songs', 'progress', 'settings', 'tuner'];
const screenImport = (screen) => ({ regex: `(^|/)${screen}/`, message: `src/${screen}/ is a screen; move what you need into src/ui, src/store, src/plan or src/audio.` });
const EAR_ENGINE = { name: 'ear-engine', message: 'Only src/audio/ talks to ear-engine.' };
// Every icon goes through src/ui/icons.ts, so the set has one stroke and one place to swap a glyph.
const OTHER_ICON_SETS = [
  { group: ['@phosphor-icons/*'], message: 'Phosphor is gone: import icons from src/ui/icons.' },
  { group: ['lucide-react', 'react-icons', 'react-icons/*', '@tabler/icons-react', '@heroicons/*'], message: 'Import icons from src/ui/icons; add a missing glyph there.' },
];
const ICONS = [
  ...OTHER_ICON_SETS,
  { group: ['@hugeicons/*'], message: 'Import icons from src/ui/icons, which draws them at the app\'s stroke.' },
];
const GET_USER_MEDIA = { property: 'getUserMedia', message: 'Only src/audio/ opens the microphone, and src/app/camera.ts the camera.' };

// Tokens only (docs/DESIGN.md): colours, sizes over 9px, durations and easing in a string are bugs.
// Values live in src/app/styles.css; a class says `--spacing(6)` or `var(--dur-fast)`, never `24px` or `300ms`.
const RAW_VALUES = [
  [/\[#[0-9a-f]{3,8}\]|^#[0-9a-f]{3,8}$|\b(rgb|hsl|oklch)a?\(/i, 'a raw colour; use a colour token'],
  [/\b\d+(\.\d+)?ms\b|\b\d*\.?\d+s (ease|linear)|cubic-bezier\(/, 'a raw duration or easing; use a motion token'],
  [/\[[^\]]*\d{2,}(\.\d+)?px/, 'a raw size; use --spacing() or a size token'],
  // --label3 is for text only: rings, strokes and hollow marks keep a dimmer grey in dark.
  [/var\(--label3\)|\b(ring|stroke|fill|border|outline|divide)-label3\b(?!-)/, 'label3 drawn as a graphic; use --label3-graphic'],
  [/^(?=[^]*\b(truncate\b|line-clamp-(?!none)))[^]*\bleading-none\b/, 'a clipped line that cuts the bottom off "g" and "y"; use leading-tight'],
];
const tokensOnly = {
  meta: { type: 'problem', schema: [] },
  create(context) {
    const check = (node, text) => {
      for (const [re, what] of RAW_VALUES) if (re.test(text)) context.report({ node, message: `"${text.trim().slice(0, 60)}" holds ${what}.` });
    };
    return {
      Literal: (node) => typeof node.value === 'string' && check(node, node.value),
      TemplateElement: (node) => check(node, node.value.raw),
    };
  },
};

// UI copy (CONTRIBUTING, UI copy): no exclamation marks and no em dashes in anything a player reads.
// Checks strings that land in JSX: text, props, and literals inside `{}` (through ?:, && and ||). Copy
// built in plain TS helpers isn't reached. Class lists are skipped: Tailwind's important flag is `!`.
const COPY = [
  [/!(?![=\w])/, 'an exclamation mark'],
  [/\u2014/, 'an em dash; use a comma, colon or full stop'],
];
const isClass = (attr) => attr?.type === 'JSXAttribute' && /class/i.test(attr.name.name);
/** The JSX spot a string ends up in, or null when it's code (keys, args, comparisons). */
function jsxSlot(node) {
  let n = node.parent;
  while (n && (n.type === 'ConditionalExpression' || n.type === 'LogicalExpression' || n.type === 'TemplateLiteral')) n = n.parent;
  if (n?.type === 'JSXAttribute') return n;
  if (n?.type === 'JSXExpressionContainer') return n.parent;
  return null;
}
export const plainCopy = {
  meta: { type: 'problem', schema: [] },
  create(context) {
    const check = (node, text) => {
      for (const [re, what] of COPY) if (re.test(text)) context.report({ node, message: `"${text.trim().slice(0, 60)}" holds ${what}.` });
    };
    const value = (node, text) => {
      const slot = jsxSlot(node);
      if (slot && !isClass(slot)) check(node, text);
    };
    return {
      JSXText: (node) => check(node, node.value),
      Literal: (node) => typeof node.value === 'string' && value(node, node.value),
      TemplateElement: (node) => value(node.parent, node.value.cooked ?? node.value.raw),
    };
  },
};

// A label on an element with no role isn't allowed by ARIA, and screen readers may skip it. Give the element
// a role that takes a name: img for a drawing read as one thing, group for a set of readable parts.
const NO_ROLE = new Set(['div', 'span', 'p', 'strong', 'em', 'b', 'i', 'small', 'code', 'pre', 'sub', 'sup', 's', 'u', 'q', 'del', 'ins', 'samp', 'data']);
export const labelNeedsRole = {
  meta: { type: 'problem', schema: [] },
  create: (context) => ({
    JSXOpeningElement(node) {
      if (node.name.type !== 'JSXIdentifier' || !NO_ROLE.has(node.name.name)) return;
      const names = node.attributes.map((a) => (a.type === 'JSXAttribute' ? a.name.name : null));
      const label = names.find((n) => n === 'aria-label' || n === 'aria-labelledby');
      if (label && !names.includes('role')) context.report({ node, message: `<${node.name.name}> has ${label} but no role, so screen readers may skip it. Add role="img" or role="group", or use sr-only text.` });
    },
  }),
};

export default defineConfig([
  globalIgnores(['dist', '.verify']),
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.ts'],
    plugins: { arpely: { rules: { 'tokens-only': tokensOnly, 'plain-copy': plainCopy, 'label-needs-role': labelNeedsRole } } },
    rules: { 'arpely/tokens-only': 'error', 'arpely/plain-copy': 'error', 'arpely/label-needs-role': 'error' },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.strict, reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/audio/**'],
    rules: {
      'no-restricted-imports': ['error', { paths: [EAR_ENGINE], patterns: ICONS }],
      'no-restricted-properties': ['error', GET_USER_MEDIA],
    },
  },
  { files: ['src/audio/**/*.{ts,tsx}'], rules: { 'no-restricted-imports': ['error', { patterns: ICONS }] } },
  // The camera has one door too: the film offer's video-only stream.
  { files: ['src/app/camera.ts'], rules: { 'no-restricted-properties': 'off' } },
  { files: ['src/ui/**/*.{ts,tsx}'], rules: { 'no-restricted-imports': ['error', { paths: [EAR_ENGINE], patterns: [...ICONS, ...SCREENS.map(screenImport)] }] } },
  // Shared word for word with Daily Fret, whose types ask for these where this app would write a check.
  { files: ['src/ear/**/*.ts'], rules: { '@typescript-eslint/no-non-null-assertion': 'off' } },
  // The door for icons: icons.ts and the topic files split from it (src/ui/*Icons.ts).
  { files: ['src/ui/icons.ts', 'src/ui/*Icons.ts'], rules: { 'no-restricted-imports': ['error', { paths: [EAR_ENGINE], patterns: [...OTHER_ICON_SETS, ...SCREENS.map(screenImport)] }] } },
  ...SCREENS.map((screen) => ({
    files: [`src/${screen}/**/*.{ts,tsx}`],
    rules: {
      'no-restricted-imports': ['error', { paths: [EAR_ENGINE], patterns: [...ICONS, ...SCREENS.filter((s) => s !== screen).map(screenImport)] }],
    },
  })),
]);
