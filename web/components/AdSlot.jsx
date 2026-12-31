/**
 * Empty server-rendered placeholder for a manual ad placement.
 *
 * It carries no ad markup and no per-request ad decision, so pre-rendered
 * pages stay identical for every visitor. The empty div collapses to zero
 * height; after page load the client-side runtime (components/AutoAds.jsx)
 * reads the admin-managed config and fills only active, targeted slots.
 */
export default function AdSlot({ slot }) {
  return <div data-ad-slot={slot} />;
}
