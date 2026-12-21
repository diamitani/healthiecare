export const HEALTHIE_LOGO_SRC = '/assets/aistudio/healthiecarelogo_d9c94b60.png';

interface HealthieLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_STYLES = {
  sm: {
    frame: 'h-7 w-[112px]',
    img: 'w-[134px]',
  },
  md: {
    frame: 'h-9 w-[144px]',
    img: 'w-[172px]',
  },
  lg: {
    frame: 'h-11 w-[176px]',
    img: 'w-[210px]',
  },
} as const;

export default function HealthieLogo({ size = 'md', className = '' }: HealthieLogoProps) {
  const styles = SIZE_STYLES[size];
  return (
    <span
      className={`relative inline-block overflow-hidden align-middle shrink-0 ${styles.frame} ${className}`}
    >
      <img
        src={HEALTHIE_LOGO_SRC}
        alt="Healthie"
        draggable={false}
        className={`pointer-events-none absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2 select-none ${styles.img}`}
      />
    </span>
  );
}
