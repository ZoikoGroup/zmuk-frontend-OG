import type { Metadata } from "next";

import HolidaySale from "./HolidaySale";

const TITLE = "Mobile Plan Offer: Save 40% for 3 Months | Zoiko Mobile UK";
const DESCRIPTION =
  "Save 40% on your first 3 billing months with Zoiko Mobile UK. Explore mobile plans and enjoy introductory savings on your mobile service.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function Page() {
  return <HolidaySale />;
}
