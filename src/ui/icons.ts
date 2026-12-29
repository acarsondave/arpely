/**
 * The app's icon set: Hugeicons free (stroke rounded, MIT), drawn through ./Icon. Names describe what
 * the icon means here, so a glyph can be swapped in this file without touching a screen. Licence and
 * source: docs/ASSETS.md. Guitar-specific glyphs the set lacks (and its weak metronome) live in ./glyphs,
 * re-exported here so screens import every icon from one place. Music and camera glyphs live in
 * ./mediaIcons, account, sync and reminder glyphs in ./settingsIcons, some Progress ones in ./progressIcons.
 */
import {
  Add01Icon,
  Stairs01Icon,
  FourFinger02Icon,
  FileRemoveIcon,
  LayoutTwoColumnIcon,
  AddSquareIcon,
  AlertCircleIcon,
  AnalyticsUpIcon,
  ArrowDown01Icon,
  ArrowDown02Icon,
  ArrowLeft01Icon,
  ArrowLeftRightIcon,
  ArrowRight01Icon,
  ArrowRight02Icon,
  ArrowTurnBackwardIcon,
  ArrowUp02Icon,
  ArrowUpDownIcon,
  BrowserIcon,
  Calendar03Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  CircleIcon,
  CircleDashedIcon,
  Clock01Icon,
  Compass01Icon,
  ComputerArrowDownIcon,
  Copy01Icon,
  ClipboardIcon,
  Delete02Icon,
  Download01Icon,
  FlashIcon,
  HandGrabIcon,
  HandIcon,
  HashIcon,
  HistoryIcon,
  HourglassIcon,
  InformationCircleIcon,
  KeyboardIcon,
  LeftToRightListDashIcon,
  LinkSquare02Icon,
  ListPlusIcon,
  Loading03Icon,
  Location01Icon,
  Mic01Icon,
  MicOff01Icon,
  MinusSignIcon,
  Moon02Icon,
  MoreHorizontalIcon,
  MoreVerticalIcon,
  NextIcon,
  PauseIcon,
  PencilEdit02Icon,
  Pin02Icon,
  PreviousIcon,
  Redo02Icon,
  ReloadIcon,
  RepeatIcon,
  Search01Icon,
  SecondBracketIcon,
  Settings02Icon,
  SlidersHorizontalIcon,
  CloudOffIcon,
  SparkleIcon,
  SquareLock02Icon,
  SquareUnlock02Icon,
  StopIcon,
  TapIcon,
  TextFontIcon,
  Tick02Icon,
  Timer02Icon,
  Undo02Icon,
  Undo03Icon,
  Wrench01Icon,
  UnfoldMoreIcon,
  Upload04Icon,
  ViewIcon,
  VolumeHighIcon,
  VolumeMute02Icon,
  LeftToRightListBulletIcon,
  Target02Icon,
} from '@hugeicons/core-free-icons';
import { icon } from './Icon';

export type { IconComponent as Icon } from './Icon';

