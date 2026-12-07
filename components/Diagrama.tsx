"use client";
import { memo, useEffect, useId, useState } from "react";

/**
 * Dibuja un diagrama Mermaid (flujo, línea de tiempo, mapa mental…) a partir de su texto.
 * La librería se carga solo cuando hay un diagrama en pantalla. Si el código tiene un
 * error, se muestra tal cual para que no se pierda nada.
 */
export const Diagrama = memo(function Diagrama({ codigo }: { codigo: string }) {
  const id = `d${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [svg, setSvg] = useState<string | null>(null);
  const [fallo, setFallo] = useState(false);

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

  if (fallo)
    return (
      <pre className="overflow-x-auto rounded-xl bg-panel-2 p-3 font-mono text-[13px] leading-relaxed text-texto">
        <code>{codigo}</code>
      </pre>
    );
  if (!svg) return <div className="h-40 animate-pulse rounded-2xl bg-panel-2" aria-label="Dibujando diagrama" />;
  // Un diagrama ancho (línea de tiempo) no se encoge hasta ser ilegible: conserva su ancho
  // natural (hasta 760 px) y se desliza de lado en el celular.
  const ancho = Math.min(760, Number(svg.match(/viewBox="[\d.-]+ [\d.-]+ ([\d.]+)/)?.[1]) || 0);
  return (
    <figure
      style={{ "--ancho": `${ancho}px` } as React.CSSProperties}
      className="overflow-x-auto rounded-2xl border border-linea bg-panel p-3 [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:min-w-(--ancho)"
      // Mermaid en modo estricto limpia el SVG con DOMPurify.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
});
