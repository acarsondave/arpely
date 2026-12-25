// What scripts/doodle-tile.mjs draws: the Doodle Icons it picks, our own guitar drawings, and the path shrinker both go through.

// Music first, then the life around practising: the desk, the room, snacks, the weather, getting about.
export const MUSIC = [
  'objects/guitar', 'interface/music', 'interface/music-2', 'interface/music-3', 'interface/headphone', 'interface/mic',
  'interface/mic-2', 'interface/speaker', 'interface/volume-up', 'interface/play', 'interface/pause', 'interface/record',
];
export const LIFE = [
  'interface/star', 'interface/heart', 'interface/bell', 'interface/bulb', 'interface/clock', 'interface/diamond', 'interface/flag',
  'interface/stopwatch', 'interface/target', 'interface/calendar', 'interface/pencil', 'interface/puzzle', 'interface/gift',
  'interface/home', 'interface/key', 'interface/magic-wand', 'interface/map', 'interface/megaphone', 'interface/paper-clip',
  'interface/cloud', 'interface/cookie', 'interface/globe', 'interface/mail', 'interface/message', 'interface/pin',
  'interface/suitcase', 'interface/zap', 'interface/send', 'interface/bookmark', 'interface/thumbs-up',
  'misc/fire', 'misc/trophy', 'misc/coffee-cup-1', 'misc/coffee-cup-2', 'misc/rocket', 'misc/hot-air-balloon', 'misc/plane',
  'misc/ship', 'misc/car', 'misc/bus', 'misc/bug', 'misc/bot',
  'objects/crown', 'objects/balloon', 'objects/balloon-2', 'objects/anchor', 'objects/flashlight', 'objects/movie-clapper',
  'objects/paint-brush', 'objects/sofa', 'objects/tv', 'objects/camera',
  'weather/sunny', 'weather/night', 'weather/cloudy-day', 'weather/rain-light', 'weather/snowflake', 'weather/snowman',
  'weather/thunderstorm', 'weather/wind',
  'food/burger', 'food/cake', 'food/candy', 'food/drink', 'food/egg', 'food/ice-cream', 'food/pizza', 'food/pizza-2',
  'food/popsicle', 'food/water', 'finance/money-plant', 'finance/piggy-bank',
  'hand-gestures/v', 'hand-gestures/ok', 'hand-gestures/clap', 'hand-gestures/wave-left',
  'emojis/cool-emoji', 'emojis/happy-emoji', 'emojis/heart-eyes-emoji', 'emojis/wink-emoji',
];
// The set has one guitar and no gear, so these are our own, drawn as strokes in its hand: a 150-unit box, round ends,
// lines that bow a little and corners that don't quite meet.
export const STROKE = 8;
export const OURS = {
  pick: 'M75 138C52 116 18 66 22 38C26 12 124 10 128 37C132 66 98 117 76 137M58 46C64 41 86 40 93 45',
  amp: 'M12 28C50 25 100 25 138 28C141 62 141 98 138 134C98 137 52 137 12 134C9 98 9 62 12 29M13 60C55 58 98 58 137 60M30 44L31 45M52 44L53 45M74 44L75 45M108 44L122 44M34 74L118 74L118 120L33 120L34 75M34 98L58 75M34 119L82 75M58 119L106 75M82 119L118 86',
  metronome: 'M53 16C67 13 83 13 97 16C108 54 119 96 127 134C92 138 57 138 22 134C31 95 42 55 53 17M31 104C60 101 90 101 119 104M75 102C87 74 101 48 117 22M94 53L111 62',
  cassette: 'M10 32C52 28 98 28 140 32C143 61 142 91 140 119C98 123 52 123 10 119C7 91 8 61 10 33M48 58C58 57 63 65 62 73C61 81 54 86 46 85C37 84 33 77 34 70C35 63 40 58 47 58M103 58C112 57 118 65 117 73C116 81 109 86 101 85C92 84 88 77 89 70C90 63 95 58 102 58M36 120C40 112 42 106 46 101C66 99 86 99 105 101C109 107 112 113 115 120',
  vinyl: 'M76 11C114 11 140 41 139 77C138 113 110 140 74 139C37 138 11 109 12 73C13 37 41 11 75 11M75 53C88 53 97 63 97 75C96 88 87 97 74 97C61 96 53 87 53 74C54 62 63 53 74 53M75 74L76 76M75 31C98 31 118 48 119 71M75 119C52 119 33 103 31 80',
  chordBox: 'M22 16C58 13 92 13 128 16M22 26L128 26M23 27C22 62 22 98 23 138M58 27L58 138M93 27L93 138M127 27C128 62 128 98 127 138M23 64L127 64M23 102L127 101M23 138L127 138M58 37C68 37 68 53 58 53C48 53 48 37 58 37M93 75C103 75 103 91 93 91C83 91 83 75 93 75M127 112C137 112 137 128 127 128C117 128 117 112 127 112',
  headstock: 'M58 140L58 112C46 92 42 52 46 16C64 8 86 8 104 16C108 52 104 92 92 112L92 140M58 113L92 113M44 32L24 32M45 58L25 58M48 84L28 84M106 32L126 32M105 58L125 58M102 84L122 84M22 24L22 40M23 50L23 66M26 76L26 92M128 24L128 40M127 50L127 66M124 76L124 92M64 32L65 33M64 58L65 59M66 84L67 85M86 32L87 33M86 58L87 59M84 84L85 85',
  tuningFork: 'M50 12C49 34 49 54 51 70C54 88 96 88 99 70C101 52 101 33 100 12M75 84C74 102 74 120 75 139M24 24C17 38 17 52 24 65M126 24C133 38 133 52 126 65',
  drum: 'M16 62C16 40 134 40 134 62C134 84 16 84 16 62M16 63C15 82 15 98 17 114C30 140 120 140 133 114C135 97 135 81 134 63M42 82L62 130L88 82L110 126M92 46L138 12M56 46L14 10',
  keys: 'M11 34C54 31 96 31 139 34C141 62 141 90 139 118C96 121 54 121 11 118C9 90 9 62 11 35M54 82L54 118M96 82L96 118M42 34L42 81L66 81L66 34M84 34L84 81L108 81L108 34',
  jack: 'M46 104C26 116 34 140 14 138M40 84L72 52C80 48 102 70 98 78L66 110C56 112 36 92 40 85M80 56L104 32L118 46L94 70M108 34L126 16C134 14 138 20 135 26L116 43',
  ukulele: 'M66 62C44 60 38 80 44 92C26 104 34 138 74 138C116 138 124 106 106 92C112 78 104 60 84 62M66 63L67 34M84 62L84 34M60 12C70 9 82 9 91 12L87 34L64 34L60 13M75 86C84 86 90 93 89 100C88 107 81 112 74 111C66 110 61 104 62 98C63 91 69 86 74 86',
  sheet: 'M26 14C58 11 92 11 124 14C126 54 126 96 124 136C92 139 58 139 26 136C24 96 24 54 26 15M44 38L106 37M44 114L106 113M54 88C54 79 69 79 68 88C67 96 54 96 54 89M68 88L68 62L96 57L96 82M96 83C96 74 82 76 82 84C83 92 96 90 96 84',
  stool: 'M22 36C24 22 126 22 128 36C128 50 22 50 22 37M42 47C38 78 32 108 26 138M108 47C112 78 118 108 124 138M36 92C62 89 90 89 114 92',
};

