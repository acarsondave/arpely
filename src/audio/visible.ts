/** Calls back each time the page is in front again; returns how to stop. */
export function onVisible(listener: () => void) {
  const handler = () => {
    if (document.visibilityState === 'visible') listener();
  };
  // Siri and Control Center take the audio without hiding the page; focus coming back, like visibility, marks a return.
  const events = ['visibilitychange', 'focus', 'pageshow'] as const;
  for (const e of events) (e === 'visibilitychange' ? document : window).addEventListener(e, handler);
  return () => {
    for (const e of events) (e === 'visibilitychange' ? document : window).removeEventListener(e, handler);
  };
}
