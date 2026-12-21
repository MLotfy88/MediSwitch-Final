import Link from "next/link";
import { formatPrice } from "../lib/site";

export default function DrugCard({ drug }) {
  return (
    <Link href={`/drug/${drug.id}`} className="card">
      <div className="name">{drug.trade_name}</div>
      <div className="ar-name">{drug.arabic_name}</div>
      {drug.company ? <div className="meta">{drug.company}</div> : null}
      <div className="price-row">
        <span className="price-now">
          {formatPrice(drug.price)} <span className="egp">ج.م</span>
        </span>
        {drug.old_price && Number(drug.old_price) > 0 ? (
          <span className="price-old">{formatPrice(drug.old_price)}</span>
        ) : null}
      </div>
    </Link>
  );
}
