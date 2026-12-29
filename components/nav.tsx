"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { ArrowLeftRight, Download, LayoutDashboard, LogOut, Moon, PiggyBank, PlusCircle, Settings, Sparkles, SlidersHorizontal, Sun, Target, Wallet } from "lucide-react";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { api } from "./store";

const main = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/registrar", label: "Registrar", icon: PlusCircle },
  { href: "/movimientos", label: "Movimientos", icon: ArrowLeftRight },
  { href: "/patrones", label: "Patrones e IA", icon: Sparkles },
];
const plan = [
  { href: "/ahorros", label: "Ahorros y fondos", icon: PiggyBank },
  { href: "/presupuestos", label: "Presupuestos", icon: Target },
  { href: "/reglas", label: "Topes y reglas", icon: SlidersHorizontal },
];
const system = [
  { href: "/importar", label: "Importar", icon: Download },
  { href: "/ajustes", label: "Ajustes", icon: Settings },
];

export const NAV_ITEMS = [...main, ...plan, ...system];

function Group({ label, items }: { label?: string; items: typeof main }) {
  const path = usePathname();
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarGroup>
      {label && <SidebarGroupLabel>{label}</SidebarGroupLabel>}
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map(({ href, label, icon: Icon }) => (
            <SidebarMenuItem key={href}>
              <SidebarMenuButton asChild isActive={path === href} tooltip={label}>
                <Link href={href} onClick={() => setOpenMobile(false)}><Icon />{label}</Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

export function Nav() {
  const { resolvedTheme, setTheme } = useTheme();
  const router = useRouter();
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-1.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Wallet className="size-4" /></div>
          <div className="grid leading-tight group-data-[collapsible=icon]:hidden">
            <span className="text-sm font-semibold">Mis Finanzas</span>
            <span className="text-xs text-muted-foreground">Control personal</span>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <Group items={main} />
        <Group label="Planificación" items={plan} />
        <Group label="Sistema" items={system} />
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} tooltip="Cambiar tema">
              <Sun className="dark:hidden" /><Moon className="hidden dark:block" />
              <span>Cambiar tema</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Cerrar sesión" onClick={async () => { await api("/api/auth/logout", "POST").catch(() => null); router.push("/login"); }}>
              <LogOut /><span>Cerrar sesión</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
