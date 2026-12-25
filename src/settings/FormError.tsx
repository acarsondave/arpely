import { Info } from '../ui/icons';

export function FormError({ children }: { children: string }) {
  return (
    <p id="acct-err" role="alert" className="mt-2 flex items-center gap-1.5 px-1 text-subhead font-medium text-bad">
      <Info size={17} weight="fill" aria-hidden />
      {children}
    </p>
  );
}
