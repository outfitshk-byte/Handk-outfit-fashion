import Image from "next/image";
import { cn } from "@/lib/utils";
import { colorImage, hasColorImages, isUploadedImage, productImage } from "@/lib/product-media";

export function ProductThumb({ product, color, src, className, sizes = "96px", alt }) {
  const resolved =
    src ||
    (color
      ? colorImage(product, color) || (hasColorImages(product) ? "" : productImage(product))
      : productImage(product));
  if (!resolved) {
    return <span className={cn("block bg-surface-2", className)} />;
  }
  const label = alt ?? product?.name ?? "";
  return (
    <span className={cn("relative block overflow-hidden bg-surface-2", className)}>
      {isUploadedImage(resolved) ? (
        <img src={resolved} alt={label} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <Image src={resolved} alt={label} fill className="object-cover" sizes={sizes} />
      )}
    </span>
  );
}
