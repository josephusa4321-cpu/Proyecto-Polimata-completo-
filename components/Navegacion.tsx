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
    <nav aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:px-0 md:pb-0">
      <ul className="mx-auto grid max-w-md grid-cols-4 gap-1 rounded-[1.6rem] bg-panel/95 p-1.5 shadow-[0_12px_32px_-12px_rgb(17_19_24/0.3)] backdrop-blur md:flex md:max-w-none md:rounded-full md:bg-panel md:shadow-[0_1px_2px_rgb(17_19_24/0.05)]">
        {ENLACES.map((e) => {
          const activo = e.href === "/" ? ruta === "/" : ruta.startsWith(e.href) || (e.href === "/finanzas" && ruta.startsWith("/informes"));
          return (
            <li key={e.href}>
              <Link
                href={e.href}
                aria-current={activo ? "page" : undefined}
                className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-[1.2rem] px-2 py-1.5 text-[11px] font-semibold transition active:scale-95 md:min-h-0 md:flex-row md:gap-2 md:rounded-full md:px-4 md:py-2.5 md:text-sm md:font-medium ${
                  activo ? "bg-texto text-white" : "text-suave hover:bg-panel-2 hover:text-texto"
                }`}
              >
                <Icono nombre={e.icono} className="size-5 md:size-[18px]" />
                <span>{e.texto}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
