/* Practice a previous account never uploaded, set aside when another account signed in on this device
  : one row per set-aside copy in Your data. A tap hands it over as an export file, the same file
   Import practice reads back. A browser can't tell us the file was kept, so the copy here goes only on a
   second tap, once the person has it. */
import { useEffect, useState } from 'react';
import { dropLeftover, leftovers, useLeftoversVersion } from '../account/claim';
import { downloadPractice, type PracticeFile } from '../account/practiceFile';
import { appDb } from '../store/prefs';
import { CloudSlash, Trash } from '../ui/icons';
import { Tile } from '../ui/Tile';
import { Row } from './rows';

const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

/** `onGone` takes focus when a row it held leaves. */
export function LeftoverRows({ onError, onGone }: { onError: (text: string) => void; onGone: () => void }) {
  const version = useLeftoversVersion();
  const [list, setList] = useState<{ key: string; file: PracticeFile }[]>([]);
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let live = true;
    appDb()
      .then(leftovers)
      .then((l) => live && setList(l))
      .catch((err: unknown) => console.error('Settings: could not read set-aside practice', err));
    return () => {
      live = false;
    };
  }, [version]);

  const clear = async (key: string) => {
    try {
      await dropLeftover(await appDb(), key);
      onGone();
    } catch (err) {
      console.error('Settings: could not clear set-aside practice', err);
      onError('Couldn’t clear the copy here. Try again');
    }
  };

  return list.map(({ key, file }) =>
    saved.has(key) ? (
      <Row
        key={key}
        onClick={() => void clear(key)}
        icon={<Tile hue="rec"><Trash size={19} weight="bold" /></Tile>}
        title="Clear the copy here"
        value={when.format(new Date(key))}
      />
    ) : (
      <Row
        key={key}
        onClick={() => {
          downloadPractice(file);
          setSaved((s) => new Set(s).add(key));
        }}
        icon={<Tile hue="offline"><CloudSlash size={19} weight="bold" /></Tile>}
        title="Not uploaded"
        value={when.format(new Date(key))}
      />
    ),
  );
}
