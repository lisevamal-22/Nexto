"use client";
import { Check } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useLine, useMedia, useMood } from "@/components/companion/Companion";
import { Mark } from "@/components/companion/Marks";
import { RoomScene } from "@/components/room/RoomScene";
import { Thumb } from "@/components/room/Thumb";
import { useNow } from "@/components/useNow";
import { ACHIEVEMENT_GROUPS, achievementsOf } from "@/domain/achievements";
import { addDays, dayOf, hourOf, relativeDay } from "@/domain/dates";
import { LEVELS, levelOf, REWARDS, tally, totalsOf } from "@/domain/recognition";
import { rewardText } from "@/domain/rewards";
import { howItArrives, isAvailable, itemOf, itemsIn, newItems, PLACE_NAME, REQUIRED, roomItems, roomText, type RoomItems } from "@/domain/room";
import { capitalize, lowerFirst } from "@/domain/text";
import { PLACES, type Place, type RewardReason, type Snapshot } from "@/domain/types";
import { preferencesOf, useApp } from "@/state/app-store";

const plural = (count: number, one: string, many: string) => `${count.toLocaleString("es-ES")} ${count === 1 ? one : many}`;

export default function Page() {
  const snapshot = useApp((state) => state.snapshot), moment = useApp((state) => state.moment), greet = useApp((state) => state.greet);
  const { points } = preferencesOf(snapshot);
  const now = useNow(), hour = hourOf(now), today = dayOf(now);
  const tall = useMedia("(max-width: 760px)");
  const [open, setOpen] = useState(false);
  const [trying, setTrying] = useState<Partial<RoomItems>>({});
  const saved = roomItems(snapshot.room.room), items = { ...saved, ...trying };
  const playing = usePlayfulness(!!items.toy);
  const mood = useMood(moment?.what ?? (playing ? "playing" : "nothing"), hour);
  const line = useLine(moment);
  const fresh = newItems(snapshot.room.room, snapshot.rewards, points);
  return (
    <div className="page pet-page"><h1>Mi ajolote</h1>
      <div className="room-frame" data-decorating={open || undefined} onClick={greet}><RoomScene items={items} mood={mood} hour={hour} tall={tall} label={roomText(items, mood)} /></div>
      <div className="room-panel">{points && !open && <LevelLine rewards={snapshot.rewards} />}
      <div className="room-actions">
        <button type="button" className="button primary" aria-expanded={open} aria-controls="decorar" onClick={() => { setOpen(!open); setTrying({}); }}>{open ? "Listo" : "Decorar"}</button>
        <button type="button" className="button" onClick={greet}>Saludar</button>
        <p role="status">{line || (fresh.length && !open ? (fresh.length === 1 ? "Hay una cosa nueva para su cuarto." : `Hay ${fresh.length} cosas nuevas para su cuarto.`) : "")}</p>
      </div></div>
      {open && <Decorate items={items} trying={trying} setTrying={setTrying} fresh={fresh.map((item) => item.id)} />}
      {points ? <><Achievements snapshot={snapshot} today={today} /><Latest snapshot={snapshot} today={today} /><HowItWorks /><Origins snapshot={snapshot} today={today} /></>
        : <p className="points-off">Los puntos, niveles y logros están apagados, así que todo lo del cuarto es tuyo. <Link href="/configuracion/ajolote#puntos">Cambiarlo en Configuración</Link></p>}
    </div>
  );
}

/** Every few minutes it plays for a while, if there is something to play with and things may move. */
function usePlayfulness(toy: boolean) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!toy) return setPlaying(false);
    let stop: ReturnType<typeof setTimeout>;
    const timer = setInterval(() => {
      if (document.hidden || document.documentElement.dataset.motion !== "all") return;
      setPlaying(true); stop = setTimeout(() => setPlaying(false), 9000);
    }, 150_000);
    return () => { clearInterval(timer); clearTimeout(stop); };
  }, [toy]);
  return playing;
}

