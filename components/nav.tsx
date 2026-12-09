"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [["/", "Dashboard"], ["/registrar", "Registrar"], ["/movimientos", "Movimientos"], ["/patrones", "Patrones e IA"],
  ["/ahorros", "Ahorros y fondos"], ["/presupuestos", "Presupuestos"], ["/importar", "Importar"], ["/ajustes", "Ajustes"]];

export function Nav() {
  const path = usePathname();
  return (
    <nav>
      <b>Mis Finanzas</b>
      {links.map(([href, label]) => <Link key={href} href={href} className={path === href ? "active" : ""}>{label}</Link>)}
    </nav>
  );
}
