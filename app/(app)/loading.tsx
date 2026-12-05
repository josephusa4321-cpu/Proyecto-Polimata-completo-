/**
 * Esqueleto mientras carga una pantalla. Sin este archivo, al tocar una pestaña
 * la app no muestra nada hasta tener todos los datos y además Next no precarga
 * las rutas dinámicas. Con él, el cambio de pantalla es inmediato.
 */
export default function Cargando() {
  return (
    <main className="space-y-5" aria-busy="true" aria-label="Cargando">
      <div className="space-y-2">
        <div className="h-3 w-24 animate-pulse rounded-full bg-panel-3" />
        <div className="h-9 w-56 animate-pulse rounded-2xl bg-panel-3" />
      </div>
      <div className="tarjeta space-y-3">
        <div className="h-3 w-28 animate-pulse rounded-full bg-panel-3" />
        <div className="h-10 w-48 animate-pulse rounded-2xl bg-panel-3" />
        <div className="grid grid-cols-3 gap-3 pt-2">
          {[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-panel-2" />)}
        </div>
      </div>
      <div className="tarjeta space-y-3">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-12 animate-pulse rounded-2xl bg-panel-2" />)}
      </div>
    </main>
  );
}
