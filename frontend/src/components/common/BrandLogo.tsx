interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 34, className = '' }: BrandLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" fill="#2563EB" />
      <path
        d="M9 11.5C9 10.1193 10.1193 9 11.5 9H17.5C18.8807 9 20 10.1193 20 11.5V26C20 25.1716 19.3284 24.5 18.5 24.5H11.5C10.1193 24.5 9 23.3807 9 22V11.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M27 11.5C27 10.1193 25.8807 9 24.5 9H19.5C18.6716 9 18 9.67157 18 10.5V26C18 25.1716 18.6716 24.5 19.5 24.5H24.5C25.8807 24.5 27 23.3807 27 22V11.5Z"
        fill="#DBEAFE"
      />
      <circle cx="25.5" cy="11.5" r="3.5" fill="#F59E0B" />
    </svg>
  );
}
