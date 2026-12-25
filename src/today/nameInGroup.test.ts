import { expect, it } from 'vitest';
import { nameInGroup } from './nameInGroup';

it.each([
  ['6/8 Strumming · 6/8 Strumming 1', '6/8 Strumming', 'pattern', 'Pattern 1'],
  ['6/8 Strumming 2', '6/8 Strumming', 'pattern', 'Pattern 2'],
  ['Strumming · Island', 'Strumming', 'pattern', 'Island'],
  ['Changes · G to C', 'Changes', 'changes', 'G to C'],
  ['Changes 1', 'Changes', 'changes', 'Changes 1'],
  ['Spider', undefined, 'none', 'Spider'],
] as const)('reads "%s" under "%s" (%s) as "%s"', (title, group, drill, name) => {
  expect(nameInGroup({ title, drill, ...(group && { group }) })).toBe(name);
});
