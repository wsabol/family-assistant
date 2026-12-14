import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

export function HomeIcon(props: IconProps) {
  return <Icon {...props}><path d="m3 10 9-7 9 7v10H5V10" /><path d="M9 20v-6h6v6" /></Icon>;
}

export function ReviewIcon(props: IconProps) {
  return <Icon {...props}><path d="M9 11h8M9 15h5" /><path d="M5 4h14v16H5z" /><path d="m3 8 2 2 4-4" /></Icon>;
}

export function CalendarIcon(props: IconProps) {
  return <Icon {...props}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></Icon>;
}

export function HealthIcon(props: IconProps) {
  return <Icon {...props}><path d="M3 12h4l2-6 4 12 2-6h6" /></Icon>;
}

export function ArrowIcon(props: IconProps) {
  return <Icon {...props}><path d="M5 12h14M14 7l5 5-5 5" /></Icon>;
}

export function MailIcon(props: IconProps) {
  return <Icon {...props}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></Icon>;
}

export function TasksIcon(props: IconProps) {
  return <Icon {...props}><path d="m4 7 2 2 4-4M4 14l2 2 4-4" /><path d="M12 7h8M12 14h8M4 20h16" /></Icon>;
}

export function AnnouncementsIcon(props: IconProps) {
  return <Icon {...props}><path d="M4 11v4M7 9v8l10 3V6L7 9Z" /><path d="M17 9.5a3 3 0 0 1 0 7" /></Icon>;
}

export function MoreIcon(props: IconProps) {
  return <Icon {...props}><circle cx="5" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1" fill="currentColor" stroke="none" /></Icon>;
}
