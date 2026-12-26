# Mejorar Nexto sin pedir más

Una mejora vale si hace falta menos esfuerzo para lo mismo. No vale por hacer que se use más. La pregunta de siempre: **¿funciona en un mal día?**

## Qué se sabe y qué no

| Fuente | Qué dice | Qué no dice |
|---|---|---|
| Pruebas automáticas | Que funciona, cuántos toques cuesta y cuánto tarda | Que ayude a alguien. Usan datos inventados |
| «Cómo te está sirviendo», en Privacidad y datos | Cuántas veces sirve una sugerencia y cuánto hay que corregir al asistente | Nada de otras personas: se queda en cada navegador |
| «Contar algo de Nexto» | Lo que alguien ha querido contar | Lo que piensa quien no escribe |
| Registros del servidor (`DEPLOY.md`, «Vigilar») | Fallos técnicos | Hoy, nada: la app no está publicada |

**Hoy no hay personas usándola ni datos de uso reales.** Las prioridades de abajo salen de las pruebas y de leer el código, no de comportamiento observado.

## Qué se cuenta

En el navegador, por semanas, las últimas doce: siguiente paso empezado, cambiado o hecho más pequeño; listas guardadas y descartadas; cambios del asistente deshechos; respuestas de la IA y fallos; entradas en modo rescate. Lo que se corrige se calcula comparando lo entendido con lo que quedó.

No se cuenta, a propósito: personas activas, cuánto dura una visita, cuántos días se vuelve ni qué pantallas se miran. Llevarían a mejorar lo que retiene, no lo que ayuda.

| Si se ve esto | Puede ser | Qué mirar |
|---|---|---|
| Se pide «otra» más veces de las que se empieza | No acierta con el momento o la energía | Los pesos de `scoring-config.ts` |
| Mucho «más pequeño» | Los primeros pasos son grandes | `steps.ts`, y «Tareas más pequeñas» |
| Se corrige siempre lo mismo | Una regla entiende mal | Una frase nueva en `src/ai/eval/messages.ts` y arreglarla |
| Listas descartadas | Pide revisar demasiado, o entiende mal | La conversación, con quien lo cuenta |

## El ciclo

1. **Recoger.** Comentarios, fallos y, si la persona lo adjunta, su resumen.
2. **Ordenar por gravedad.** Crítico: se pierden datos, alguien ve lo de otra persona o no se puede entrar. Alto: algo principal no funciona. Medio: estorba. Bajo: detalle.
3. **Entender.** Repetirlo y escribir la prueba que falla antes de tocar nada.
4. **Cambiar lo mínimo.** Una cosa cada vez.
5. **Comprobar.** Todas las pruebas, con `friccion` y `velocidad`. Una prueba no se suaviza para que pase.
6. **Publicar**, con permiso, y anotarlo en `NOVEDADES.md`.
7. **Mirar si ha servido.** Si no, se deshace. Quitar también es mejorar.

Lo crítico, el mismo día. Lo alto, esa semana. Lo demás, en la revisión del mes.

Leer los comentarios de las cuentas:

```sql
select severity, kind, details->>'apartado' as donde, count(*), max(at) from private.reports where state = 'new' group by 1, 2, 3 order by 1, 4 desc;
```

## Prioridades

### 1. Antes de que la use nadie más

| Qué | Problema | Beneficio | Solución | Dificultad | Depende de | Riesgo | Está hecho cuando |
|---|---|---|---|---|---|---|---|
| Medir la IA de verdad | No se sabe cuánto acierta | Fiarse, o saber qué arreglar | `npm run eval` | Baja | Una clave y permiso para gastar | Unos céntimos o pocos euros | 90 % de los mensajes bien, y los fallos apuntados |
| Prueba privada con 3 a 5 personas | Todo lo demás son suposiciones | Saber si ayuda | `DEPLOY.md`, por invitación | Media | Cuentas de Supabase y Vercel | Datos personales de otros: hace falta decir quién responde | Una semana sin nada crítico y una charla con cada persona |
| Un iPhone y un lector de pantalla reales | Solo se ha probado en Chromium | Que no se quede nadie fuera | Media hora con cada uno | Baja | Un móvil | Ninguno | Los doce recorridos de `friccion` hechos con VoiceOver |

