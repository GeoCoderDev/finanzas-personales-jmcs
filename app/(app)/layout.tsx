import { Nav } from "@/components/nav";
import { StoreProvider } from "@/components/store";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="shell">
      <Nav />
      <StoreProvider><main>{children}</main></StoreProvider>
    </div>
  );
}
