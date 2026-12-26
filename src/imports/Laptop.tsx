import type { ReactNode } from 'react';
import { Logo } from '../ui/Logo';
import './journey.css';
import lesson from './lesson.webp';

const Screen = ({ children }: { children: ReactNode }) => (
  <>
    <div className="relative mx-[4%] aspect-video overflow-hidden rounded-t-card border-6 border-b-0 border-(--cam) bg-(--cam)">{children}</div>
    <div className="h-2 rounded-t-micro rounded-b-card bg-label3-graphic" />
  </>
);
/** A laptop playing a lesson, with the helper's mark on its edge. */
export const Laptop = ({ children, className = '' }: { children?: ReactNode; className?: string }) => (
  <div className={`relative ${className}`}>
    <Screen>
      <img src={lesson} alt="" width={1120} height={625} decoding="async" className="size-full object-cover" />
      {children}
    </Screen>
    <span className="journey-take absolute -bottom-13 left-1/2 -ml-6 rounded-icon ring-4 ring-(--journey-ground)">
      <Logo size={48} />
    </span>
  </div>
);
/** A laptop with windows open on it: something to look for on the real one. */
export const Desk = ({ children }: { children: ReactNode }) => (
  <div aria-hidden className="cursor-default select-none">
    <Screen><div className="relative size-full bg-cell2">{children}</div></Screen>
  </div>
);
