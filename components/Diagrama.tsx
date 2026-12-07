"use client";
import { memo, useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Dibuja un diagrama Mermaid (flujo, línea de tiempo, mapa mental…) a partir de su texto.
 * La librería se carga solo cuando hay un diagrama en pantalla. Si el código tiene un
 * error, se muestra tal cual para que no se pierda nada.
 */
export const Diagrama = memo(function Diagrama({ codigo }: { codigo: string }) {
  const id = `d${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [svg, setSvg] = useState<string | null>(null);
  const [fallo, setFallo] = useState(false);
  const [grande, setGrande] = useState(false);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const { default: mermaid } = await import("mermaid");
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "base",
          fontFamily: "var(--font-jakarta), system-ui, sans-serif",
          themeVariables: {
            primaryColor: "#fff1eb",
            primaryBorderColor: "#f2582a",
            primaryTextColor: "#15171c",
            secondaryColor: "#eef4fd",
            tertiaryColor: "#f5f6f8",
            lineColor: "#5d6370",
            fontSize: "15px",
          },
        });
        const { svg } = await mermaid.render(id, codigo.trim());
        if (vivo) setSvg(svg);
      } catch {
        if (vivo) setFallo(true);
        document.getElementById(id)?.remove(); // mermaid deja un nodo de error suelto
      }
    })();
    return () => {
      vivo = false;
    };
  }, [codigo, id]);

  useEffect(() => {
    if (!grande) return;
    const cerrar = (e: KeyboardEvent) => e.key === "Escape" && setGrande(false);
    document.addEventListener("keydown", cerrar);
    return () => document.removeEventListener("keydown", cerrar);
  }, [grande]);

  if (fallo)
    return (
      <pre className="overflow-x-auto rounded-xl bg-panel-2 p-3 font-mono text-[13px] leading-relaxed text-texto">
        <code>{codigo}</code>
      </pre>
    );
  if (!svg) return <div className="h-40 animate-pulse rounded-2xl bg-panel-2" aria-label="Dibujando diagrama" />;
  // Se encoge para caber en el panel, pero no por debajo del 60 % de su tamaño natural
  // (si no, la letra queda ilegible). Lo que no cabe se desliza de lado.
  const natural = Number(svg.match(/viewBox="[\d.-]+ [\d.-]+ ([\d.]+)/)?.[1]) || 0;
  const minimo = Math.round(Math.min(natural, 760) * 0.6);
  return (
    <>
      <button type="button" onClick={() => setGrande(true)} aria-label="Ver el diagrama en grande"
        className="group block w-full rounded-2xl border border-linea bg-panel p-3 text-left">
        <figure
          style={{ "--minimo": `${minimo}px` } as React.CSSProperties}
          className="overflow-x-auto [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:w-full [&_svg]:min-w-(--minimo)"
          // Mermaid en modo estricto limpia el SVG con DOMPurify.
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <span className="mt-1 block text-right text-xs text-tenue group-hover:text-texto">⤢ Toca para ver en grande</span>
      </button>
      {grande &&
        // En el <body>: así ninguna tarjeta animada lo deja atrapado adentro.
        createPortal(
          <div role="dialog" aria-modal="true" aria-label="Diagrama en grande" className="fixed inset-0 z-50 flex flex-col bg-panel">
            <div className="flex shrink-0 items-center justify-between border-b border-linea px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))]">
              <span className="text-xs text-tenue">Desliza o pellizca para ampliar</span>
              <button type="button" onClick={() => setGrande(false)} className="boton px-4 py-2">✕ Cerrar</button>
            </div>
            <div
              style={{ "--natural": `${natural}px` } as React.CSSProperties}
              className="min-h-0 flex-1 overflow-auto p-4 [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:w-(--natural) [&_svg]:max-w-none"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          </div>,
          document.body,
        )}
    </>
  );
});
