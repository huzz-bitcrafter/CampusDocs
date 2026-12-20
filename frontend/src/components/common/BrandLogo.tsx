interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 34, className = '' }: BrandLogoProps) {
  return (
    <img
      src="/favicon.svg"
      alt=""
      width={size}
      height={size}
      className={className}
    />
  );
}
