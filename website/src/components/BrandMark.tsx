import clsx from 'clsx';

/** A brand's uploaded logo, or its first two letters when no logo has been uploaded. */
export function BrandMark({ make, logo, className }: { make: string; logo?: string; className?: string }) {
  return (
    <span className={clsx('grid h-12 w-12 flex-none place-items-center overflow-hidden rounded-xl bg-surface-sunken text-lg font-extrabold text-navy', logo && 'bg-white ring-1 ring-line', className)}>
      {logo ? <img src={logo} alt="" className="h-full w-full object-contain p-1.5" loading="lazy" /> : make.slice(0, 2).toUpperCase()}
    </span>
  );
}
