"use client";
import { useMemo, useState, type ReactNode } from "react";
import { CLASE_ANCHO, estiloAncho, useMermaid } from "./Diagrama";

/** Cambia el texto de una etiqueta, en HTML (<span>) o en SVG (<text> con líneas <tspan>). */
function poner(el: Element, texto: string) {
  const lineas = el.querySelectorAll("tspan");
  if (!lineas.length) {
    el.textContent = texto;
    return;
  }
  lineas[0].textContent = texto;
  for (let i = 1; i < lineas.length; i++) lineas[i].remove();
}

/**
 * Tapa el texto de cada caja con «❓ n» (menos las que ya viste) y devuelve el SVG armado.
 * Se numeran en el orden en que la IA las escribió, que es el orden lógico del diagrama.
 * Las pistas quedan a la vista: el centro del mapa mental, las fechas de la línea de
 * tiempo, los actores de la secuencia y las palabras sobre las flechas.
 */
function tapar(svg: string, vistas: Set<number>, nueva: number | null): { html: string; total: number } {
  const t = document.createElement("template");
  t.innerHTML = svg;
  const raiz = t.content;
  const cajas: { el: Element; textos: Element[] }[] = [];
  // Flujo y mapa mental.
  raiz.querySelectorAll("g.node").forEach((g) => {
    if (g.classList.contains("section-root")) return;
    const l = g.querySelector(".nodeLabel") ?? g.querySelector("text");
    if (l?.textContent?.trim()) cajas.push({ el: g, textos: [l] });
  });
  // Línea de tiempo: los eventos.
  raiz.querySelectorAll(".eventWrapper .timeline-node").forEach((g) => {
    const textos = [...g.querySelectorAll("text")];
    if (textos.length) cajas.push({ el: g, textos });
  });
  // Secuencia: los mensajes.
  raiz.querySelectorAll("text.messageText").forEach((x) => cajas.push({ el: x, textos: [x] }));

  cajas.forEach(({ el, textos }, i) => {
    const n = i + 1;
    el.setAttribute("data-n", String(n));
    if (vistas.has(n)) {
      el.setAttribute("data-vista", "");
      if (n === nueva) el.setAttribute("data-nueva", "");
      return;
    }
    poner(textos[0], `❓ ${n}`);
    textos.slice(1).forEach((x) => poner(x, ""));
  });
  return { html: t.innerHTML, total: cajas.length };
}

/**
 * Diagrama a ciegas: el diagrama de la ficha con cada caja tapada y numerada.
 * Recuerdas qué va en cada una y la tocas para comprobar. Si el diagrama no tiene
 * cajas que tapar (o tiene un error), muestra `siVacio` (por defecto, nada): nunca
 * deja ver la respuesta.
 */
export function DiagramaCiego({ codigo, siVacio = null }: { codigo: string; siVacio?: ReactNode }) {
  const { svg, fallo } = useMermaid(codigo);
  const [vistas, setVistas] = useState<Set<number>>(() => new Set());
  const [nueva, setNueva] = useState<number | null>(null);
  const armado = useMemo(() => (svg ? tapar(svg, vistas, nueva) : null), [svg, vistas, nueva]);

  if (fallo || armado?.total === 0) return siVacio;
  if (!svg || !armado) return <div className="h-40 animate-pulse rounded-2xl bg-panel-2" aria-label="Preparando el diagrama" />;

  const { html, total } = armado;
  const faltan = Array.from({ length: total }, (_, i) => i + 1).filter((n) => !vistas.has(n));
  const ver = (n: number) => {
    if (vistas.has(n)) return;
    setVistas((v) => new Set(v).add(n));
    setNueva(n);
  };

  return (
    <div className="rounded-2xl border border-linea bg-panel p-3">
      <p className="text-sm font-semibold text-texto">🧩 Completa el diagrama</p>
      <p className="text-xs text-suave">Di en voz alta qué va en cada ❓. Luego toca la caja para comprobar.</p>
      <figure
        style={estiloAncho(svg)}
        className={`diagrama-ciego mt-2 ${CLASE_ANCHO}`}
        onClick={(e) => {
          const n = Number((e.target as Element).closest("[data-n]")?.getAttribute("data-n"));
          if (n) ver(n);
        }}
        // Mermaid en modo estricto limpia el SVG con DOMPurify; aquí solo se cambian textos.
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-panel-3">
        <div className="h-full rounded-full bg-menta transition-all" style={{ width: `${((total - faltan.length) / total) * 100}%` }} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="text-xs text-tenue">{faltan.length ? `${total - faltan.length} de ${total} cajas` : "✓ Completo"}</span>
        <div className="ml-auto flex gap-1.5">
          {faltan.length > 0 ? (
            <>
              <button type="button" onClick={() => ver(faltan[0])} className="boton px-3.5 py-1.5 text-xs">Ver la {faltan[0]}</button>
              <button type="button" onClick={() => { setVistas(new Set(Array.from({ length: total }, (_, i) => i + 1))); setNueva(null); }}
                className="boton-fantasma px-3.5 py-1.5 text-xs">Ver todas</button>
            </>
          ) : (
            <button type="button" onClick={() => { setVistas(new Set()); setNueva(null); }} className="boton-fantasma px-3.5 py-1.5 text-xs">↺ Tapar otra vez</button>
          )}
        </div>
      </div>
    </div>
  );
}
