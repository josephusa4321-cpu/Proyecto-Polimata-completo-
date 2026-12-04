import Link from "next/link";
import Form from "next/form";
import { requireUser } from "@/lib/supabase/server";
import { cuando, diaDe, fechaCorta, hoy } from "@/lib/fechas";
import { Titulo } from "@/components/ui";
import { TextoRico } from "@/components/TextoRico";

type Fila = {
  id: string;
  titulo: string;
  arbol_id: string | null;
  estado: string;
  ficha_en: string | null;
  repaso_proximo: string | null;
  trata: string | null;
  concepto: string | null;
};

const ESTADO: Record<string, { texto: string; clase: string }> = {
  pendiente: { texto: "Por estudiar", clase: "bg-panel-3 text-suave" },
  aprendiendo: { texto: "Aprendiendo", clase: "bg-[#e8a317]/15 text-[#9a6a06]" },
  hecho: { texto: "✓ Lo domino", clase: "bg-menta/15 text-menta" },
  saltado: { texto: "Saltado", clase: "bg-panel-3 text-tenue" },
};

/** Minúsculas y sin tildes: «sociologia» encuentra «Sociología». */
const plano = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Todo lo que has aprendido: cada tema con su ficha, del más reciente al más antiguo. */
export default async function Bitacora(props: PageProps<"/estudio/bitacora">) {
  const { q } = await props.searchParams;
  const busca = (typeof q === "string" ? q : "").trim().slice(0, 80);
  const { supabase } = await requireUser();
  const dia = hoy();
  const [{ data }, { data: arbolesQ }] = await Promise.all([
    supabase.from("nodos")
      .select("id, titulo, arbol_id, estado, ficha_en, repaso_proximo, trata:ficha->>trata, concepto:ficha->>concepto")
      .not("ficha", "is", null).eq("archivado", false)
      .order("ficha_en", { ascending: false }).limit(1000),
    supabase.from("nodos").select("id, titulo, icono").eq("tipo", "arbol"),
  ]);

  const todas = (data ?? []) as Fila[];
  const arboles = new Map((arbolesQ ?? []).map((a) => [a.id as string, { titulo: a.titulo as string, icono: a.icono as string | null }]));
  const palabras = plano(busca).split(/\s+/).filter(Boolean);
  const fichas = palabras.length
    ? todas.filter((f) => {
        const texto = plano(`${f.titulo} ${f.trata ?? ""} ${f.concepto ?? ""} ${f.arbol_id ? arboles.get(f.arbol_id)?.titulo ?? "" : ""}`);
        return palabras.every((p) => texto.includes(p));
      })
    : todas;
  const porRepasar = todas.filter((f) => f.repaso_proximo && f.repaso_proximo <= dia).length;

  return (
    <main className="entrada mx-auto max-w-3xl space-y-4">
      <Titulo kicker="Lo que has aprendido"
        accion={porRepasar > 0 ? <Link href="/estudio/repasar" className="boton latido">🧠 Repasar hoy · {porRepasar}</Link> : undefined}>
        Mi bitácora
      </Titulo>

      {todas.length === 0 ? (
        <div className="tarjeta space-y-2 text-sm text-suave">
          <p className="display text-xl text-texto">Aún no tienes fichas</p>
          <p>
            Abre un tema en <Link href="/estudio" className="font-semibold text-oro underline-offset-4 hover:underline">tu universo</Link>,
            copia su prompt, estudia con la IA y pega lo que te responda. Esa ficha queda guardada aquí y la app te avisa cuándo repasarla.
          </p>
        </div>
      ) : (
        <>
          <Form action="/estudio/bitacora" className="flex gap-2">
            <input name="q" defaultValue={busca} placeholder="Busca un tema, una idea o un árbol" aria-label="Buscar en tus fichas" className="campo" />
            <button className="boton shrink-0">Buscar</button>
          </Form>
          <p className="text-xs text-tenue">
            {palabras.length
              ? <>{fichas.length} de {todas.length} fichas · <Link href="/estudio/bitacora" className="text-oro hover:underline">ver todas</Link></>
              : <>{todas.length} {todas.length === 1 ? "ficha guardada" : "fichas guardadas"}</>}
          </p>
          {fichas.length === 0 ? (
            <p className="tarjeta text-sm text-suave">No encontré «{busca}» en tus fichas. Prueba con otra palabra.</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {fichas.map((f) => {
                const a = f.arbol_id ? arboles.get(f.arbol_id) : undefined;
                const estado = ESTADO[f.estado] ?? ESTADO.aprendiendo;
                const toca = !!f.repaso_proximo && f.repaso_proximo <= dia;
                const resumen = (f.trata || f.concepto || "").replace(/\s+/g, " ");
                return (
                  <li key={f.id}>
                    <Link href={`/estudio/arbol/${f.arbol_id}?n=${f.id}`} className="tarjeta block h-full transition hover:-translate-y-0.5">
                      <span className="flex items-center justify-between gap-2 text-[11px] text-tenue">
                        <span className="truncate">{a ? `${a.icono ?? "🌱"} ${a.titulo}` : ""}</span>
                        {f.ficha_en && <span className="shrink-0">{fechaCorta(diaDe(f.ficha_en))}</span>}
                      </span>
                      <span className="mt-1 block font-semibold leading-snug text-texto">{f.titulo}</span>
                      {resumen && (
                        <span className="mt-1 line-clamp-2 text-sm text-suave">
                          <TextoRico texto={resumen} enLinea />
                        </span>
                      )}
                      <span className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-medium">
                        <span className={`rounded-full px-2 py-0.5 ${estado.clase}`}>{estado.texto}</span>
                        {f.repaso_proximo && (
                          <span className={`rounded-full px-2 py-0.5 ${toca ? "bg-oro/15 text-oro" : "bg-panel-3 text-suave"}`}>
                            {toca ? "Toca repasar" : `Repaso ${cuando(f.repaso_proximo, dia)}`}
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </main>
  );
}
