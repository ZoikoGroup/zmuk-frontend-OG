import { redirect } from "next/navigation";

// The old "My Orders" page is replaced by the single order-tracking route (ZMUK-DEL-TRK-001).
// Old links and bookmarks land on /track-order. The previous page component is still in ./OrdersClient.tsx (unused).
export default function Page() {
  redirect("/track-order");
}
