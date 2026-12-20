import Svg, { Path } from 'react-native-svg';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  BookOpen,
  Code2,
  Copy,
  CreditCard,
  Crosshair,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Flame,
  Frown,
  Gamepad2,
  Globe,
  Headphones,
  Home,
  Image as LucideImage,
  Inbox,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  MessageSquareText,
  Pencil,
  Play,
  PlaySquare,
  ReceiptText,
  Search,
  Shield,
  Smartphone,
  Sparkle,
  Sparkles,
  Star,
  Syringe,
  User,
  Users,
  Wifi,
  Wrench,
  Zap,
} from 'lucide-react-native';

export type IconProps = { size?: number; color?: string; strokeWidth?: number };


export const HomeIcon = ({ size = 19, color = '#F1F1F2', strokeWidth = 1.75 }: IconProps) => (
  <Home size={size} color={color} strokeWidth={strokeWidth} />
);
export const LibraryIcon = ({ size = 19, color = '#F1F1F2', strokeWidth = 1.75 }: IconProps) => (
  <Layers size={size} color={color} strokeWidth={strokeWidth} />
);
export const BookIcon = ({ size = 19, color = '#F1F1F2', strokeWidth = 1.75 }: IconProps) => (
  <BookOpen size={size} color={color} strokeWidth={strokeWidth} />
);
export const WrenchIcon = ({ size = 19, color = '#F1F1F2', strokeWidth = 1.75 }: IconProps) => (
  <Wrench size={size} color={color} strokeWidth={strokeWidth} />
);
export const CodeIcon = ({ size = 19, color = '#F1F1F2', strokeWidth = 1.75 }: IconProps) => (
  <Code2 size={size} color={color} strokeWidth={strokeWidth} />
);
export const UserIcon = ({ size = 19, color = '#F1F1F2', strokeWidth = 1.75 }: IconProps) => (
  <User size={size} color={color} strokeWidth={strokeWidth} />
);

export const PhoneIcon = ({ size = 24, color = '#F1F1F2', strokeWidth = 1.65 }: IconProps) => (
  <Smartphone size={size} color={color} strokeWidth={strokeWidth} />
);
export const WifiIcon = ({ size = 24, color = '#F1F1F2', strokeWidth = 1.65 }: IconProps) => (
  <Wifi size={size} color={color} strokeWidth={strokeWidth} />
);
export const GamepadIcon = ({ size = 24, color = '#F1F1F2', strokeWidth = 1.65 }: IconProps) => (
  <Gamepad2 size={size} color={color} strokeWidth={strokeWidth} />
);
export const BoltIcon = ({ size = 24, color = '#F1F1F2', strokeWidth = 1.65 }: IconProps) => (
  <Zap size={size} color={color} strokeWidth={strokeWidth} />
);
export const CardIcon = ({ size = 24, color = '#F1F1F2', strokeWidth = 1.65 }: IconProps) => (
  <CreditCard size={size} color={color} strokeWidth={strokeWidth} />
);
export const SparklesIcon = ({ size = 24, color = '#F1F1F2', strokeWidth = 1.65 }: IconProps) => (
  <Sparkles size={size} color={color} strokeWidth={strokeWidth} />
);
export const PlayRectIcon = ({ size = 24, color = '#F1F1F2', strokeWidth = 1.65 }: IconProps) => (
  <PlaySquare size={size} color={color} strokeWidth={strokeWidth} />
);

