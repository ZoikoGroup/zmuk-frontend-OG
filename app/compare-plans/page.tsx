import type { Metadata } from "next";

import ComparePlansPage from "./ComparePlansPage";

export const metadata: Metadata = {
  title: "Compare SIM plans | Zoiko Mobile",
  description: "Compare Zoiko Mobile SIM plans side by side. See data, UK calls and texts, EU roaming and prices.",
};

export default function Page() {
  return <ComparePlansPage />;
}
