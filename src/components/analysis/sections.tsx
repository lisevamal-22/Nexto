"use client";
import Link from "next/link";
import { useState } from "react";
import { Bars, Columns, Progress, Ratios, Whole, type Column } from "@/components/charts/charts";
import { Months } from "@/components/charts/Months";
import { DataTable, Figure, Meaning, Records, type SeriesKey } from "@/components/charts/parts";
import { ProjectMark } from "@/components/ProjectMark";
import { comebacks, habitViews, returnsOf, routineViews, type HabitView } from "@/domain/analytics/habits";
import { activityBy, compare, figuresIn, METRICS, rowOf, timeIn, type Figure as Fig, type World } from "@/domain/analytics/metrics";
import { spanText, type Bucket, type Grain } from "@/domain/analytics/periods";
import { groupsBy, leadText, leadTime, measured, MIN_MEASURED, outcomes, precisionOf, projectsView, putOff, ratioText, taskRows, type By, type GroupBy, type Measured } from "@/domain/analytics/tasks";
import { byEnergy, byHour, byPart, byWeekday, calendar, covered, MIN_DECLARED, MIN_TIMED } from "@/domain/analytics/time";
import { decimal, ENERGY_NAMES, join, plainWeekday, plural } from "@/domain/analytics/words";
import type { Kind } from "@/domain/analytics/facts";
import { duration, longDay, shortDay } from "@/domain/dates";
import { CATEGORIES, type Energy } from "@/domain/types";

/** `paper` draws everything still and with textures, for the report. */
export interface View { world: World; grain: Grain; paper?: boolean }
export const PAPER = 640;
const wide = (paper?: boolean) => (paper ? PAPER : undefined);
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const month = new Intl.DateTimeFormat("es-ES", { month: "short", timeZone: "UTC" });
const labelOf = ({ from }: Bucket, grain: Grain, single = false) => (grain === "mes" ? month.format(new Date(`${from}T00:00:00Z`)) : single ? `${Number(from.slice(8))}` : `${Number(from.slice(8))}/${Number(from.slice(5, 7))}`);
const bucketText = (bucket: Bucket, grain: Grain, today: string) => capital(grain === "dia" ? longDay(bucket.from) : spanText(bucket, today)) + (bucket.cut && grain !== "dia" ? " (sin acabar)" : "");
const counts = (values: Partial<Record<SeriesKey, number>>) => { const said = [values.step && plural(values.step, "paso", "pasos"), values.task && plural(values.task, "tarea", "tareas"), values.habit && `${plural(values.habit, "vez", "veces")} con hábitos`].filter((part): part is string => !!part); return said.length ? join(said) : "nada apuntado"; };

/** Few things are told, not drawn. */
const FEW = 5;
export const Few = ({ children }: { children: React.ReactNode }) => <p className="few">{children}</p>;

