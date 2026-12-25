import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, it } from 'vitest';
import { labelNeedsRole } from '../eslint.config.js';

RuleTester.describe = describe;
RuleTester.it = it;
const tester = new RuleTester({ languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } } });

tester.run('label-needs-role', labelNeedsRole, {
  valid: [
    'const a = <span role="img" aria-label="3 day streak">3</span>;',
    'const a = <section aria-label="Today">x</section>;',
    'const a = <Chip aria-label="G">G</Chip>;',
  ],
  invalid: [
    { code: 'const a = <span aria-label="3 day streak">3</span>;', errors: 1 },
    { code: 'const a = <div {...rest} aria-labelledby="t">x</div>;', errors: 1 },
  ],
});
