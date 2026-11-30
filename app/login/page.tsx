"use client";
import { Suspense, useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { entrar, recuperar, registrarse } from "@/app/acciones";

type Estado = { error?: string; ok?: string } | undefined;
type Modo = "entrar" | "registro" | "recuperar";

const ACCION = { entrar, registro: registrarse, recuperar };
const BOTON = { entrar: "Entrar", registro: "Crear cuenta", recuperar: "Enviarme el enlace" };

export default function Login() {
  return <Suspense><FormLogin /></Suspense>;
}

function FormLogin() {
  const [modo, setModo] = useState<Modo>("entrar");
  const enlaceMalo = useSearchParams().get("error") === "enlace";
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(ACCION[modo], undefined);

  return (
    <main className="flex min-h-screen flex-col justify-center px-5 py-10">
      <div className="mx-auto w-full max-w-sm entrada">
        <p className="kicker">Finanzas · Hábitos · Estudio</p>
        <h1 className="display mt-3 text-6xl leading-none text-texto">Polímata<span className="text-oro">.</span></h1>
        <p className="mt-4 text-[15px] leading-relaxed text-suave">
          {modo === "recuperar" ? "Escribe tu correo y te mando un enlace para poner una contraseña nueva." : modo === "registro" ? "Crea tu cuenta. Todo lo que guardes es solo tuyo." : "Tu vida en un solo lugar. Un paso a la vez."}
        </p>
        {enlaceMalo && !estado && (
          <p className="mt-4 rounded-2xl bg-coral/10 px-3 py-2 text-sm text-coral">El enlace venció o se abrió en otro navegador. Pide uno nuevo y ábrelo en este mismo navegador.</p>
        )}
        <form action={accion} className="mt-8 space-y-3">
          <div>
            <label className="etiqueta" htmlFor="email">Correo</label>
            <input id="email" name="email" type="email" required autoComplete="email" className="campo py-3" />
          </div>
          {modo !== "recuperar" && (
            <div>
              <label className="etiqueta" htmlFor="password">Contraseña</label>
              <input id="password" name="password" type="password" required minLength={8}
                autoComplete={modo === "entrar" ? "current-password" : "new-password"} className="campo py-3" />
            </div>
          )}
          {estado?.error && <p className="text-sm text-coral">{estado.error}</p>}
          {estado?.ok && <p className="text-sm text-menta">{estado.ok}</p>}
          <button className="boton w-full py-3.5 text-base" disabled={pendiente}>{pendiente ? "Un momento…" : BOTON[modo]}</button>
        </form>
        <div className="mt-6 space-y-2 text-center text-sm text-tenue">
          {modo === "entrar" && (
            <button onClick={() => setModo("recuperar")} className="block w-full hover:text-oro">¿Olvidaste tu contraseña?</button>
          )}
          <button onClick={() => setModo(modo === "entrar" ? "registro" : "entrar")} className="block w-full hover:text-oro">
            {modo === "entrar" ? "¿Primera vez? Crea tu cuenta" : "← Volver a entrar"}
          </button>
        </div>
      </div>
    </main>
  );
}
