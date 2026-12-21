import type { Metadata } from "next";
import TalkToOurTeam from "./TalkToOurTeam";

export const metadata: Metadata = {
  title: "Talk to Our Team | Zoiko Mobile UK",
  description:
    "Tell us what your business needs. We’ll connect you with the right Zoiko specialist.",
};

export default function TalkToOurTeamPage() {
  return <TalkToOurTeam />;
}