export const FlameIcon = ({ size = 20, color = '#8A9395', strokeWidth = 1.65 }: IconProps) => (
  <Flame size={size} color={color} strokeWidth={strokeWidth} />
);
export const CrosshairIcon = ({ size = 20, color = '#8A9395', strokeWidth = 1.65 }: IconProps) => (
  <Crosshair size={size} color={color} strokeWidth={strokeWidth} />
);
export const ValorantIcon = ({ size = 20, color = '#8A9395', strokeWidth = 1.65 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M4 5l7 14h3L7 5H4Zm16 0-5 10h-3l5-10h3Z"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const StarFilledIcon = ({ size = 13, color = '#FBBF24' }: IconProps) => (
  <Star size={size} color={color} fill={color} strokeWidth={1.5} />
);
export const FourPointStarIcon = ({ size = 17, color = 'rgba(255,255,255,0.34)' }: IconProps) => (
  <Sparkle size={size} color={color} strokeWidth={1.5} />
);
export const SearchIcon = ({ size = 16, color = '#8A9395', strokeWidth = 1.8 }: IconProps) => (
  <Search size={size} color={color} strokeWidth={strokeWidth} />
);
export const HeadsetIcon = ({ size = 15, color = '#F1F1F2', strokeWidth = 1.8 }: IconProps) => (
  <Headphones size={size} color={color} strokeWidth={strokeWidth} />
);

/** Brand AI Robot icon from app.html (static, matching MOTION 1 calm dial) */
export function SupportRobotIcon({ size = 32, color = '#F1F1F2' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
      <Path
        d="M20 10V6m-2-1h4M10 15a5 5 0 015-5h10a5 5 0 015 5v12a5 5 0 01-5 5H15a5 5 0 01-5-5V15zM7 19v6m26-6v6M16 26c2.5 2 5.5 2 8 0"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M15 19v2m10-2v2"
        stroke="#3DBE9A"
        strokeWidth={3}
        strokeLinecap="round"
      />
      <Path
        d="M31 5l1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3z"
        stroke={color}
        strokeWidth={1.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export const WarningTriangleIcon = ({ size = 22, color = '#FBBF24', strokeWidth = 2 }: IconProps) => (
  <AlertTriangle size={size} color={color} strokeWidth={strokeWidth} />
);
export const PencilIcon = ({ size = 19, color = '#F1F1F2', strokeWidth = 1.75 }: IconProps) => (
  <Pencil size={size} color={color} strokeWidth={strokeWidth} />
);
export const CrownIcon = ({ size = 21, color = '#8A9395', strokeWidth = 1.7 }: IconProps) => (
  <Crown size={size} color={color} strokeWidth={strokeWidth} />
);
export const ReceiptIcon = ({ size = 21, color = '#8A9395', strokeWidth = 1.7 }: IconProps) => (
  <ReceiptText size={size} color={color} strokeWidth={strokeWidth} />
);
export const UsersIcon = ({ size = 21, color = '#8A9395', strokeWidth = 1.7 }: IconProps) => (
  <Users size={size} color={color} strokeWidth={strokeWidth} />
);
export const GlobeIcon = ({ size = 21, color = '#8A9395', strokeWidth = 1.7 }: IconProps) => (
  <Globe size={size} color={color} strokeWidth={strokeWidth} />
);
export const BellIcon = ({ size = 21, color = '#8A9395', strokeWidth = 1.7 }: IconProps) => (
  <Bell size={size} color={color} strokeWidth={strokeWidth} />
);
export const KeyIcon = ({ size = 21, color = '#8A9395', strokeWidth = 1.7 }: IconProps) => (
  <KeyRound size={size} color={color} strokeWidth={strokeWidth} />
);
export const LockIcon = ({ size = 21, color = '#8A9395', strokeWidth = 1.7 }: IconProps) => (
  <Lock size={size} color={color} strokeWidth={strokeWidth} />
);
export const ShieldIcon = ({ size = 21, color = '#8A9395', strokeWidth = 1.7 }: IconProps) => (
  <Shield size={size} color={color} strokeWidth={strokeWidth} />
);
export const LogoutIcon = ({ size = 21, color = '#F87171', strokeWidth = 1.7 }: IconProps) => (
  <LogOut size={size} color={color} strokeWidth={strokeWidth} />
);
export const MailIcon = ({ size = 20, color = '#8A9395', strokeWidth = 1.7 }: IconProps) => (
  <Mail size={size} color={color} strokeWidth={strokeWidth} />
);
export const InboxIcon = ({ size = 20, color = '#F1F1F2', strokeWidth = 1.7 }: IconProps) => (
  <Inbox size={size} color={color} strokeWidth={strokeWidth} />
);
export const SwapIcon = ({ size = 20, color = '#F1F1F2', strokeWidth = 1.7 }: IconProps) => (
  <ArrowLeftRight size={size} color={color} strokeWidth={strokeWidth} />
);
export const ImageIcon = ({ size = 20, color = '#F1F1F2', strokeWidth = 1.7 }: IconProps) => (
  <LucideImage size={size} color={color} strokeWidth={strokeWidth} />
);
export const FilmIcon = ({ size = 20, color = '#F1F1F2', strokeWidth = 1.7 }: IconProps) => (
  <Film size={size} color={color} strokeWidth={strokeWidth} />
);
export const PhoneSmsIcon = ({ size = 20, color = '#F1F1F2', strokeWidth = 1.7 }: IconProps) => (
  <MessageSquareText size={size} color={color} strokeWidth={strokeWidth} />
);
export const SyringeIcon = ({ size = 20, color = '#F1F1F2', strokeWidth = 1.7 }: IconProps) => (
  <Syringe size={size} color={color} strokeWidth={strokeWidth} />
);
export const SadFaceIcon = ({ size = 32, color = '#777A80', strokeWidth = 1.5 }: IconProps) => (
  <Frown size={size} color={color} strokeWidth={strokeWidth} />
);
export const EyeIcon = ({
  size = 17,
  color = '#A7A9AE',
  strokeWidth = 1.75,
  off = false,
}: IconProps & { off?: boolean }) =>
  off ? (
    <EyeOff size={size} color={color} strokeWidth={strokeWidth} />
  ) : (
    <Eye size={size} color={color} strokeWidth={strokeWidth} />
  );
export const CopyIcon = ({ size = 16, color = '#A7A9AE', strokeWidth = 1.75 }: IconProps) => (
  <Copy size={size} color={color} strokeWidth={strokeWidth} />
);
export const PlayIcon = ({ size = 14, color = '#F1F1F2' }: IconProps) => (
  <Play size={size} color={color} fill={color} strokeWidth={1.5} />
);
export const ChatBubbleIcon = ({ size = 24, color = '#3DBE9A', strokeWidth = 1.75 }: IconProps) => (
  <MessageCircle size={size} color={color} strokeWidth={strokeWidth} />
);
export const ExternalLinkIcon = ({ size = 15, color = '#3DBE9A', strokeWidth = 1.75 }: IconProps) => (
  <ExternalLink size={size} color={color} strokeWidth={strokeWidth} />
);
