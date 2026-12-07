"use client";

import Image from "next/image";
import { BRAND } from "@/config/brand";

export default function Loading() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center">
      <Image src={BRAND.logoSrc} alt={BRAND.logoAlt} width={160} height={113} className="h-auto w-36 object-contain" />
      <div className="mt-4 h-1 w-24 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full w-1/2 animate-pulse bg-brand" />
      </div>
    </div>
  );
}
