import { Nav } from "@/components/nav";
import { PageTitle } from "@/components/page";
import { StoreProvider } from "@/components/store";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider>
      <SidebarProvider>
        <Nav />
        <SidebarInset className="min-w-0">
          <PageTitle />
          <StoreProvider>
            <main className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-6">{children}</main>
          </StoreProvider>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
