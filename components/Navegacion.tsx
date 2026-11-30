"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icono, type NombreIcono } from "./Iconos";

const ENLACES: { href: string; texto: string; icono: NombreIcono }[] = [
  { href: "/", texto: "Hoy", icono: "hoy" },
  { href: "/finanzas", texto: "Dinero", icono: "finanzas" },
  { href: "/estudio", texto: "Estudio", icono: "estudio" },
  { href: "/habitos", texto: "Hábitos", icono: "habitos" },
];

export function Navegacion() {
  const ruta = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 md:static md:inset-auto md:px-0">
      <ul className="flex gap-1 rounded-full bg-panel p-1.5 shadow-[0_12px_32px_-12px_rgb(17_19_24/0.25)] md:shadow-[0_1px_2px_rgb(17_19_24/0.05)]">
        {ENLACES.map((e) => {
          const activo = e.href === "/" ? ruta === "/" : ruta.startsWith(e.href) || (e.href === "/finanzas" && ruta.startsWith("/informes"));
          return (
            <li key={e.href}>
              <Link
                href={e.href}
                aria-current={activo ? "page" : undefined}
                className={`flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium transition ${
                  activo ? "bg-texto text-white" : "text-suave hover:bg-panel-2 hover:text-texto"
                }`}
              >
                <Icono nombre={e.icono} className="size-[18px]" />
                <span className={activo ? "" : "sr-only sm:not-sr-only"}>{e.texto}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
