import type { Metadata } from "next";

import LostSimHelpPanel from "../components/LostSimHelpPanel";

export const metadata: Metadata = {
  title: "Lost or stolen phone or SIM | Zoiko Mobile",
  description: "How to contact Zoiko Mobile if your phone or SIM is lost or stolen. No sign-in needed.",
};

export default function LostOrStolenSimPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="mb-4 text-2xl font-extrabold text-[#0D1935]">Lost or stolen phone or SIM</h1>
      <LostSimHelpPanel />
    </main>
  );
}
