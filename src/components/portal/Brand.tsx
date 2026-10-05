export function Brand({ light }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`font-serif text-3xl font-bold tracking-tight ${light ? "text-primary-foreground" : "text-primary"}`}>ROOH</span>
      <span className={`border-l pl-3 text-[10px] leading-tight font-semibold tracking-[0.2em] uppercase ${light ? "border-primary-foreground/30 text-primary-foreground/70" : "border-border text-muted-foreground"}`}>International<br />School</span>
    </div>
  );
}
