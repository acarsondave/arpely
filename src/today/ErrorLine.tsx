import type { ReactNode } from 'react';

/** What went wrong, under the control it belongs to. */
export const ErrorLine = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="text-footnote text-bad">
    {children}
  </p>
);