export function Activity({ world, grain, paper, keys = ["step", "task", "habit"], title = "¿Cómo se ha repartido?" }: View & { keys?: SeriesKey[]; title?: string }) {
  const list = world.list.filter((fact) => keys.includes(fact.kind)), series = activityBy(list, world.period, grain), { first } = world.facts, known = series.filter(({ to }) => first && to >= first);
  const total = (item: (typeof series)[number]) => keys.reduce((sum, key) => sum + item[key], 0), busy = series.filter((item) => total(item) > 0), top = [...busy].sort((a, b) => total(b) - total(a))[0];
  const unit = { dia: "días", semana: "semanas", mes: "meses" }[grain], ties = busy.filter((item) => total(item) === total(top!)).length;
  const answer = !list.length ? `No hay nada apuntado ${spanText(world.period, world.today)}.` : `${busy.length === known.length ? known.length === 1 ? "Hay algo apuntado" : `Hay algo apuntado ${{ dia: "todos los días", semana: "todas las semanas", mes: "todos los meses" }[grain]}` : `Hay algo apuntado en ${busy.length} de ${known.length} ${unit}`}${first && first > world.period.from ? `, desde el ${shortDay(first)}` : ""}${ties === 1 && busy.length > 1 ? `. ${grain === "dia" ? "El día con más" : grain === "semana" ? "La semana con más" : "El mes con más"}: ${grain === "dia" ? longDay(top!.from) : grain === "mes" ? month.format(new Date(`${top!.from}T00:00:00Z`)) : spanText(top!, world.today)}, con ${total(top!)}` : ""}.`;
  const columns = series.map((item): Column => ({ label: labelOf(item, grain, grain === "dia" && world.period.from.slice(0, 7) === world.period.to.slice(0, 7)), values: item, unknown: !first || item.to < first, text: `${bucketText(item, grain, world.today)}: ${!first || item.to < first ? "sin datos" : counts(Object.fromEntries(keys.map((key) => [key, item[key]])))}` }));
  return (
    <Figure title={title} answer={answer} metric="days" still={paper} rows={list.map(rowOf)} table={{ head: ["Cuándo", ...keys.map((key) => ({ step: "Pasos", task: "Tareas", habit: "Hábitos" })[key])], rows: series.map((item) => [bucketText(item, grain, world.today), ...keys.map((key) => item[key])]) }}>
      {list.length >= FEW && series.length > 1 && <Columns columns={columns} keys={keys} label={`${title} ${answer}`} fixed={wide(paper)} height={paper ? 200 : 280} />}
      {grain !== "dia" && series.some(({ cut }) => cut) && list.length >= FEW && <p className="muted small">{grain === "semana" ? "La primera o la última semana no están enteras" : "El primer o el último mes no están enteros"} en este periodo.</p>}
    </Figure>
  );
}

const FIGURE_TEXT: Record<"tasks" | "steps" | "habits" | "projects", [string, string, (half: number) => string]> = {
  tasks: ["tarea terminada", "tareas terminadas", (half) => `y ${half} más con avances`], steps: ["paso dado", "pasos dados", (half) => `y ${half} a medias`],
  habits: ["vez con tus hábitos", "veces con tus hábitos", (half) => `y ${half} a medias`], projects: ["proyecto con avances", "proyectos con avances", () => ""],
};
/** The four figures, in a line of text and not as cards. Each one opens what is behind it. */
export function Totals({ world, paper }: Omit<View, "grain">) {
  const figures = figuresIn(world.snapshot, world.list), time = timeIn(world.facts, world.period), [open, setOpen] = useState<string | null>(null);
  const all: Fig[] = [figures.tasks, figures.steps, figures.habits, figures.projects], shown = all.find(({ id }) => id === open) ?? (open === "time" ? time : null);
  const say = (figure: Fig) => { const [one, many, half] = FIGURE_TEXT[figure.id as "tasks"]; return <><strong>{figure.value.toLocaleString("es-ES")}</strong> <span>{figure.value === 1 ? one : many}{figure.half > 0 && <small>{half(figure.half)}</small>}</span></>; };
  return (
    <section className="totals" aria-label="En cifras">
      <ul>{all.map((figure) => <li key={figure.id}>{paper ? <span className="total">{say(figure)}</span> : <button type="button" className="total" aria-expanded={open === figure.id} onClick={() => setOpen(open === figure.id ? null : figure.id)}>{say(figure)}</button>}</li>)}</ul>
      {shown && !paper && <div className="behind"><h3>{METRICS[shown.id].name}</h3><Meaning metric={shown.id} /><Records rows={shown.rows} /><Records rows={shown.halfRows} title={shown.id === "tasks" ? "Con avances, sin terminar" : "A medias"} />{!shown.rows.length && !shown.halfRows.length && <p className="muted">No hay ningún registro en este periodo.</p>}</div>}
      {time.value > 0 && <p className="muted">Con el temporizador has medido {duration(time.value)}. Es solo la parte que mediste. {!paper && <button type="button" className="text-button" aria-expanded={open === "time"} onClick={() => setOpen(open === "time" ? null : "time")}>De dónde sale</button>}</p>}
    </section>
  );
}

