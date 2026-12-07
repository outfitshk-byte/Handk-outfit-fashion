import Image from "next/image";
import { cn } from "@/lib/utils";
import { BRAND } from "@/config/brand";

export function BrandLogo({ className, width = 148, compact = false, imageClassName }) {
  return (
    <div className={cn("flex items-center", className)}>
      <Image
        src={BRAND.logoSrc}
        alt={BRAND.logoAlt}
        width={width}
        height={Math.round(width * 0.56)}
        className={cn(
          "h-auto w-full object-contain",
          !imageClassName && (compact ? "max-h-11" : "max-h-16"),
          imageClassName
        )}
        priority
      />
    </div>
  );
}
