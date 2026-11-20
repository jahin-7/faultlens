import { MachineDetail } from "@/components/pages/MachineDetail";
import { DEMO_MACHINES } from "@/lib/demo";

// The sample fleet is fixed, so every machine page is known at build time.
export function generateStaticParams() {
  return DEMO_MACHINES.map((m) => ({ id: m.id }));
}

export default async function MachinePage({ params }: PageProps<"/machines/[id]">) {
  const { id } = await params;
  return <MachineDetail id={id} />;
}
