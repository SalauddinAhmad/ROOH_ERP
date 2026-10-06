import logo from "@/assets/rooh-international-school-logo.png.asset.json";

/** Official ROOH International School logo. `light` renders it white for dark surfaces. */
export function Brand({ light, className = "h-11" }: { light?: boolean; className?: string }) {
  return (
    <img
      src={logo.url}
      alt="ROOH International School"
      className={`w-auto ${className} ${light ? "brightness-0 invert" : ""}`}
    />
  );
}
