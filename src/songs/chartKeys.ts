import { lineOf, type ChartLine } from './timeline';

/**
 * Where a key takes the keyboard from one bar of the chart: left and right run through the whole song, up and
 * down keep the column (or the end of a shorter line), Home and End stay on the line. At an edge it is the same
 * bar; undefined when the key isn't the chart's.
 */
export function barForKey(lines: readonly ChartLine[], bar: number, key: string): number | undefined {
  const at = lineOf(lines, bar);
  const line = lines[at]?.bars ?? [];
  const col = line.findIndex((b) => b.index === bar);
  const under = (li: number) => {
    const bars = lines[li]?.bars;
    return bars?.[Math.min(col, bars.length - 1)]?.index ?? bar;
  };
  const last = lines.at(-1)?.bars.at(-1)?.index ?? bar;
  switch (key) {
    case 'ArrowLeft': return Math.max(0, bar - 1);
    case 'ArrowRight': return Math.min(last, bar + 1);
    case 'ArrowUp': return under(at - 1);
    case 'ArrowDown': return under(at + 1);
    case 'Home': return line[0]?.index ?? bar;
    case 'End': return line.at(-1)?.index ?? bar;
    default: return undefined;
  }
}
