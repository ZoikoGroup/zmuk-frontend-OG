import type { Metadata } from "next";
import DeliveryInformation from "./DeliveryInformation";

export const metadata: Metadata = {
  title: "Delivery Information | Zoiko Mobile UK",
  description:
    "Find out how we deliver SIMs and devices, what happens after you order and where to get help.",
};

export default function DeliveryInformationPage() {
  return <DeliveryInformation />;
}
