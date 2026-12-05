import { Shell } from "@/components/Shell";

// Every dashboard page sits behind sign-in; Shell sends signed-out visitors to /signin.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <Shell>{children}</Shell>;
}
