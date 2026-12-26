import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacidad · Nexto" };
/** What really happens, in plain words. Who is responsible comes from the configuration: while it is missing, the page says so. */
export default function Privacy() {
  const who = process.env.PRIVACY_WHO, contact = process.env.PRIVACY_CONTACT, region = process.env.DATA_REGION, accounts = !!process.env.SUPABASE_URL;
  return (
    <div className="page settings privacy"><h1>Privacidad</h1>
      {accounts && (!who || !contact) && <p className="item-ask"><strong>Este texto es un borrador.</strong> Falta decir quién responde de los datos y cómo escribirle. Mientras falte, usa Nexto solo si conoces a quien te ha dado la dirección.</p>}
      {!accounts && <section><h2>Sin cuenta</h2><p>Todo lo que escribes se queda en tu navegador. No hay publicidad ni programas que te sigan. Cualquiera que use ese navegador puede verlo. Nexto cuenta ahí mismo si te está sirviendo, por ejemplo cuántas veces cambias lo que entiende, y esa cuenta no sale de tu navegador salvo que tú la incluyas al contarnos algo.</p></section>}
      {accounts && <><section><h2>Lo que se guarda</h2><p>Para usar Nexto hace falta una cuenta. Se guardan en un servidor tu correo, tu nombre de usuario, tu contraseña en una forma que no se puede leer, y lo mismo que hay en tu navegador: tareas, notas, conversación, hábitos, puntos, avisos y configuración, con tu nombre y tu foto si los has puesto.</p>
        <p>En el navegador queda otra copia para que funcione sin conexión. Se quita al salir, y también al cerrar el navegador si no has dejado la sesión iniciada. No hay publicidad ni programas que te sigan.</p><p><strong>Nadie que use Nexto puede ver lo de otra persona.</strong> Pero quien administra el servidor sí podría abrir la base de datos, porque no va cifrada con tu contraseña. Tenlo en cuenta si apuntas algo muy íntimo, como lo que tiene que ver con tu salud.</p></section>
        <section><h2>Quién interviene</h2><ul><li>Vercel entrega la página.</li><li>Supabase guarda las cuentas y los datos{region ? `, en ${region}` : ""}.</li><li>Anthropic recibe lo que le dices a la IA, si está conectada. No recibe tu nombre, tu foto ni tu correo.</li></ul><p>Qué se envía a la IA en cada caso está en <Link href="/configuracion/datos#lo-que-sale">Privacidad y datos</Link>.</p></section>
        <section><h2>Lo que se apunta para que funcione</h2><p>Cuántas veces al día usas la IA y cuánto gasta, durante 90 días. Los intentos de entrar, como una huella sin tu correo, un cuarto de hora. Y los fallos técnicos: qué falló y en qué parte del código, sin decir de quién es ni qué habías escrito. Lo que nos cuentas desde «Contar algo de Nexto» se guarda con tu cuenta.</p><p>Hay una sola cookie propia para que no tengas que entrar cada vez, y otra que dura un cuarto de hora al abrir un enlace del correo.</p></section></>}
      <section><h2>Lo que puedes hacer</h2><ul><li>Llevártelo todo en un archivo, o corregirlo en la propia app.</li><li>Borrarlo por partes o entero.</li>{accounts && <li>Borrar tu cuenta tú mismo. Desaparece al momento; en las copias de seguridad del servidor puede seguir hasta que caducan.</li>}</ul><p>Está en <Link href="/configuracion/datos">Privacidad y datos</Link>.{contact && <> Para cualquier otra cosa, escribe a {contact}.</>}</p></section>
      {who && <section><h2>Quién responde de los datos</h2><p>{who}{contact && `, ${contact}`}.</p></section>}
    </div>
  );
}
