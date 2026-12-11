import type { Metadata } from "next";

import HolidaySale from "./HolidaySale";

export const metadata: Metadata = {
  title: "Christmas offer: 40% off your first 3 months | Zoiko Mobile",
  description:
    "Unwrap 40% off your first 3 months on selected personal 30-day SIM-only plans. Keep your number. Order by 10 January 2027.",
};

export default function Page() {
  return <HolidaySale />;
}
