export function BrandLogoMark({
 size = 'md',
 className = ''
}: {
 size?: 'sm' | 'md' | 'lg';
 className?: string;
}) {
 const dim =
  size === 'sm' ? 'h-8 w-8 rounded-lg p-1' :
  size === 'lg' ? 'h-10 w-10 rounded-xl p-1' :
  'h-9 w-9 rounded-xl p-1';
 return (
  <span className={`tl-logo-badge ${dim} ${className}`.trim()} aria-hidden="true">
   <img
    src="/images/rti-logo-mark.png"
    alt=""
    width={64}
    height={64}
    className="h-full w-full object-contain"
   />
  </span>
 );
}

export function BrandLogoFull({ className = 'h-10 w-auto' }: { className?: string }) {
 return (
  <img
   src="/images/rti-logo-full.png"
   alt="RTI Institute"
   width={160}
   height={129}
   className={className}
  />
 );
}
