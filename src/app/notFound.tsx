import { Compass } from '../ui/icons';
import { buttonClass } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import type { Page } from './pages';
import { Link, ROUTES } from './router';

export const NOT_FOUND: Page = {
  body: (
    <EmptyState
      icon={<Compass size={28} />}
      title="This page doesn’t exist"
      action={
        <Link to={ROUTES.today.path} className={buttonClass()}>
          Go to Today
        </Link>
      }
    >
      The link may be old or mistyped.
    </EmptyState>
  ),
};
