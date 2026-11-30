"use client";
import { useActionState } from "react";
import { cambiarClave } from "@/app/acciones";

export default function NuevaClave() {
  const [estado, accion, pendiente] = useActionState<{ error?: string } | undefined, FormData>(cambiarClave, undefined);

  return (
    <main className="flex min-h-screen flex-col justify-center px-5 py-10">
      <div className="entrada mx-auto w-full max-w-sm">
        <p className="kicker">Polímata</p>
        <h1 className="display mt-3 text-5xl leading-none text-texto">Nueva contraseña<span className="text-oro">.</span></h1>
        <p className="mb-8 mt-4 text-[15px] text-suave">Escríbela dos veces. Mínimo 8 caracteres.</p>
        <form action={accion} className="space-y-3">
          <input name="password" type="password" required minLength={8} autoComplete="new-password"
            placeholder="Nueva contraseña" className="campo py-3" aria-label="Nueva contraseña" />
          <input name="confirmar" type="password" required minLength={8} autoComplete="new-password"
            placeholder="Repítela" className="campo py-3" aria-label="Repetir contraseña" />
          {estado?.error && <p className="text-sm text-coral">{estado.error}</p>}
          <button className="boton w-full py-3.5 text-base" disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar y entrar"}</button>
        </form>
      </div>
    </main>
  );
}
