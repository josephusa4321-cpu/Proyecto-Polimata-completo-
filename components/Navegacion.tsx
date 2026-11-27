"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ENLACES = [
  { href: "/", texto: "Hoy", icono: "☀️" },
  { href: "/finanzas", texto: "Finanzas", icono: "💰" },
  { href: "/habitos", texto: "Hábitos", icono: "✅" },
  { href: "/estudio", texto: "Estudio", icono: "📚" },
];

export function Navegacion() {
  const ruta = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-zinc-200 bg-white/95 backdrop-blur md:static md:border-0 md:bg-transparent">
      <ul className="mx-auto flex max-w-3xl justify-around md:justify-start md:gap-1">
        {ENLACES.map((e) => {
          const activo = e.href === "/" ? ruta === "/" : ruta.startsWith(e.href);
          return (
            <li key={e.href}>
              <Link
                href={e.href}
                className={`flex flex-col items-center px-3 py-2 text-[11px] md:flex-row md:gap-1.5 md:rounded-lg md:text-sm ${
                  activo ? "font-semibold text-marca md:bg-marca-claro" : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                <span className="text-lg md:text-base">{e.icono}</span>
                {e.texto}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
