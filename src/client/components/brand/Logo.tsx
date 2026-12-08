import { useApp } from "../../lib/app-state";
import type { LogoVariant } from "../../lib/types";
import { cx } from "../ui";
import { publicUrl } from "../../lib/api";

export function useLogo(variant: LogoVariant) {
  const { brand } = useApp();
  const custom = brand?.logos?.[variant];
  if (custom) return { src: custom.url, custom: true };
  if (variant === "principal" || variant === "transparent") return { src: publicUrl("brand/logo-ck-origem.webp"), custom: false };
  if (variant === "symbol" || variant === "dark") return { src: publicUrl("brand/ck-logo.svg"), custom: false };
  const sym = brand?.logos?.symbol;
  return { src: sym?.url ?? publicUrl("brand/ck-logo.svg"), custom: !!sym };
}

export function LogoMark({ className, variant = "symbol" }: { className?: string; variant?: LogoVariant }) {
  const { src } = useLogo(variant);
  return <img src={src} alt="CK" className={cx("object-contain", className)} draggable={false} />;
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative">
        <div className="glow-purple absolute -inset-3 rounded-full" />
        <LogoMark className="relative size-9" />
      </div>
      {!compact && (
        <div className="leading-none">
          <div className="font-brand text-[15px] tracking-[0.06em] text-white">CK <span className="text-gold">PRODUCT</span> MAKER</div>
          <div className="mt-1 text-[10px] uppercase tracking-[0.28em] text-fg-3">Conscious Knowledge</div>
        </div>
      )}
    </div>
  );
}
