// Read at boot, not with the first screen that uses them: the coach's first line and the mic state are needed at once.
import '../audio/coach';
import '../audio/browser';
// Styles the screens use, kept in the first stylesheet: loaded with a screen they'd land after styles.css and win ties.
import '../ui/art.css';
import '../ui/arrival.css';
import '../ui/headstock.css';
import '../riffs/riffs.css';
