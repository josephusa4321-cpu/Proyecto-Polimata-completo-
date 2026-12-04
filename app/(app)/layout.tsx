import Link from "next/link";
import { Navegacion } from "@/components/Navegacion";
import { Icono } from "@/components/Iconos";
import { salir } from "@/app/acciones";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))] sm:px-6 md:pb-12">
      <header className="mb-7 flex items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2.5 rounded-full bg-panel py-1.5 pl-1.5 pr-4 shadow-[0_1px_2px_rgb(17_19_24/0.05)]">
          <span className="grid size-8 place-items-center rounded-full bg-oro text-sm font-bold text-white">P</span>
          <span className="text-[15px] font-bold tracking-tight text-texto">Polímata</span>
        </Link>
        <div className="hidden md:block"><Navegacion /></div>
        <form action={salir}>
          <button className="grid size-10 place-items-center rounded-full bg-panel text-suave shadow-[0_1px_2px_rgb(17_19_24/0.05)] transition hover:text-texto" aria-label="Salir">
            <Icono nombre="salir" className="size-4" />
          </button>
        </form>
      </header>
      <div className="md:hidden"><Navegacion /></div>
      {children}
    </div>
  );
}
