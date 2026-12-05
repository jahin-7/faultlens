import type { Metadata } from "next";

import { Landing } from "@/components/landing/Landing";

export const metadata: Metadata = {
  title: { absolute: "FaultLens · machine-failure risk from six readings" },
};

export default function HomePage() {
  return <Landing />;
}
