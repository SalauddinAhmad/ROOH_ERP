import logoAsset from "@/assets/rooh-international-school-logo.png.asset.json";

const logo = { url: logoAsset.url };

/** Official ROOH International School logo. `light` renders it white for dark surfaces. */
export function Brand({ light, className = "h-11" }: { light?: boolean; className?: string }) {
  return (
    <img
      src={logo.url}
      alt="ROOH International School"
      className={`block w-auto max-w-full self-start object-contain object-left ${className} ${light ? "brightness-0 invert" : ""}`}
    />
  );
}

/**
 * Developer credit shown on every screen: login page, app sidebar (under
 * "Sign out") and the phone footer. `dark` is for brand-teal surfaces,
 * `light` for card/background surfaces.
 */
export function PoweredBy({ variant = "dark", className = "" }: { variant?: "dark" | "light"; className?: string }) {
  const dark = variant === "dark";
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full border px-1.5 py-1.5 pr-3.5 transition-colors ${
        dark
          ? "border-cream/15 bg-primary-foreground/[0.06] hover:border-brand/50"
          : "border-primary/12 bg-card hover:border-brand/50"
      } ${className}`}
    >
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-gradient text-[0.6rem] font-black text-brand-foreground shadow-brand-glow">
        P
      </span>
      <span className={`text-[0.58rem] font-semibold uppercase tracking-[0.18em] ${dark ? "text-cream/50" : "text-muted-foreground"}`}>
        Powered by
      </span>
      <span className={`font-display text-[0.78rem] font-bold tracking-wide whitespace-nowrap ${dark ? "text-cream" : "text-primary"}`}>
        Pixobiz <span className="text-brand">Digital</span>
      </span>
    </div>
  );
}
