import { resumeAccount } from '../account/session';
import { joinOtherTab, startHelper } from '../imports/helper';
import { flagOn } from './flags';
import { registerServiceWorker } from './update';

/** What goes on beside the screens for as long as the app is open: updates, the account, and the import helper. */
export function startBackground() {
  registerServiceWorker();
  resumeAccount();
  if (!flagOn('import')) return;
  startHelper();
  addEventListener('storage', joinOtherTab);
}
