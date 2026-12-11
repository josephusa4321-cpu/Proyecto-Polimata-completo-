"use client";
import Link from "next/link";
import { useState } from "react";
import type { Banco, Examen, Ficha } from "@/lib/bitacora";
import { cuando, fechaCorta } from "@/lib/fechas";
import { Repasar } from "./Repasar";

export type ItemRepaso = {
  id: string;
  titulo: string;
  arbolId: string | null;
  /** «🧠 Sociología» */
  arbol: string | null;
  ficha: Ficha;
  examen: Examen | null;
  banco: Banco | null;
  nivel: number;
  anterior: string | null;
};

/**
 * Los repasos del día, un tema tras otro.
 * La lista se congela al entrar: después de cada nota el servidor recalcula los pendientes
 * y, sin congelarla, el tema que estás viendo cambiaría bajo tus pies.
 */
export function SesionRepaso({ items, proximo, enEspera = 0, tanda = 0 }: { items: ItemRepaso[]; proximo: string | null; enEspera?: number; tanda?: number }) {
  const [lista] = useState(items);
  // La cuenta de los que esperan también se congela: el servidor la recalcula tras cada nota.
  const [espera] = useState(enEspera);
  const otraTanda = espera > 0 && (
    <p className="text-xs text-tenue">
      {espera === 1 ? "Queda 1 tema" : `Quedan ${espera} temas`} en espera: {espera === 1 ? "vuelve" : "vuelven"} otro día, sin afán.{" "}
      <Link href={`/estudio/repasar?mas=${tanda + 1}`} className="underline underline-offset-4 hover:text-oro">Hacer {Math.min(5, espera)} más ahora</Link>
    </p>
  );
  const [i, setI] = useState(0);
  const [hechos, setHechos] = useState(0);
  const [saltados, setSaltados] = useState(0);
  const [guardado, setGuardado] = useState<string | null>(null);

  if (lista.length === 0)
    return (
      <div className="tarjeta space-y-3 text-center">
        <p className="text-4xl" aria-hidden>✓</p>
        <p className="display text-xl text-texto">{espera > 0 ? "Repasos de hoy: listos" : "Hoy no tienes repasos"}</p>
        {otraTanda}
        <p className="text-sm text-suave">
          {espera > 0 ? null : proximo
            ? <>Tu próximo repaso es <b className="text-texto">{cuando(proximo)}</b> ({fechaCorta(proximo)}).</>
            : "Cuando guardes la ficha de un tema, aquí aparecerá el día que toque repasarlo."}
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <Link href="/" className="boton">Volver a Hoy</Link>
          <Link href="/estudio" className="boton-fantasma">Mi universo</Link>
        </div>
      </div>
    );

  if (i >= lista.length)
    return (
      <div className="tarjeta space-y-3 text-center">
        <p className="text-4xl" aria-hidden>🎉</p>
        <p className="display text-2xl text-texto">¡Listo por hoy!</p>
        <p className="text-sm text-suave">
          Repasaste <b className="text-texto">{hechos}</b> {hechos === 1 ? "tema" : "temas"}.
          {saltados > 0 && <> Saltaste {saltados}: {saltados === 1 ? "sigue pendiente" : "siguen pendientes"}.</>}
        </p>
        {otraTanda}
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <Link href="/" className="boton">Volver a Hoy</Link>
          <Link href="/estudio/bitacora" className="boton-fantasma">Mi bitácora</Link>
        </div>
      </div>
    );

  const t = lista[i];
  const ultimo = i + 1 === lista.length;
  const avanzar = () => setI((x) => x + 1);

  return (
    <div className="space-y-4">
      <div>
        <div className="flex justify-between text-xs text-tenue">
          <span>Tema {i + 1} de {lista.length}</span>
          <span>{hechos} {hechos === 1 ? "repasado" : "repasados"}</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-panel-3">
          <div className="h-full rounded-full bg-menta transition-all" style={{ width: `${(i / lista.length) * 100}%` }} />
        </div>
      </div>
      <div className="tarjeta">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {t.arbol && <p className="truncate text-xs text-tenue">{t.arbol}</p>}
            <h2 className="display text-xl leading-tight text-texto">{t.titulo}</h2>
          </div>
          {t.arbolId && (
            <Link href={`/estudio/arbol/${t.arbolId}?n=${t.id}`} className="shrink-0 text-xs text-tenue hover:text-oro">Ver en el árbol</Link>
          )}
        </div>
        <Repasar key={t.id} id={t.id} titulo={t.titulo} ficha={t.ficha} examen={t.examen} banco={t.banco} nivel={t.nivel} anterior={t.anterior}
          alGuardar={() => { setHechos((h) => h + 1); setGuardado(t.id); }}
          terminar={avanzar} textoFinal={ultimo ? "Terminar" : "Siguiente tema"} />
      </div>
      {guardado !== t.id && (
        <button type="button" onClick={() => { setSaltados((s) => s + 1); avanzar(); }} className="mx-auto block text-xs text-tenue hover:text-texto">
          Saltar por hoy
        </button>
      )}
    </div>
  );
}
