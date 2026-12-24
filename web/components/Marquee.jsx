/**
 * CSS-only infinite marquee strip (no client JS, safe in edge/static renders).
 *
 * The item list is rendered twice so the `-50%` keyframe loops seamlessly; the
 * duplicate copy is hidden from assistive tech, taken out of the tab order and
 * marked `inert`. The strip pauses on hover/focus so cards stay clickable and
 * falls back to a plain horizontal scroller under `prefers-reduced-motion`.
 */
export default function Marquee({
  items,
  renderItem,
  label,
  className = "",
  duration = 48,
  delay = 0,
  reverse = false,
}) {
  if (!Array.isArray(items) || items.length === 0) return null;

  const style = {
    "--marquee-duration": `${duration}s`,
    "--marquee-delay": `${-Math.abs(delay)}s`,
    "--marquee-direction": reverse ? "reverse" : "normal",
  };

  return (
    <div className={`marquee ${className}`.trim()} role="region" aria-label={label} style={style}>
      <div className="marquee-track">
        {[false, true].map((isDuplicate) => (
          <div
            key={isDuplicate ? "dup" : "orig"}
            className="marquee-group"
            aria-hidden={isDuplicate ? "true" : undefined}
            inert={isDuplicate ? "" : undefined}
          >
            {items.map((item, index) => renderItem(item, index, isDuplicate))}
          </div>
        ))}
      </div>
    </div>
  );
}
