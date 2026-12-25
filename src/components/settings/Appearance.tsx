"use client";
import { ArrowDown, ArrowUp } from "lucide-react";
import Link from "next/link";
import { HOME_MODULES, type HomeModule } from "@/domain/types";
import { useApp } from "@/state/app-store";
import { Check, More, Options, Setting, Switch, usePreferences } from "./parts";

export const MODULE_TEXT: Record<HomeModule, string> = { today: "Hoy tienes", advances: "Ya has avanzado en", tasks: "Tareas de hoy", habits: "Hábitos de hoy", routine: "Rutina del momento", projects: "Proyectos", insight: "Una observación" };
export function Appearance() {
  const configure = useApp((state) => state.configure), { home, calm } = usePreferences();
  const swatch = (name: string) => <i className="colour-dot" data-colour={name} aria-hidden="true" />;
  const move = (module: HomeModule, by: -1 | 1) => { const at = home.indexOf(module), next = [...home]; next.splice(at, 1); next.splice(at + by, 0, module); configure({ home: next }); };
  return (
    <>
      <Setting id="tema"><Options name="theme" label="Tema" options={[["light", "Claro"], ["dark", "Oscuro"], ["system", "Como el dispositivo"]]} /></Setting>
      <Setting id="color"><Options name="accent" label="Color principal" options={[["blue", <>{swatch("blue")}Azul</>], ["sage", <>{swatch("sage")}Verde</>], ["cream", <>{swatch("cream")}Crema</>], ["neutral", <>{swatch("neutral")}Neutro</>]]} /></Setting>
      <Setting id="letra"><Options name="textSize" label="Tamaño de letra" options={[["normal", "Normal"], ["large", "Grande"], ["larger", "Muy grande"]]} /></Setting>
      <Setting id="movimiento"><Options name="motion" label="Animaciones" options={[["all", "Todas", "También los saltos y las celebraciones."], ["soft", "Suaves", "Solo respira y parpadea."], ["none", "Ninguna", "Todo quieto."]]} /></Setting>
      <Switch id="calma" name="calm" />
      <Setting id="inicio" note={home.length + 1 > 5 ? "Con tantas cosas, quizá respire mejor con menos. Como prefieras." : calm ? "Con «Menos cosas en pantalla» estas secciones quedan plegadas." : undefined}>
        <Check name="petHome">El ajolote</Check>
        <ol className="module-list" aria-label="Secciones de Inicio">{home.map((module, index) => <li key={module}><label className="check"><input type="checkbox" checked onChange={() => configure({ home: home.filter((item) => item !== module) })} /> <span>{MODULE_TEXT[module]}</span></label>
          <span className="row-tools"><button type="button" className="button quiet icon-only" disabled={index === 0} aria-label={`Subir «${MODULE_TEXT[module]}»`} onClick={() => move(module, -1)}><ArrowUp size={18} aria-hidden /></button><button type="button" className="button quiet icon-only" disabled={index === home.length - 1} aria-label={`Bajar «${MODULE_TEXT[module]}»`} onClick={() => move(module, 1)}><ArrowDown size={18} aria-hidden /></button></span></li>)}
          {HOME_MODULES.filter((module) => !home.includes(module)).map((module) => <li key={module}><label className="check"><input type="checkbox" checked={false} onChange={() => configure({ home: [...home, module] })} /> <span>{MODULE_TEXT[module]}</span></label></li>)}</ol>
        <div className="home-preview" aria-hidden="true"><b>Siguiente paso</b>{home.map((module) => <span key={module}>{MODULE_TEXT[module]}</span>)}</div>
        <Link href="/">Verlo en Inicio</Link></Setting>
      <More><Switch id="contraste" name="contrast" /><Switch id="espacio" name="compact" /></More>
      <p className="muted">Los colores se cambian al momento. El foco del teclado, el tamaño de los botones y los textos para lectores de pantalla no se pueden apagar.</p>
    </>
  );
}