export function Compared({ world }: { world: World }) {
  const result = compare(world);
  return typeof result === "string" ? <p className="muted compared-none">{result}</p> : (
    <section className="compared"><h2>¿Y antes?</h2><p className="figure-answer">{result.text}</p><DataTable head={["", "Ahora", "Antes"]} rows={result.rows.map(([name, now, then]) => [name, now, then])} /></section>
  );
}

// --- Tasks and projects -----------------------------------------------------------

export function Created({ world, paper }: Omit<View, "grain">) {
  const { total, parts, rows } = outcomes(world), done = parts[0]!.value;
  return (
    <Figure title="¿Qué ha pasado con lo que apuntaste?" answer={total ? `${total === 1 ? `Creaste una tarea en este periodo${done ? " y ya está hecha" : ""}.` : `De las ${total} tareas que creaste en este periodo, ${done === total ? "todas están hechas" : done ? `${done} ya ${done === 1 ? "está hecha" : "están hechas"}` : "todas siguen abiertas o archivadas"}.`}${parts[3]!.value ? " Archivar también es decidir." : ""}` : "No creaste tareas en este periodo."} metric="outcomes" still={paper} rows={rows} table={{ head: ["Cómo está hoy", "Tareas"], rows: parts.map(({ name, value }) => [name, value]) }}>
      {total >= FEW && <Whole parts={parts} label="Tareas creadas" />}
    </Figure>
  );
}
const GROUPS: [GroupBy, string][] = [["area", "Área"], ["proyecto", "Proyecto"], ["prioridad", "Prioridad"]];
export function Choice<Value extends string>({ name, label, options, value, onChange }: { name: string; label: string; options: readonly (readonly [Value, string])[]; value: Value; onChange: (value: Value) => void }) {
  return <fieldset className="span"><legend className="sr-only">{label}</legend>{options.map(([key, text]) => <label key={key}><input type="radio" name={name} checked={value === key} onChange={() => onChange(key)} /><span>{text}</span></label>)}</fieldset>;
}
export function Where({ world, paper }: Omit<View, "grain">) {
  const [by, setBy] = useState<GroupBy>("area"), groups = groupsBy(world, by), sum = groups.reduce((all, { step, task }) => all + step + task, 0), top = [...groups].filter(({ name }) => !name.startsWith("Sin ")).sort((a, b) => b.task + b.step - a.task - a.step);
  const clear = top[0] && (!top[1] || top[0].task + top[0].step > top[1].task + top[1].step);
  return (
    <Figure title="¿Dónde avanzas?" answer={groups.length ? sum < FEW ? `Hay pocos avances todavía: ${join(groups.map(({ name, step, task }) => `${name}, ${step + task}`))}.` : clear ? `Donde más has avanzado es en ${top[0]!.name}.` : "Bastante repartido." : "Aquí se verá cuando haya pasos o tareas hechos."} metric="steps" still={paper} rows={taskRows(world.list)} table={{ head: ["Dónde", "Pasos", "Tareas"], rows: groups.map(({ name, step, task }) => [name, step, task]) }} tools={!paper && groups.length > 0 && <Choice name="agrupar" label="Agrupar por" options={GROUPS} value={by} onChange={setBy} />}>
      {sum >= FEW && <Bars keys={["step", "task"]} bars={groups.map(({ name, step, task }) => ({ name, values: { step, task }, text: `${step + task}` }))} />}
    </Figure>
  );
}
export function Postponed({ world, paper }: Omit<View, "grain">) {
  const list = putOff(world, world.period).filter(({ open }) => open >= 5), any = list.some(({ postponed }) => postponed > 0), top = [...list].sort((a, b) => b.postponed / b.open - a.postponed / a.open);
  const clear = any && top[0]!.postponed >= 3 && top.length > 1 && top[0]!.postponed / top[0]!.open > top[1]!.postponed / top[1]!.open;
  return (
    <Figure title="¿Qué sueles dejar para luego?" answer={any ? clear ? `Sobre todo cosas de ${top[0]!.category}: ${top[0]!.postponed} de ${top[0]!.open}. Dejar algo para luego también es organizarse.` : "No hay un área que destaque." : "Nada con «Ahora no» en este periodo, o hay pocas tareas para verlo por áreas."} metric="postponed" still={paper} rows={list.flatMap(({ rows }) => rows)} table={{ head: ["Área", "Para luego", "Abiertas"], rows: list.map(({ category, postponed, open }) => [category, postponed, open]) }}>
      {any && <Bars keys={["step"]} bars={list.map(({ category, postponed, open }) => ({ name: category, values: { step: postponed }, of: open, text: `${postponed} de ${open}` }))} />}
    </Figure>
  );
}