// Each path is rounded to whole units, then written as steps from the last rounded point: about half the size, and no
// error to carry. The pinned set ships absolute M, L, H, V, C and Z with separated numbers; anything else is refused
// rather than misread.
const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, Z: 0 };
export const steps = (d) => {
  if (/\.\d+\./.test(d) || /\d[eE]/.test(d)) throw new Error('Path numbers this script would misread');
  let [x, y, x0, y0] = [0, 0, 0, 0];
  let out = '';
  for (const [, cmd, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const take = ARGS[cmd];
    if (take === undefined) throw new Error(`Path command ${cmd} is not supported`);
    const n = (rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map((v) => Math.round(Number(v)));
    // An icon's paths are joined, so each one's first move stays absolute.
    out += out ? cmd.toLowerCase() : cmd;
    if (cmd === 'Z') [x, y] = [x0, y0];
    for (let i = 0; i < n.length; i += take) {
      const step = n.slice(i, i + take).map((v, k) => v - (cmd === 'V' || (cmd !== 'H' && k % 2) ? y : x));
      if (cmd !== 'V') x = n[i + take - (cmd === 'H' ? 1 : 2)];
      if (cmd !== 'H') y = n[i + take - 1];
      if (cmd === 'M' && i === 0) [x0, y0] = [x, y];
      out += (i ? ' ' : '') + step.join(' ');
    }
  }
  return out.replaceAll(' -', '-');
};
