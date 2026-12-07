import Image from "next/image";
import Link from "next/link";
import { BRAND } from "@/config/brand";
import { ROUTES } from "@/constants/routes";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <Image src={BRAND.logoSrc} alt={BRAND.logoAlt} width={180} height={127} className="h-auto w-40 object-contain" />
      <h1 className="mt-6 font-display text-4xl tracking-wide">404</h1>
      <p className="mt-2 text-sm text-secondary">This aisle does not exist.</p>
      <Link href={ROUTES.dashboard} className="mt-4 text-sm text-brand">
        Back to dashboard
      </Link>
    </div>
  );
}