const WHO: Record<By, string> = { user: "Calculadas por ti", assistant: "Calculadas por la app", unknown: "Origen desconocido" };
const lanesOf = (list: Measured[], groups: readonly { name: string; is: (item: Measured) => boolean }[]) => groups.flatMap(({ name, is }) => { const own = list.filter(is); if (own.length < MIN_MEASURED) return []; const all = precisionOf(name, own); return [{ name, middle: all.ratio, detail: `${own.length} tareas, ${ratioText(all.ratio)}`, dots: own.map((item) => ({ id: item.id, ratio: item.ratio, text: `${item.title}: ${item.actual} min, previstos ${item.estimate}` })) }]; });
export function Estimates({ world, paper }: Omit<View, "grain">) {
  const { list, finished } = measured(world, world.period), options = (["user", "assistant", "unknown"] as const).filter((by) => list.some((item) => item.by === by));
  const [asked, setWho] = useState<By>("user"), who = options.includes(asked) ? asked : options[0] ?? "user", [by, setBy] = useState<"area" | "esfuerzo">("area");
  const own = list.filter((item) => item.by === who), all = precisionOf("Todas", own), enough = own.length >= MIN_MEASURED;
  const lanes = enough ? [...lanesOf(own, [{ name: "Todas", is: () => true }]), ...lanesOf(own, by === "area" ? CATEGORIES.map((name) => ({ name, is: (item) => item.category === name })) : (["low", "medium", "high"] as Energy[]).map((key) => ({ name: `Esfuerzo ${{ low: "bajo", medium: "medio", high: "alto" }[key]}`, is: (item) => item.energy === key })))] : [];
  return (
    <Figure title="¿Calculas bien el tiempo?" metric="estimates" still={paper} rows={own.map((item) => ({ id: item.id, title: item.title, detail: `previsto ${item.estimate} min, real ${item.actual} min`, href: `/tareas/${item.id}` }))}
      answer={enough ? `Las tareas medidas duran ${ratioText(all.ratio)}: ${Math.round(all.actual)} minutos es lo habitual, con ${Math.round(all.estimate)} previstos.${who === "assistant" ? " Esas estimaciones las puso la app." : who === "unknown" ? " De estas no consta quién puso la estimación." : ""}` : `Cuando midas ${MIN_MEASURED} tareas con el temporizador de «Empezar», aquí verás si sueles calcular de más o de menos.${own.length ? ` Ahora hay ${own.length}.` : ""}`}
      table={lanes.length ? { head: ["Grupo", "Tareas", "Previsto (min)", "Real (min)"], rows: [{ name: "Todas", list: own }, ...CATEGORIES.map((name) => ({ name: name as string, list: own.filter((item) => item.category === name) }))].filter((group) => group.list.length >= MIN_MEASURED).map((group) => { const found = precisionOf(group.name, group.list); return [group.name, group.list.length, Math.round(found.estimate), Math.round(found.actual)]; }) } : undefined}
      tools={!paper && list.length >= MIN_MEASURED && <div className="figure-tools">{options.length > 1 && <Choice name="quien" label="Quién calculó" options={options.map((key) => [key, WHO[key]] as const)} value={who} onChange={setWho} />}{enough && <Choice name="grupo-tiempo" label="Agrupar por" options={[["area", "Área"], ["esfuerzo", "Esfuerzo"]]} value={by} onChange={setBy} />}</div>}>
      {enough && <><Ratios lanes={lanes} fixed={wide(paper)} /><p className="muted small">Hay tiempo medido en {list.length} de {finished} tareas terminadas.</p></>}
    </Figure>
  );
}
export function Projects({ world, grain, paper }: View) {
  const [limit, setLimit] = useState(4), list = projectsView(world, grain), shown = paper ? list : list.slice(0, limit);
  return (
    <section className="figure"><h2>¿Cómo van tus proyectos?</h2><p className="figure-answer">{list.length ? "Del que se movió hace menos al que lleva más en calma." : "Cuando tengas un proyecto con tareas, aquí verás cómo evoluciona."}</p>
      <ul className="project-lines">{shown.map((view) => (
        <li key={view.project.id}><div><h3><ProjectMark project={view.project} size={20} /> {paper ? view.project.name : <Link href={`/tareas/proyecto/${view.project.id}`}>{view.project.name}</Link>}</h3>
          <p>{view.status}. {view.progress ? `${plural(view.done, "tarea hecha", "tareas hechas")} y ${plural(view.pending, "pendiente", "pendientes")}, ${view.progress.percent} %.` : "Todavía sin tareas, así que no hay porcentaje."}</p>
          <p className="muted small">{view.last ? `Último movimiento: ${shortDay(view.last)}.` : "Aún sin empezar."} Creado el {shortDay(view.created)}. {view.inPeriod ? `En este periodo, ${plural(view.inPeriod, "avance", "avances")}.` : ""}</p></div>
          {view.line.length >= FEW ? <Progress points={view.line} label={`Avance de ${view.project.name}: del ${view.line[0]!.percent} % al ${view.line.at(-1)!.percent} %`} /> : view.line.length > 1 && <p className="muted small">Del {view.line[0]!.percent} % al {view.line.at(-1)!.percent} % en este periodo.</p>}</li>))}</ul>
      {!paper && list.length > limit && <button type="button" className="button quiet more" onClick={() => setLimit(limit + 10)}>Ver más proyectos</button>}
      {!paper && list.length > 0 && <details className="fold figure-fold"><summary>Ver los datos</summary><DataTable head={["Proyecto", "Hechas", "Pendientes", "Avance", "Último movimiento"]} rows={list.map((view) => [view.project.name, view.done, view.pending, view.progress ? `${view.progress.percent} %` : "", view.last ? shortDay(view.last) : ""])} /><Meaning metric="project" /></details>}
    </section>
  );
}
export function Lead({ world }: { world: World }) { const found = leadTime(world.snapshot, world.period); return found && <p className="muted lead-time">{leadText(found)}</p>; }

