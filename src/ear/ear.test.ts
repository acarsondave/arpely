import { describe, it } from 'vitest';
import { cases } from './cases';

describe('Grade 1 ear training', () => {
  it.each(cases.map(([name, run]) => ({ name, run })))('$name', ({ run }) => run());
});
