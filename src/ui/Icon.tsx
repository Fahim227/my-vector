export function Icon({
  name,
  fill,
  spin,
  className,
}: {
  name: string;
  fill?: boolean;
  spin?: boolean;
  className?: string;
}) {
  const cls = ["bud-icon", fill && "bud-icon--fill", spin && "spin", className]
    .filter(Boolean)
    .join(" ");
  return (
    <span className={cls} aria-hidden="true">
      {name}
    </span>
  );
}