// --- Habits and routines ----------------------------------------------------------

const names = (view: HabitView) => view.habit.name;
export function Habits({ world, paper, treatments = true }: Omit<View, "grain"> & { treatments?: boolean }) {
  const all = habitViews(world).filter((view) => treatments || !view.treatment), [limit, setLimit] = useState(8), shown = paper ? all : all.slice(0, limit), done = all.reduce((sum, view) => sum + view.done, 0);
  return (
    <>
      <Figure title="¿Cuánto has estado con cada hábito?" metric="habits" still={paper} rows={world.list.filter((fact) => fact.kind === "habit" && (treatments || !fact.treatment)).map(rowOf)} answer={all.length ? `${plural(done, "vez", "veces")} con ${plural(all.filter((view) => view.done).length, "hábito", "hábitos")}. Van por orden alfabético: cada uno tiene su ritmo y no compiten.` : "Cuando apuntes un hábito, aquí verás tu ritmo real."} table={{ head: ["Hábito", "Hecho", "A medias", "«Hoy no»"], rows: all.map((view) => [names(view), view.done, view.half, view.skipped]) }}>
        {all.length > 0 && (done >= FEW ? <Bars keys={["habit"]} bars={shown.map((view) => ({ name: names(view), values: { habit: view.done }, text: `${view.done}`, detail: view.half ? `y ${view.half} a medias` : undefined }))} /> : <Few>{join(all.map((view) => `${names(view)}, ${view.done}${view.half ? ` y ${view.half} a medias` : ""}`))}.</Few>)}
        {!paper && all.length > limit && <button type="button" className="button quiet more" onClick={() => setLimit(100)}>Ver todos</button>}
      </Figure>
      {all.length > 0 && <Rhythms views={shown} paper={paper} />}
    </>
  );
}
function Rhythms({ views, paper }: { views: HabitView[]; paper?: boolean }) {
  const list = views.filter((view) => !view.treatment);
  if (!list.length) return null;
  return (
    <section className="figure"><h2>¿Tu frecuencia se parece a la que elegiste?</h2><p className="figure-answer">Lo elegido y lo real, juntos. Si no coinciden, puede que toque ajustar lo elegido.</p>
      <ul className="habit-lines">{list.map((view) => { const weeks = view.weeks.filter(({ paused }) => !paused), draw = weeks.length >= FEW && view.done >= FEW; return (
        <li key={view.habit.id}><div><h3><ProjectMark project={view.habit} size={18} /> {paper ? names(view) : <Link href={`/habitos/${view.habit.id}`}>{names(view)}</Link>}</h3><p>{view.note}{view.changed && " Cambiaste la frecuencia en este periodo: cada semana se mira con la que tenía."}</p>{view.part && <p className="muted small">Suele caer por la {view.part.toLowerCase()}.</p>}</div>
          {draw && <Columns keys={["habit"]} fixed={paper ? 300 : undefined} height={paper ? 110 : 130} label={`Veces por semana de ${names(view)}`} hint={weeks.some(({ target }) => target) ? "Por semanas. La raya es lo que elegiste." : "Por semanas."} columns={weeks.map((week) => ({ label: `${Number(week.from.slice(8))}/${Number(week.from.slice(5, 7))}`, values: { habit: week.done }, text: `Semana del ${shortDay(week.from)}: ${plural(week.done, "día", "días")}${week.target ? `, elegiste ${week.target}` : ""}${week.cut ? " (sin acabar)" : ""}` }))} mark={weeks.map((week) => (week.cut ? null : week.target))} />}</li>); })}</ul>
      {!paper && <p className="muted small">El detalle de cada uno está en <Link href="/habitos?vista=ritmo">Mi ritmo</Link>. Las semanas con pausa no aparecen.</p>}
    </section>
  );
}
export function Routines({ world, paper, treatments = true }: Omit<View, "grain"> & { treatments?: boolean }) {
  const list = routineViews(world);
  if (!list.length) return paper ? null : <section className="figure"><h2>¿Cómo salen tus rutinas?</h2><p className="figure-answer">Cuando empieces una rutina, aquí verás qué pasos salen casi siempre. Una parte también cuenta.</p></section>;
  return (
    <section className="figure"><h2>¿Cómo salen tus rutinas?</h2><p className="figure-answer">Solo cuentan los días que las empezaste. Una parte también es una rutina.</p>
      {list.map((view) => (
        <div key={view.routine.id} className="routine-lines"><h3>{paper ? view.routine.name : <Link href={`/habitos/rutina/${view.routine.id}`}>{view.routine.name}</Link>}</h3>
          <p>Lo habitual: {view.done} de {plural(view.total, "paso", "pasos")}. Contando todos los días, el {view.percent} %. En {plural(view.days.length, "día", "días")}: {!view.whole ? "siempre por partes" : !view.part ? "siempre entera" : `entera ${view.whole} y por partes ${view.part}`}.</p>
          <Bars keys={["habit"]} bars={view.steps.filter((step) => treatments || !step.treatment).map((step) => (step.treatment ? { name: step.name, values: {}, text: plural(step.done, "vez", "veces") } : { name: step.name, values: { habit: step.done }, of: step.days, text: `${step.done} de ${plural(step.days, "día", "días")}`, detail: step.skipped ? `«Hoy no», ${plural(step.skipped, "vez", "veces")}` : undefined }))} /></div>))}
      {!paper && <details className="fold figure-fold"><summary>Ver los datos</summary><DataTable head={["Rutina y día", "Pasos hechos", "Pasos que tocaban"]} rows={list.flatMap((view) => view.days.map((item) => [`${view.routine.name}, ${shortDay(item.day)}`, item.done, item.total]))} /><Meaning metric="routines" /></details>}
    </section>
  );
}
export function Returns({ world }: { world: World }) {
  const list = returnsOf(world), usual = comebacks(world);
  if (!list.length && !usual) return null;
  return <section className="figure"><h2>Volver</h2><p className="figure-answer">{list.length ? "Has retomado cosas en este periodo. Volver cuenta tanto como seguir." : usual!.text}</p>{list.length > 0 && <ul className="records">{list.slice(0, 8).map(({ habit, day }) => <li key={habit.id + day}><Link href={`/habitos/${habit.id}`}>{habit.name}</Link><small>volviste el {shortDay(day)}</small></li>)}</ul>}{list.length > 0 && usual && <p className="muted">{usual.text}</p>}</section>;
}