export const AppWindow = /*#__PURE__*/ icon(BrowserIcon, 'AppWindow');
export const ArrowClockwise = /*#__PURE__*/ icon(Redo02Icon, 'ArrowClockwise');
export const ArrowCounterClockwise = /*#__PURE__*/ icon(Undo02Icon, 'ArrowCounterClockwise');
export const ArrowDown = /*#__PURE__*/ icon(ArrowDown02Icon, 'ArrowDown');
export const ArrowElbowDownLeft = /*#__PURE__*/ icon(ArrowTurnBackwardIcon, 'ArrowElbowDownLeft');
export const ArrowRight = /*#__PURE__*/ icon(ArrowRight02Icon, 'ArrowRight');
export const ArrowUUpLeft = /*#__PURE__*/ icon(Undo03Icon, 'ArrowUUpLeft');
export const ArrowSquareOut = /*#__PURE__*/ icon(LinkSquare02Icon, 'ArrowSquareOut');
export const ArrowUp = /*#__PURE__*/ icon(ArrowUp02Icon, 'ArrowUp');
export const Wrench = /*#__PURE__*/ icon(Wrench01Icon, 'Wrench');
export const Stairs = /*#__PURE__*/ icon(Stairs01Icon, 'Stairs');
export const Fingers = /*#__PURE__*/ icon(FourFinger02Icon, 'Fingers');
export const ArrowsClockwise = /*#__PURE__*/ icon(ReloadIcon, 'ArrowsClockwise');
export const ArrowsDownUp = /*#__PURE__*/ icon(ArrowUpDownIcon, 'ArrowsDownUp');
export const ArrowsLeftRight = /*#__PURE__*/ icon(ArrowLeftRightIcon, 'ArrowsLeftRight');
export const BracketsCurly = /*#__PURE__*/ icon(SecondBracketIcon, 'BracketsCurly');
export const CalendarBlank = /*#__PURE__*/ icon(Calendar03Icon, 'CalendarBlank');
export const CaretDown = /*#__PURE__*/ icon(ArrowDown01Icon, 'CaretDown');
export const CaretLeft = /*#__PURE__*/ icon(ArrowLeft01Icon, 'CaretLeft');
export const CaretRight = /*#__PURE__*/ icon(ArrowRight01Icon, 'CaretRight');
export const CaretUpDown = /*#__PURE__*/ icon(UnfoldMoreIcon, 'CaretUpDown');
export const ChartLineUp = /*#__PURE__*/ icon(AnalyticsUpIcon, 'ChartLineUp');
export const Check = /*#__PURE__*/ icon(Tick02Icon, 'Check');
export const CheckCircle = /*#__PURE__*/ icon(CheckmarkCircle02Icon, 'CheckCircle');
export const Circle = /*#__PURE__*/ icon(CircleIcon, 'Circle');
export const CircleDashed = /*#__PURE__*/ icon(CircleDashedIcon, 'CircleDashed');
export const CircleNotch = /*#__PURE__*/ icon(Loading03Icon, 'CircleNotch');
export const Clock = /*#__PURE__*/ icon(Clock01Icon, 'Clock');
export const ClockCounterClockwise = /*#__PURE__*/ icon(HistoryIcon, 'ClockCounterClockwise');
export const Compass = /*#__PURE__*/ icon(Compass01Icon, 'Compass');
export const Copy = /*#__PURE__*/ icon(Copy01Icon, 'Copy');
export const ClipboardText = /*#__PURE__*/ icon(ClipboardIcon, 'ClipboardText');
export const CloudSlash = /*#__PURE__*/ icon(CloudOffIcon, 'CloudSlash');
export const DotsThree = /*#__PURE__*/ icon(MoreHorizontalIcon, 'DotsThree');
export const DotsThreeVertical = /*#__PURE__*/ icon(MoreVerticalIcon, 'DotsThreeVertical');
export const DownloadSimple = /*#__PURE__*/ icon(Download01Icon, 'DownloadSimple');
export const Export = /*#__PURE__*/ icon(Upload04Icon, 'Export');
export const GearSix = /*#__PURE__*/ icon(Settings02Icon, 'GearSix');
export const HandGrabbing = /*#__PURE__*/ icon(HandGrabIcon, 'HandGrabbing');
export const HandPalm = /*#__PURE__*/ icon(HandIcon, 'HandPalm');
export const HandTap = /*#__PURE__*/ icon(TapIcon, 'HandTap');
export const Hash = /*#__PURE__*/ icon(HashIcon, 'Hash');
export const Hourglass = /*#__PURE__*/ icon(HourglassIcon, 'Hourglass');
export const Info = /*#__PURE__*/ icon(InformationCircleIcon, 'Info');
export const Keyboard = /*#__PURE__*/ icon(KeyboardIcon, 'Keyboard');
export const Lightning = /*#__PURE__*/ icon(FlashIcon, 'Lightning');
export const ListBullets = /*#__PURE__*/ icon(LeftToRightListBulletIcon, 'ListBullets');
export const ListDashes = /*#__PURE__*/ icon(LeftToRightListDashIcon, 'ListDashes');
export const ListPlus = /*#__PURE__*/ icon(ListPlusIcon, 'ListPlus');
export const Lock = /*#__PURE__*/ icon(SquareLock02Icon, 'Lock');
export const LockOpen = /*#__PURE__*/ icon(SquareUnlock02Icon, 'LockOpen');
export const MagnifyingGlass = /*#__PURE__*/ icon(Search01Icon, 'MagnifyingGlass');
export const MapPin = /*#__PURE__*/ icon(Location01Icon, 'MapPin');
export const Microphone = /*#__PURE__*/ icon(Mic01Icon, 'Microphone');
export const MicrophoneSlash = /*#__PURE__*/ icon(MicOff01Icon, 'MicrophoneSlash');
export const Minus = /*#__PURE__*/ icon(MinusSignIcon, 'Minus');
export const MonitorDown = /*#__PURE__*/ icon(ComputerArrowDownIcon, 'MonitorDown');
export const MoonStars = /*#__PURE__*/ icon(Moon02Icon, 'MoonStars');
export const Pause = /*#__PURE__*/ icon(PauseIcon, 'Pause');
export const PencilSimple = /*#__PURE__*/ icon(PencilEdit02Icon, 'PencilSimple');
export const Plus = /*#__PURE__*/ icon(Add01Icon, 'Plus');
export const PlusSquare = /*#__PURE__*/ icon(AddSquareIcon, 'PlusSquare');
export const PushPin = /*#__PURE__*/ icon(Pin02Icon, 'PushPin');
export const Repeat = /*#__PURE__*/ icon(RepeatIcon, 'Repeat');
export const SkipBack = /*#__PURE__*/ icon(PreviousIcon, 'SkipBack');
export const SkipForward = /*#__PURE__*/ icon(NextIcon, 'SkipForward');
export const SlidersHorizontal = /*#__PURE__*/ icon(SlidersHorizontalIcon, 'SlidersHorizontal');
export const Sparkle = /*#__PURE__*/ icon(SparkleIcon, 'Sparkle');
export const SpeakerHigh = /*#__PURE__*/ icon(VolumeHighIcon, 'SpeakerHigh');
export const Eye = /*#__PURE__*/ icon(ViewIcon, 'Eye');
export const SpeakerSlash = /*#__PURE__*/ icon(VolumeMute02Icon, 'SpeakerSlash');
export const Stop = /*#__PURE__*/ icon(StopIcon, 'Stop');
export const Target = /*#__PURE__*/ icon(Target02Icon, 'Target');
export const TextAa = /*#__PURE__*/ icon(TextFontIcon, 'TextAa');
export const Timer = /*#__PURE__*/ icon(Timer02Icon, 'Timer');
export const Trash = /*#__PURE__*/ icon(Delete02Icon, 'Trash');
export const WarningCircle = /*#__PURE__*/ icon(AlertCircleIcon, 'WarningCircle');
export const X = /*#__PURE__*/ icon(Cancel01Icon, 'X');
export const Columns = /*#__PURE__*/ icon(LayoutTwoColumnIcon, 'Columns');
export const FileMissing = /*#__PURE__*/ icon(FileRemoveIcon, 'FileMissing');
export { Bell, Bug, CalendarPlus, CloudCheck, CloudWarning, DeviceMobile, Envelope, EnvelopeX, SignOut, UserCircle, WifiSlash } from './settingsIcons';
export { Camera, CameraSlash, Ear, FilmStrip, FrameCorners, Guitar, Headphones, MusicNote, MusicNoteSimple, MusicNotes, Record, VideoCamera, WaveTriangle, Waveform, YoutubeLogo } from './mediaIcons';
export { CalendarCheck, Capo, CapoOff, ChordBox, Fretboard, Metronome, Pick, Play, TunerNeedle } from './glyphs';
export { Flame, PlayCircle, Trophy } from './progressIcons';
