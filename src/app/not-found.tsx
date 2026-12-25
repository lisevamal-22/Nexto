import Link from "next/link";

export const metadata = { title: "Esta página no existe" };
export default function NotFound() {
  return <div className="page notice"><h1>Esta página no existe</h1><p>Puede que la dirección esté mal escrita o que ya no esté.</p><div className="choices"><Link className="button primary" href="/">Ir a Inicio</Link><Link className="button" href="/tareas">Ver mis tareas</Link></div></div>;
}
