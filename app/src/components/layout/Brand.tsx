import Image from 'next/image';

export function Brand() {
  return (
    <span className="inline-flex shrink-0 items-center gap-2 text-lg font-bold tracking-[-0.045em] text-foreground sm:text-xl">
      <Image src="/dreamforge.svg" alt="" width={32} height={36} className="w-7 sm:w-8" />
      DreamForge
    </span>
  );
}