function Decorate({ items, trying, setTrying, fresh }: { items: RoomItems; trying: Partial<RoomItems>; setTrying: (next: Partial<RoomItems>) => void; fresh: string[] }) {
  const { snapshot, decorate, seenItems } = useApp();
  const { points } = preferencesOf(snapshot);
  const [place, setPlace] = useState<Place>(() => (fresh[0] ? itemOf(fresh[0])!.place : "wall"));
  const [marked] = useState(() => new Set(fresh));
  // What was new when opening stays pointed out until closing.
  useEffect(() => { seenItems([...marked]); }, [marked, seenItems]);
  const test = trying[place] ? itemOf(trying[place])! : null;
  const { [place]: _gone, ...others } = trying; void _gone;
  const put = (id: string | null) => { setTrying(others); decorate(place, id); };
  return (
    <section className="decorate" id="decorar" aria-label="Decorar su cuarto">
      <fieldset className="places"><legend className="sr-only">Qué parte del cuarto</legend>{PLACES.map((name) => <label key={name}><input type="radio" name="sitio" checked={place === name} onChange={() => setPlace(name)} /><span>{PLACE_NAME[name]}{[...marked].some((id) => itemOf(id)!.place === name) && <small>Nuevo</small>}</span></label>)}</fieldset>
      <div className="shelf" role="group" aria-label={PLACE_NAME[place]}>
        {itemsIn(place).map((item) => { const mine = isAvailable(item, snapshot.rewards, points), here = items[place] === item.id; return (
          <button key={item.id} type="button" className="shelf-item" data-mine={mine || undefined} aria-pressed={here} onClick={() => (mine || roomItems(snapshot.room.room)[place] === item.id ? put(item.id) : setTrying({ ...trying, [place]: item.id }))}>
            <Thumb item={item} /><span>{item.name}<small>{here && mine ? <><Check size={14} aria-hidden /> Puesto</> : marked.has(item.id) ? "Nuevo" : mine ? "" : here ? "De prueba" : howItArrives(item)}</small></span></button>); })}
        {!REQUIRED.has(place) && <button type="button" className="shelf-item shelf-none" aria-pressed={items[place] === null} onClick={() => put(null)}><span>Nada<small>{items[place] === null ? <><Check size={14} aria-hidden /> Así está</> : "Dejar el sitio libre"}</small></span></button>}
      </div>
      <p className="trying" role="status">{test && <>Así quedaría con {test.text}. Llega {lowerFirst(howItArrives(test))}. <button type="button" className="text-button" onClick={() => setTrying(others)}>Quitar la prueba</button></>}</p>
    </section>
  );
}

function LevelLine({ rewards }: { rewards: Snapshot["rewards"] }) {
  const { level, name, points, progress } = levelOf(rewards);
  return (
    <section className="level" aria-label="Nivel"><p><strong>Nivel {level}, {name}</strong><span>{plural(points, "punto", "puntos")}</span></p>
      {progress !== null && <div className="bar" role="img" aria-label={`${Math.round(progress * 100)} % del camino al nivel ${level + 1}`}><span style={{ width: `${progress * 100}%` }} /></div>}</section>
  );
}

function Achievements({ snapshot, today }: { snapshot: Snapshot; today: string }) {
  const views = useMemo(() => achievementsOf(snapshot, today), [snapshot, today]);
  const got = views.filter((view) => view.day).sort((a, b) => b.day!.localeCompare(a.day!)), waiting = views.filter((view) => !view.day);
  return (
    <section><h2>Logros</h2>
      {got.length ? ACHIEVEMENT_GROUPS.map((group) => { const own = got.filter((view) => view.item.group === group); return own.length > 0 && <div key={group} className="achievements"><h3>{group}</h3><ul>{own.map(({ item, day }) => <li key={item.id}><Mark id={item.id} /><span><strong>{item.name}</strong>{item.text}<small>{capitalize(relativeDay(day!, today))}</small></span></li>)}</ul></div>; }) : <p className="muted">Llegan solos al usar la app, también cuando haces las cosas a medias. No hay que perseguirlos.</p>}
      {waiting.length > 0 && <details className="fold"><summary>Otros logros</summary>{ACHIEVEMENT_GROUPS.map((group) => { const own = waiting.filter((view) => view.item.group === group); return own.length > 0 && <div key={group} className="achievements waiting"><h3>{group}</h3><ul>{own.map(({ item, advance }) => <li key={item.id}><Mark id={item.id} /><span><strong>{item.name}</strong>{item.text}{advance && advance.total > 1 && advance.done > 0 && <small>{advance.done} de {advance.total}</small>}</span></li>)}</ul></div>; })}</details>}
    </section>
  );
}

