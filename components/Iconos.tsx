/** Íconos de línea propios (trazo 1.75) para que la app no dependa de emojis en la navegación. */
const RUTAS = {
  hoy: "M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
  finanzas: "M3 7.5A2.5 2.5 0 0 1 5.5 5h12A2.5 2.5 0 0 1 20 7.5V9h-4a3 3 0 0 0 0 6h4v1.5a2.5 2.5 0 0 1-2.5 2.5h-12A2.5 2.5 0 0 1 3 16.5v-9ZM16 12h.01M20 9h1v6h-1",
  habitos: "M4 6.5 6 8.5 9.5 5M4 13.5l2 2 3.5-3.5M13 7h7M13 14h7M4 20h16",
  estudio: "M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15H5.5A1.5 1.5 0 0 0 4 20.5v-15ZM20 5.5A1.5 1.5 0 0 0 18.5 4H13v15h5.5a1.5 1.5 0 0 1 1.5 1.5v-15Z",
  salir: "M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l4-4-4-4M14 12H4",
  copiar: "M9 9h10v11H9zM5 15H4V4h11v1",
  camara: "M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
  flecha: "M5 12h14M13 6l6 6-6 6",
} as const;

export type NombreIcono = keyof typeof RUTAS;

export function Icono({ nombre, className = "size-5" }: { nombre: NombreIcono; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={RUTAS[nombre]} />
    </svg>
  );
}