// --- Time and energy ---------------------------------------------------------------

export function Parts({ world, paper }: Omit<View, "grain">) {
  const timed = world.list.filter((fact) => fact.part), parts = byPart(timed), top = [...parts].sort((a, b) => b.value - a.value), clear = top[0]!.value > top[1]!.value, enough = timed.length >= MIN_TIMED, hours = byHour(timed), weeks = Math.max(1, Math.round(world.period.days / 7)), [more, setMore] = useState(false);
  return (
    <Figure title="¿En qué momento del día avanzas?" metric="moments" still={paper} rows={timed.map(rowOf)} answer={enough ? `${clear ? `Lo que más marcas es ${{ morning: "por la mañana", afternoon: "por la tarde", evening: "por la noche", night: "de madrugada" }[top[0]!.key]}: ${top[0]!.value} de ${timed.length} avances` : "Está repartido entre varios momentos"}, en ${plural(weeks, "semana", "semanas")}. Es un recuento, no una regla.` : `Hacen falta ${MIN_TIMED} avances con hora para verlo. Ahora hay ${timed.length}.`} table={enough ? { head: ["Momento", "Avances"], rows: parts.map((part) => [`${part.name}, ${part.hours}`, part.value]) } : undefined}>
      {enough && <><Bars keys={["step"]} bars={parts.map((part) => ({ name: part.name, detail: part.hours, values: { step: part.value }, text: `${part.value}` }))} />
        {!paper && <button type="button" className="text-button" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Quitar las horas" : "Ver hora por hora"}</button>}
        {more && <Columns keys={["step"]} height={190} label="Avances en cada hora del día" columns={hours.map((value, hour) => ({ label: `${hour}`, values: { step: value }, text: `De ${hour} a ${hour + 1} h: ${plural(value, "avance", "avances")}` }))} />}</>}
    </Figure>
  );
}
export function Weekdays({ world, paper }: Omit<View, "grain">) {
  const days = byWeekday(world), weeks = Math.min(...days.map((day) => day.days)), enough = weeks >= 2 && world.list.length >= MIN_TIMED, top = [...days].sort((a, b) => b.mean - a.mean);
  return (
    <Figure title="¿Qué días de la semana?" metric="weekdays" still={paper} answer={enough ? top[0]!.mean > top[1]!.mean * 1.1 ? `Los ${plainWeekday(days.indexOf(top[0]!))} tienen algo más de media: ${decimal(top[0]!.mean)} avances.` : "Los días se parecen bastante entre sí." : "Hacen falta al menos dos semanas y diez avances para verlo."} table={enough ? { head: ["Día", "Media", "Total", "Cuántos hubo"], rows: days.map((day) => [capital(day.name), day.mean, day.total, day.days]) } : undefined}>
      {enough && <Columns keys={["step"]} height={190} fixed={wide(paper)} label="Media de avances por día de la semana" columns={days.map((day) => ({ label: day.name.slice(0, 3), values: { step: Math.round(day.mean * 10) / 10 }, text: `${capital(day.name)}: ${decimal(day.mean)} avances de media, en ${plural(day.days, "día", "días")}` }))} />}
    </Figure>
  );
}
export function EnergyFigure({ world, paper }: Omit<View, "grain">) {
  const all = byEnergy(world), list = all.filter((view) => view.days >= MIN_DECLARED), total = (view: (typeof all)[number]) => view.step + view.task + view.habit, said = all.reduce((sum, view) => sum + view.days, 0);
  return (
    <Figure title="¿Y según tu energía?" metric="energy" still={paper} answer={list.length ? `${list.length > 1 ? "Media de avances en los días con cada energía" : "De momento solo hay suficiente de una energía"}. Describe esos días, no cómo eres.` : `Si dices cómo está tu energía en Inicio, aquí verás qué haces en cada caso. ${said ? `Ahora hay ${plural(said, "día", "días")}; hacen falta ${MIN_DECLARED} de la misma.` : ""}`} table={list.length ? { head: ["Energía", "Días", "Pasos al día", "Tareas al día", "Hábitos al día", "Minutos de un paso"], rows: all.map((view) => [ENERGY_NAMES[view.key], view.days, view.step, view.task, view.habit, view.size ?? ""]) } : undefined}>
      {list.length > 0 && <Bars keys={["step", "task", "habit"]} bars={list.map((view) => ({ name: ENERGY_NAMES[view.key], detail: plural(view.days, "día", "días"), values: view, text: decimal(total(view)) }))} />}
    </Figure>
  );
}
const KINDS: [Kind | "all", string][] = [["all", "Todo"], ["task", "Tareas"], ["step", "Pasos"], ["habit", "Hábitos"]];
export function Days({ world, paper }: Omit<View, "grain">) {
  const [kind, setKind] = useState<Kind | "all">("all"), [day, setDay] = useState<string | null>(null), months = calendar(world, kind), shown = world.list.filter((fact) => fact.day === day && (kind === "all" || fact.kind === kind));
  const active = months.reduce((sum, item) => sum + item.days.filter(({ count }) => count).length, 0), known = world.facts.first ? months.reduce((sum, item) => sum + item.days.filter(({ unknown }) => !unknown).length, 0) : 0, { from } = covered(world);
  return (
    <Figure title="Tus días" metric="days" still={paper} answer={known ? `${active ? `Hay algo apuntado en ${active} de ${plural(known, "día", "días")}` : "No hay nada apuntado en estos días"}${from > world.period.from ? `, desde el ${shortDay(from)}` : ""}.${active < known ? " Los demás solo están en blanco." : ""}` : "Aquí se irán coloreando los días con algo hecho."} table={{ head: ["Mes", "Días con algo", "Avances"], rows: months.map((item) => [item.key, item.days.filter(({ count }) => count).length, item.days.reduce((sum, { count }) => sum + count, 0)]) }} tools={!paper && <Choice name="que-dias" label="Qué enseñar" options={KINDS} value={kind} onChange={setKind} />}>
      <Months months={months} still={paper} chosen={day} onChoose={(next) => setDay(day === next ? null : next)} />
      {!paper && <div className="day-detail" role="status">{day && <><p><strong>{capital(longDay(day))}</strong> {shown.length ? "" : world.facts.first && day >= world.facts.first ? "Nada apuntado." : "Sin datos."}</p><Records rows={shown.map(rowOf)} /></>}</div>}
    </Figure>
  );
}
