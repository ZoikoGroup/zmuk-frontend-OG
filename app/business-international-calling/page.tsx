import type { Metadata } from "next";
import BusinessInternationalCalling from "./BusinessInternationalCalling";

export const metadata: Metadata = {
  title: "International Calling for Business | Zoiko Mobile UK",
  description:
    "See how your business can call overseas numbers from the UK, with clear rates and options for your team.",
};

export default function BusinessInternationalCallingPage() {
  return <BusinessInternationalCalling />;
}