### 2. Cuando haya personas

| Qué | Problema | Beneficio | Solución | Dificultad | Depende de | Riesgo | Está hecho cuando |
|---|---|---|---|---|---|---|---|
| Avisos con la app cerrada | Los avisos solo llegan con la app abierta | Citas que no se pasan | Avisos del navegador, enviados por el servidor | Alta | Cuentas publicadas | Que agobie: solo citas y lo que la persona pida | Llega con la app cerrada, respeta el silencio y se quita en un toque |
| Copias automáticas | El plan gratuito no las tiene | No perder nada | `supabase/backup.sh` programado | Media | Dónde guardarlas | Una copia es otro sitio que proteger | Se ha recuperado una de verdad |
| Ajustar los pesos del siguiente paso | Se pusieron a ojo | Acertar más | Mirar los resúmenes que la gente adjunte | Media | Al menos un mes de uso | Mejorar para unas personas y empeorar para otras | Se pide menos «otra» sin que se empiece menos |
| Abrir antes con años de datos | Con 3.000 tareas y un móvil lento, Inicio tarda unos 2 s | Llegar antes al siguiente paso | Leer primero lo de ahora y después el historial | Alta | Que alguien lo note | Cuentas a medias mientras carga | Inicio en menos de 1,5 s con las mismas cifras |

### 3. Quizá

| Qué | Problema | Beneficio | Solución | Dificultad | Depende de | Riesgo | Está hecho cuando |
|---|---|---|---|---|---|---|---|
| Traer las citas de otro calendario | Hay que escribirlas dos veces | Menos trabajo | Leer un enlace de calendario, sin escribir en él | Media | Que alguien lo pida | Citas de otras personas dentro de la app | Se actualiza solo y se quita sin dejar rastro |
| Hacer una cosa a la vez con otra persona | Hay quien arranca mejor acompañado | Empezar | Sin decidir | Alta | Que alguien lo pida | Presión social | Sin decidir |

Nada de esto se construye solo por estar aquí.

## Mantenimiento

| Cuándo | Qué |
|---|---|
| Cada cambio | Las pruebas que pasa GitHub solo: tipos, estilo, `npm audit`, dominio y navegador |
| Cada semana, si está publicada | Fallos, comentarios nuevos y gasto de IA |
| Cada mes | `npm outdated`. Lo menor se sube junto y se prueba entero. Lo mayor, de uno en uno y leyendo qué cambia |
| Cada tres meses | Recuperar una copia en una base de prueba. Repasar permisos, claves y esta lista. `npm run eval` si cambia el modelo |
| Dos veces al año | La semana del cambio de hora, mirar que avisos y hábitos caen en su día |

El mantenimiento **nunca borra ni corrige datos de una persona** para que cuadren. Lo que no se entiende se aparta y se dice.

Las dos letras (`@fontsource-variable`) se quedan en la versión 5: la 6 pesa más (la de los títulos, 146 kB en vez de 132) y no aporta nada aquí.

Playwright se queda en la versión que trae su navegador. Se sube cuando se suba el navegador.

## Si algún día se compara

Con pocas personas, un experimento no demuestra nada: es mejor hablar con ellas. Si llega el momento:

- Se avisa y se puede decir que no, sin perder nada.
- Se escribe antes qué se espera, qué se mira y qué haría pararlo.
- Nunca con avisos, rescate, ánimo, salud ni datos. Nunca para que se use más tiempo.
- Se acaba en una fecha, gana lo que pida menos esfuerzo y se borra lo recogido.

## Lo que no se hará

Rachas que se rompen, avisos que dan pena, encuestas que saltan solas, prisas inventadas, puntos que se quitan, ni entrenar modelos con lo que alguien escribe.
