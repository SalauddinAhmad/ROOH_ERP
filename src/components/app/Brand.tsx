import logo from "@/assets/rooh-international-school-logo.png.asset.json";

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
