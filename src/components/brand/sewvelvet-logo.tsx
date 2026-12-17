import { cn } from "@/lib/utils";

interface SewVelvetMarkProps {
  className?: string;
}

/**
 * Bespoke SewVelvet brand emblem:
 * Terracotta rounded badge with subtle stitched frame, diagonal sewing needle,
 * and flowing velvet S-thread curve.
 */
export function SewVelvetMark({ className }: SewVelvetMarkProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("h-8 w-8 shrink-0", className)}
    >
      <defs>
        <linearGradient id="sv-badge-grad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C2593F" />
          <stop offset="100%" stopColor="#8A3724" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#sv-badge-grad)" />
      <rect
        x="3"
        y="3"
        width="34"
        height="34"
        rx="8.5"
        stroke="#F7F5F2"
        strokeOpacity="0.32"
        strokeWidth="1"
        strokeDasharray="2.5 2.5"
      />
      {/* Flowing velvet thread forming an S-ribbon */}
      <path
        d="M27.5 13.5C27.5 10.7 24.4 9.5 20.5 9.5C16.5 9.5 13.5 11.4 13.5 14.3C13.5 17.5 17.3 18.6 20.8 19.7C24.3 20.8 27 22.1 27 25.4C27 28.6 23.7 30.5 19.6 30.5C15.8 30.5 12.8 29 12.5 26.2"
        stroke="#F7F5F2"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      {/* Delicate diagonal sewing needle */}
      <path
        d="M29.2 10.8L11.2 28.8"
        stroke="#F5E8E2"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity="0.9"
      />
      {/* Needle eye */}
      <circle cx="27.2" cy="12.8" r="1.4" fill="#8A3724" stroke="#F7F5F2" strokeWidth="1.1" />
    </svg>
  );
}

interface SewVelvetBrandProps {
  name?: string;
  markClassName?: string;
  textClassName?: string;
}

export function SewVelvetBrand({
  name = "SewVelvet",
  markClassName,
  textClassName,
}: SewVelvetBrandProps) {
  const isDefault = name.trim().toLowerCase() === "sewvelvet";
  return (
    <span className="inline-flex items-center gap-2.5">
      <SewVelvetMark className={markClassName} />
      <span
        className={cn(
          "font-serif text-xl font-bold tracking-tight sm:text-2xl",
          textClassName,
        )}
      >
        {isDefault ? (
          <>
            <span className="text-[#1F1D1B]">Sew</span>
            <span className="text-[#C2593F]">Velvet</span>
          </>
        ) : (
          <span className="text-[#C2593F]">{name}</span>
        )}
      </span>
    </span>
  );
}
