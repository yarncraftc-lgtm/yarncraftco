import { cn } from "@/lib/utils";

interface YarnCraftMarkProps {
  className?: string;
}

/**
 * Bespoke YarnCraftCo brand emblem:
 * Botanical sage rounded badge with subtle stitched frame, woven yarn ball,
 * and diagonal crochet hook.
 */
export function YarnCraftMark({ className }: YarnCraftMarkProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("h-8 w-8 shrink-0", className)}
    >
      <defs>
        <linearGradient id="yc-badge-grad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D44D7A" />
          <stop offset="100%" stopColor="#8C2449" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#yc-badge-grad)" />
      <rect
        x="3"
        y="3"
        width="34"
        height="34"
        rx="8.5"
        stroke="#FDF9FA"
        strokeOpacity="0.32"
        strokeWidth="1"
        strokeDasharray="2.5 2.5"
      />
      {/* Yarn ball outline */}
      <circle cx="19.5" cy="20.5" r="9.2" stroke="#FDF9FA" strokeWidth="2.1" />
      {/* Woven yarn strands */}
      <path
        d="M12.2 16.5C15.5 14.8 22.8 15.2 27.6 18.6"
        stroke="#FDF9FA"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M10.8 21.8C15.2 20 22.4 20.6 28.1 24.1"
        stroke="#FCE8EF"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeOpacity="0.92"
      />
      <path
        d="M14.8 28.4C17.2 24.4 20.6 19.2 24.6 13"
        stroke="#FCE8EF"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
      {/* Diagonal crochet hook */}
      <path
        d="M29.6 10.6L14 26.2"
        stroke="#FDF9FA"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M29.6 10.6C30.8 9.4 32.1 10.2 31.3 11.7"
        stroke="#FDF9FA"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface YarnCraftBrandProps {
  name?: string;
  markClassName?: string;
  textClassName?: string;
}

export function YarnCraftBrand({
  name = "YarnCraftCo",
  markClassName,
  textClassName,
}: YarnCraftBrandProps) {
  const isDefault = name.trim().toLowerCase() === "yarncraftco";
  return (
    <span className="inline-flex items-center gap-2.5">
      <YarnCraftMark className={markClassName} />
      <span
        className={cn(
          "font-serif text-xl font-bold tracking-tight sm:text-2xl",
          textClassName,
        )}
      >
        {isDefault ? (
          <>
            <span className="text-[#241A1E]">YarnCraft</span>
            <span className="text-[#D44D7A]">Co</span>
          </>
        ) : (
          <span className="text-[#D44D7A]">{name}</span>
        )}
      </span>
    </span>
  );
}
