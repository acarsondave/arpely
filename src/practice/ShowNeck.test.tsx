// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { mount } from '../app/testDom';
import { ShowNeck } from './ShowNeck';

it('numbers every turn of a note the phrase comes back to', () => {
  const dots = (phrase: number[]) => {
    const neck = mount(<ShowNeck phrase={phrase} />);
    const text = [...neck.el.querySelectorAll('.fx-pop')].map((d) => d.textContent);
    neck.unmount();
    return text;
  };
  expect(dots([60, 59, 60, 62])).toEqual(['2', '1·3', '4']);
  expect(dots([60, 59, 60, 62, 60, 59])).toEqual(['2·6', '1·3·5', '4']);
});
