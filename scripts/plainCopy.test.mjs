import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, it } from 'vitest';
import { plainCopy } from '../eslint.config.js';

RuleTester.describe = describe;
RuleTester.it = it;
const tester = new RuleTester({ languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } } });
const err = [{ message: /exclamation|em dash/ }];

tester.run('plain-copy', plainCopy, {
  valid: [
    'const a = <p className="px-0! shadow-none!">Done.</p>;',
    'const a = <p className={`h-12! ${x}`}>Done.</p>;',
    'const a = <p className={on ? "px-0!" : "px-1"}>Done.</p>;',
    'const a = x !== "y" && <p aria-label="Fine">ok</p>;',
    'const key = "Great!"; const a = <p>{t(key)}</p>;',
  ],
  invalid: [
    { code: 'const a = <p>Nice work!</p>;', errors: err },
    { code: 'const a = <p>Done!.</p>;', errors: err },
    { code: 'const a = <p title="Done!">ok</p>;', errors: err },
    { code: 'const a = <p aria-label={`All set!`}>ok</p>;', errors: err },
    { code: 'const a = <p>{ok ? "Great!" : ""}</p>;', errors: err },
    { code: 'const a = <>{"Great!"}</>;', errors: err },
    { code: 'const a = <p>Nice\u2014ok</p>;', errors: err },
  ],
});
