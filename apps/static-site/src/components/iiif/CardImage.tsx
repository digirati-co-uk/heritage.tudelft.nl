export function CardImage({
  src,
  contain = false,
  className,
}: { src?: string; contain?: boolean; className?: string }) {
  return (
    <div className={`cut-corners relative aspect-square w-full shrink-0 bg-zinc-300 ${className ?? ""}`}>
      {src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          className={`absolute inset-0 h-full w-full ${contain ? "object-contain" : "object-cover"} motion-safe:transition-transform motion-safe:duration-700 motion-safe:group-hover:scale-105`}
        />
      ) : null}
    </div>
  );
}
