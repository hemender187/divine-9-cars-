import clsx from 'clsx';
import logoUrl from '@/assets/logo.webp';

export { logoUrl };

/** The round D9 medallion brand mark (public/images/logo.png, transparent background). */
export function LogoMark({ size = 46 }: { size?: number; dark?: boolean }) {
  return (
    <img src={logoUrl} alt="" width={size} height={size} decoding="async"
      className="flex-none rounded-full object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.25)] transition-transform duration-500 group-hover/logo:rotate-[8deg]"
      style={{ width: size, height: size }} />
  );
}

export function Logo({ onNavy = false, className, size }: { onNavy?: boolean; className?: string; size?: number }) {
  return (
    <span className={clsx('group/logo flex items-center gap-2.5', className)}>
      <LogoMark dark={onNavy} size={size} />
      <span className="flex flex-col leading-none">
        <span className={clsx('text-[10px] font-bold tracking-[0.18em]', onNavy ? 'text-[#D9BC78]' : 'text-[#A8823C]')}>THE DIVINE</span>
        <span className={clsx('text-lg font-extrabold tracking-tight', onNavy ? 'text-white' : 'text-navy')}>9 CARS</span>
      </span>
    </span>
  );
}
