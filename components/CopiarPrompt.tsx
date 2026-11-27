"use client";
import { useState } from "react";

async function copiar(texto: string) {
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

export function CopiarPrompt({ texto, etiqueta, secundario = false }: { texto: string; etiqueta: string; secundario?: boolean }) {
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
          ? "w-full rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
          : "w-full rounded-xl bg-marca px-4 py-3.5 text-base font-semibold text-white shadow-sm active:scale-[.98]"
      }
    >
      {estado === "ok" ? "✓ Copiado: pégalo en tu IA" : estado === "error" ? "No se pudo copiar" : etiqueta}
    </button>
  );
}
