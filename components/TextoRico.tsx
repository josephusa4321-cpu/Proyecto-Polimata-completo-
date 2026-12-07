"use client";
import { Fragment, memo, type ReactNode } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { Diagrama } from "./Diagrama";

/**
 * Markdown mínimo de las fichas: párrafos, viñetas, títulos, negrita, cursiva, código,
 * fórmulas LaTeX ($…$, $$…$$, \(…\), \[…\]) y diagramas Mermaid (~~~mermaid … ~~~). No se interpreta HTML: solo KaTeX
 * escribe HTML, y KaTeX escapa lo que recibe.
 * `enLinea`: para textos cortos dentro de un botón o una frase (sin párrafos ni listas).
 */
export const TextoRico = memo(function TextoRico({ texto, className = "", enLinea: corto = false }: { texto: string; className?: string; enLinea?: boolean }) {
  if (corto) return <span className={className}>{enLinea(texto.replace(/\s*\n\s*/g, " "))}</span>;
  return <div className={`space-y-2 break-words ${className}`}>{bloques(texto)}</div>;
});

const FENCE = /^\s*(`{3,}|~{3,})/;
const VINETA = /^\s*([-*•+]|\d+[.)])\s+(.*)$/;

function bloques(texto: string): ReactNode[] {
  const lineas = texto.replace(/\r\n?/g, "\n").split("\n");
  const out: ReactNode[] = [];
  let parrafo: string[] = [];
  let lista: { ordenada: boolean; items: string[] } | null = null;

  const cerrar = () => {
    if (parrafo.length) {
      const ls = parrafo;
      out.push(
        <p key={out.length}>
          {ls.map((l, i) => (
            <Fragment key={i}>
              {i > 0 && <br />}
              {enLinea(l)}
            </Fragment>
          ))}
        </p>,
      );
      parrafo = [];
    }
    if (lista) {
      const hijos = lista.items.map((it, i) => <li key={i}>{enLinea(it)}</li>);
      out.push(
        lista.ordenada ? (
          <ol key={out.length} className="list-decimal space-y-1 pl-5">{hijos}</ol>
        ) : (
          <ul key={out.length} className="list-disc space-y-1 pl-5">{hijos}</ul>
        ),
      );
      lista = null;
    }
  };

  for (let i = 0; i < lineas.length; i++) {
    const linea = lineas[i];
    const t = linea.trim();
    if (!t) {
      cerrar();
      continue;
    }
    if (FENCE.test(t)) {
      cerrar();
      const marca = t[0]; // un bloque abierto con ~~~ solo se cierra con ~~~
      let fin = i + 1;
      while (fin < lineas.length && !(FENCE.test(lineas[fin]) && lineas[fin].trim()[0] === marca)) fin++;
      const codigo = lineas.slice(i + 1, fin).join("\n");
      out.push(
        /^[`~]+\s*mermaid\b/i.test(t) ? (
          <Diagrama key={out.length} codigo={codigo} />
        ) : (
          <pre key={out.length} className="overflow-x-auto rounded-xl bg-panel-2 p-3 font-mono text-[13px] leading-relaxed text-texto">
            <code>{codigo}</code>
          </pre>
        ),
      );
      i = fin;
      continue;
    }
    // Fórmula en bloque. Si no aparece el cierre, la línea se queda como texto normal.
    const cierre = t.startsWith("$$") ? "$$" : t.startsWith("\\[") ? "\\]" : null;
    if (cierre) {
      let cuerpo = t.slice(2);
      let j = i;
      while (!cuerpo.trimEnd().endsWith(cierre) && j + 1 < lineas.length) cuerpo += "\n" + lineas[++j];
      if (cuerpo.trimEnd().endsWith(cierre)) {
        cerrar();
        out.push(<Formula key={out.length} tex={cuerpo.trimEnd().slice(0, -2)} bloque />);
        i = j;
        continue;
      }
    }
    const titulo = t.match(/^#{1,6}\s+(.*)$/);
    if (titulo) {
      cerrar();
      out.push(<p key={out.length} className="font-semibold text-texto">{enLinea(titulo[1])}</p>);
      continue;
    }
    const v = linea.match(VINETA);
    if (v) {
      const ordenada = /\d/.test(v[1]);
      if (parrafo.length || (lista && lista.ordenada !== ordenada)) cerrar();
      if (!lista) lista = { ordenada, items: [] };
      lista.items.push(v[2]);
      continue;
    }
    if (lista && /^\s/.test(linea)) {
      lista.items[lista.items.length - 1] += " " + t;
      continue;
    }
    if (lista) cerrar();
    parrafo.push(t.replace(/^>\s?/, ""));
  }
  cerrar();
  return out;
}

// 1: $$…$$  2: \(…\)  3: $…$ (no toma «$5 y $10»)  4: `código`  5: **negrita** o __negrita__  6: *cursiva*
const EN_LINEA =
  /(\$\$[^$]+?\$\$)|(\\\([\s\S]+?\\\))|(\$(?=\S)[^$\n]*?\S\$(?!\d))|(`[^`\n]+`)|(\*\*(?=\S)[^*\n]*?\S\*\*|__(?=\S)[^_\n]*?\S__)|(\*(?=\S)[^*\n]*?\S\*)/g;

function enLinea(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  let desde = 0;
  for (const m of s.matchAll(EN_LINEA)) {
    const i = m.index ?? 0;
    if (i > desde) out.push(s.slice(desde, i));
    const x = m[0];
    const k = `${i}`;
    if (m[1]) out.push(<Formula key={k} tex={x.slice(2, -2)} bloque />);
    else if (m[2]) out.push(<Formula key={k} tex={x.slice(2, -2)} />);
    else if (m[3]) out.push(<Formula key={k} tex={x.slice(1, -1)} />);
    else if (m[4]) out.push(<code key={k} className="rounded-md bg-panel-2 px-1.5 py-0.5 font-mono text-[0.88em] text-texto">{x.slice(1, -1)}</code>);
    else if (m[5]) out.push(<strong key={k} className="font-semibold text-texto">{enLinea(x.slice(2, -2))}</strong>);
    else out.push(<em key={k}>{enLinea(x.slice(1, -1))}</em>);
    desde = i + x.length;
  }
  if (desde < s.length) out.push(s.slice(desde));
  return out;
}

const Formula = memo(function Formula({ tex, bloque = false }: { tex: string; bloque?: boolean }) {
  const html = katex.renderToString(tex.trim(), { displayMode: bloque, throwOnError: false, strict: "ignore" });
  return <span className={bloque ? "my-1 block overflow-x-auto overflow-y-hidden py-1" : undefined} dangerouslySetInnerHTML={{ __html: html }} />;
});