function Latest({ snapshot, today }: { snapshot: Snapshot; today: string }) {
  const [limit, setLimit] = useState(5);
  const list = useMemo(() => totalsOf(snapshot.rewards).own.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt) || (b.amount ?? 0) - (a.amount ?? 0)), [snapshot.rewards]);
  return (
    <section><h2>Lo último</h2>
      {list.length ? <ul className="rows">{list.slice(0, limit).map((reward) => <li key={reward.id}><span>{rewardText(reward, snapshot)}<small>{capitalize(relativeDay(reward.day, today))}</small></span>{reward.points > 0 && <small>+{reward.points}</small>}</li>)}</ul>
        : <p className="muted">Cada paso que des, en cualquier parte de la app, dejará aquí su huella.</p>}
      {list.length > limit && <button type="button" className="button quiet more" onClick={() => setLimit(limit + 30)}>Ver más</button>}
    </section>
  );
}

function HowItWorks() {
  const table: [string, string][] = [["Empezar una tarea, una vez por tarea", `${REWARDS.start}`], ["Un paso hecho", `${REWARDS.step}, o ${REWARDS.half} a medias`], ["Una tarea terminada", `${REWARDS.task}`], ["Un hábito hecho", `${REWARDS.habit}, o ${REWARDS.partial} a medias`], ["Una rutina completa", `${REWARDS.routine} más`], ["Un proyecto terminado", `${REWARDS.project}`], ["Lo primero que haces al volver", `${REWARDS.return} más`]];
  return (
    <details className="fold page-fold"><summary>Cómo funciona</summary>
      <p>Nada se pierde ni se gasta. No hay que venir cada día, y no pasa nada por dejarlo un tiempo.</p>
      <table className="facts-table"><thead><tr><th scope="col">Lo que haces</th><th scope="col">Puntos</th></tr></thead><tbody>{table.map(([what, amount]) => <tr key={what}><td>{what}</td><td>{amount}</td></tr>)}</tbody></table>
      <p>En cada tarea dan puntos hasta {REWARDS.stepsPerTask} pasos. Si marcas algo sin querer y lo quitas, se van también sus puntos.</p>
      <table className="facts-table"><thead><tr><th scope="col">Nivel</th><th scope="col">Desde</th></tr></thead><tbody>{LEVELS.map(({ name, from }, index) => <tr key={name}><td>{index + 1}, {name}</td><td>{from.toLocaleString("es-ES")}</td></tr>)}</tbody></table>
      <p>El nivel solo dice cuánto ha crecido su cuarto. No dice nada de ti.</p></details>
  );
}

const SOURCE: Partial<Record<RewardReason, string>> = { step: "Pasos", task: "Tareas", habit: "Hábitos", routine: "Rutinas", project: "Proyectos", start: "Empezar", return: "Volver" };
function Origins({ snapshot, today }: { snapshot: Snapshot; today: string }) {
  const [all, setAll] = useState(false);
  const since = all ? null : addDays(today, -29);
  const bySource = useMemo(() => [...tally(snapshot.rewards, "reason", since)].map(([key, value]) => [SOURCE[key as RewardReason] ?? "Otros", value] as const).sort((a, b) => b[1] - a[1]), [snapshot.rewards, since]);
  const byArea = useMemo(() => [...tally(snapshot.rewards, "category", since)].map(([key, value]) => [key ?? "Sin área", value] as const).sort((a, b) => b[1] - a[1]), [snapshot.rewards, since]);
  return (
    <details className="fold page-fold"><summary>De dónde vienen tus puntos</summary>
      <fieldset className="span"><legend className="sr-only">Periodo</legend><label><input type="radio" name="periodo" checked={!all} onChange={() => setAll(false)} /><span>Últimos 30 días</span></label><label><input type="radio" name="periodo" checked={all} onChange={() => setAll(true)} /><span>Siempre</span></label></fieldset>
      {bySource.length ? <><Bars title="Según lo que hiciste" rows={bySource} /><Bars title="Según el área" rows={byArea} /></> : <p className="muted">En estos días no hay nada apuntado. Lo anterior sigue en «Siempre».</p>}
    </details>
  );
}
function Bars({ title, rows }: { title: string; rows: (readonly [string, number])[] }) {
  const total = rows.reduce((sum, [, value]) => sum + value, 0), most = Math.max(...rows.map(([, value]) => value));
  return <div className="origins"><h3>{title}</h3><ul>{rows.map(([name, value]) => <li key={name}><span>{name}</span><span className="origin-bar" aria-hidden="true"><span style={{ width: `${(value / most) * 100}%` }} /></span><span>{plural(value, "punto", "puntos")}<small>{Math.round((value / total) * 100)} %</small></span></li>)}</ul></div>;
}
