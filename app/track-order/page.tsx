import type { Metadata } from "next";
import TrackOrder from "./TrackOrder";

export const metadata: Metadata = {
  title: "Track your order | Zoiko Mobile UK",
  description: "Check the status of your Zoiko Mobile device or SIM order, and find help with your delivery.",
};

export default function Page() {
  return <TrackOrder />;
}
