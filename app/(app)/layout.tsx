import { Navegacion } from "@/components/Navegacion";
import { salir } from "@/app/acciones";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-4 md:pb-10">
      <header className="mb-5 flex items-center justify-between gap-2">
        <span className="text-lg font-bold text-marca">Polímata</span>
        <div className="hidden md:block"><Navegacion /></div>
        <form action={salir}><button className="text-xs text-zinc-500 hover:text-zinc-800">Salir</button></form>
      </header>
      <div className="md:hidden"><Navegacion /></div>
      {children}
    </div>
  );
}
