"use client";
import { useState } from "react";
import { Icono, type NombreIcono } from "./Iconos";

export async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // Respaldo para navegadores que bloquean el portapapeles.
    const area = document.createElement("textarea");
    area.value = texto;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  }
}

export function CopiarPrompt({ texto, etiqueta, secundario = false, icono = "copiar" }: { texto: string; etiqueta: string; secundario?: boolean; icono?: NombreIcono }) {
  const [estado, setEstado] = useState<"" | "ok" | "error">("");
  return (
    <button
      type="button"
      onClick={async () => {
        setEstado((await copiar(texto)) ? "ok" : "error");
        setTimeout(() => setEstado(""), 2500);
      }}
      className={
        secundario
          ? "w-full rounded-full px-4 py-2 text-xs font-medium text-tenue underline-offset-4 transition hover:text-texto hover:underline"
          : `flex w-full items-center justify-center gap-2.5 rounded-2xl px-4 py-4 text-base font-semibold transition active:scale-[.98] ${
              estado === "ok" ? "bg-menta text-tinta" : "bg-texto text-white hover:bg-texto/85"
            }`
      }
    >
      {!secundario && <Icono nombre={estado === "ok" ? "flecha" : icono} className="size-5" />}
      {estado === "ok" ? "Copiado · pégalo en tu IA" : estado === "error" ? "No se pudo copiar" : etiqueta}
    </button>
  );
}
