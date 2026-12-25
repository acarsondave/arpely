/** Mini signal bars for the withheld verdict: how little the mic got. */
export function SignalBars({ lit, of = 8 }: { lit: number; of?: number }) {
  return (
    <span className="inline-flex items-end gap-0.5" aria-hidden>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className="w-1 rounded-micro" style={{ height: 6 + i * 2, background: i < lit ? 'var(--bad)' : 'var(--cell2)' }} />
      ))}
    </span>
  );
}
