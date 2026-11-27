"use client";
import { useActionState } from "react";
import { cambiarClave } from "@/app/acciones";

export default function NuevaClave() {
  const [estado, accion, pendiente] = useActionState<{ error?: string } | undefined, FormData>(cambiarClave, undefined);

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="tarjeta w-full max-w-sm">
        <h1 className="text-2xl font-bold text-marca">Nueva contraseña</h1>
        <p className="mb-5 text-sm text-zinc-500">Escríbela dos veces. Mínimo 8 caracteres.</p>
        <form action={accion} className="space-y-3">
          <input name="password" type="password" required minLength={8} autoComplete="new-password"
            placeholder="Nueva contraseña" className="campo" aria-label="Nueva contraseña" />
          <input name="confirmar" type="password" required minLength={8} autoComplete="new-password"
            placeholder="Repítela" className="campo" aria-label="Repetir contraseña" />
          {estado?.error && <p className="text-sm text-red-600">{estado.error}</p>}
          <button className="boton w-full" disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar y entrar"}</button>
        </form>
      </div>
    </main>
  );
}
