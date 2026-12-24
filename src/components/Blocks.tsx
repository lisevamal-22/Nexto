"use client";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { describe } from "@/domain/actions";
import { blankDraft } from "@/domain/converse";
import { dayOf } from "@/domain/dates";
import { CATEGORIES, type Block, type Category, type DateKind, type DraftItem, type ItemType, type Message, type Option } from "@/domain/types";
import { useApp } from "@/state/app-store";
import { TYPE_LABEL } from "./ItemCard";
import { NextMove } from "./NextMove";
import { StepsEditor } from "./StepsEditor";

export function useChoose(messageId: string) {
  const choose = useApp((state) => state.choose);
  const router = useRouter();
  return async (option: Option, fromSuggestion = false) => { const path = await choose(messageId, option, fromSuggestion); if (path) router.push(path); };
}

/** Only the last block stays open. The rest become one line, and unsaved lists can be reopened. */
export function BlockView({ message, latest }: { message: Message; latest: boolean }) {
  const [reopened, setReopened] = useState(false);
  const { block } = message;
  if (!block) return null;
  const waiting = block.status === "open" && (block.type === "review" || block.type === "confirm");
  if (block.status !== "open" || (!latest && !(waiting && reopened))) {
    return <p className="block-line">{lineFor(block)}{waiting && <> <button type="button" className="text-button" onClick={() => setReopened(true)}>Abrir</button></>}</p>;
  }
  if (block.type === "review") return <Review message={message} items={block.items} />;
  if (block.type === "confirm") return <Confirm message={message} block={block} />;
  if (block.type === "choice") return <Choice message={message} options={block.options} />;
  if (block.type === "steps") return <StepsEditor taskId={block.taskId} />;
  return <NextMove taskId={block.habitId ?? block.taskId} />;
}
function lineFor(block: Block): string {
  switch (block.type) {
    case "review": return block.status === "done" ? "Lista guardada." : block.status === "dismissed" ? "Lista descartada." : `Lista sin guardar, con ${block.items.length} ${block.items.length === 1 ? "cosa" : "cosas"}.`;
    case "confirm": return block.status === "done" ? "Confirmado." : block.status === "dismissed" ? "Sin cambios." : "Pregunta sin responder.";
    case "choice": return block.chosen ? `Elegiste: ${block.chosen}.` : "";
    case "steps": return "Pasos guardados en la tarea.";
    case "next": return "Te propuse un siguiente paso.";
  }
}

function Choice({ message, options }: { message: Message; options: Option[] }) {
  const choose = useChoose(message.id);
  const thinking = useApp((state) => state.thinking);
  return <div className="choices">{options.map((option) => <button key={option.label} type="button" className="button" disabled={thinking} onClick={() => void choose(option)}>{option.label}</button>)}</div>;
}

function Confirm({ message, block }: { message: Message; block: Extract<Block, { type: "confirm" }> }) {
  const { snapshot, answerConfirm } = useApp();
  const { action } = block;
  const dated = (action.type === "deadline" || action.type === "postpone") && action.date !== null;
  const planned = action.type === "plan";
  const [date, setDate] = useState(dated ? action.date! : planned ? action.day : "");
  const words = describe(dated ? { ...action, date: date || action.date! } : planned ? { ...action, day: date || action.day } : action, snapshot);
  return (
    <div className="confirm">
      <p><strong>{words.title}</strong></p>
      <dl><dt>Ahora</dt><dd>{words.before}</dd><dt>Después</dt><dd>{words.after}</dd></dl>
      {(dated || planned) && <label className="confirm-date">Otra fecha <input type="date" min={dayOf(new Date())} value={date} onChange={(event) => setDate(event.target.value)} /></label>}
      <div className="choices"><button type="button" className="button primary" onClick={() => answerConfirm(message.id, true, date || undefined)}>{words.accept}</button><button type="button" className="button" onClick={() => answerConfirm(message.id, false)}>Dejarlo como está</button></div>
    </div>
  );
}

function Review({ message, items }: { message: Message; items: DraftItem[] }) {
  const { snapshot, updateReview, saveReview, dismissReview } = useApp();
  const projects = Object.values(snapshot.projects).filter((project) => project.status === "active");
  const set = (id: string, patch: Partial<DraftItem>) => updateReview(message.id, items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const remove = (id: string) => updateReview(message.id, items.filter((item) => item.id !== id).map((item) => (item.dependsOn === id ? { ...item, dependsOn: null, dependencyConfirmed: false } : item)));
  return (
    <div className="review">
      <ul>{items.map((item) => {
        const twin = item.sameAs ? snapshot.tasks[item.sameAs] : null;
        const using = !!twin && item.useExisting;
        const first = items.find((other) => other.id === item.dependsOn);
        return (
          <li key={item.id}>
            <div className="review-head">
              <input aria-label="Título" autoFocus={item.title === ""} value={using ? twin.title : item.title} readOnly={using} maxLength={200} placeholder="¿Qué más hay?" onChange={(event) => set(item.id, { title: event.target.value })} />
              <button type="button" className="button quiet icon-only" aria-label={`Quitar «${item.title}»`} onClick={() => remove(item.id)}><Trash2 size={18} aria-hidden /></button>
            </div>
            {!using && <div className="item-fields">
              <label className="select"><span className="sr-only">Tipo</span><select value={item.type} onChange={(event) => set(item.id, { type: event.target.value as ItemType })}>{Object.entries(TYPE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              {item.type === "task" && <>
                <label className="select"><span className="sr-only">Área</span><select value={item.category} onChange={(event) => set(item.id, { category: event.target.value as Category })}>{CATEGORIES.map((name) => <option key={name}>{name}</option>)}</select></label>
                <label>Fecha <input type="date" value={item.deadline ?? ""} onChange={(event) => set(item.id, { deadline: event.target.value || null, dateGuessed: false })} /></label>
                {item.deadline && <label className="select"><span className="sr-only">Qué significa la fecha</span><select value={item.dateKind} onChange={(event) => set(item.id, { dateKind: event.target.value as DateKind })}><option value="deadline">Es la fecha límite</option><option value="plan">Lo haré ese día</option>{item.time && <option value="appointment">Es una cita</option>}</select></label>}
                {item.time && item.dateKind !== "deadline" && <span>A las {item.time}</span>}
                {projects.length > 0 && <label className="select"><span className="sr-only">Proyecto</span><select value={item.projectId ?? ""} onChange={(event) => set(item.id, { projectId: event.target.value || null })}><option value="">Sin proyecto</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>}
              </>}
            </div>}
            {!using && item.type === "task" && item.dateGuessed && item.deadline && <p className="doubt">¿También para ese día? <button type="button" className="text-button" onClick={() => set(item.id, { dateGuessed: false })}>Sí</button> <button type="button" className="text-button" onClick={() => set(item.id, { deadline: null, dateGuessed: false, time: null })}>Sin fecha</button></p>}
            {twin && <div className="doubt">{using ? <>Ya la tienes, así que no la repito. <button type="button" className="text-button" onClick={() => set(item.id, { useExisting: false })}>Crear otra</button></> : <>Se parece a «{twin.title}». <button type="button" className="text-button" onClick={() => set(item.id, { useExisting: true })}>Es la misma</button></>}
              {using && item.deadline && item.deadline !== twin.deadline && <label className="check"><input type="checkbox" checked={item.applyDate} onChange={(event) => set(item.id, { applyDate: event.target.checked })} /> {item.dateKind === "deadline" ? "Cambiar su fecha límite al" : "Ponerla en el calendario el"} {new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(item.deadline))}</label>}</div>}
            {first && <label className="doubt check"><input type="checkbox" checked={item.dependencyConfirmed} onChange={(event) => set(item.id, { dependencyConfirmed: event.target.checked })} /> Esperar a terminar antes «{first.title}»</label>}
          </li>);
      })}</ul>
      <button type="button" className="button quiet add" onClick={() => updateReview(message.id, [...items, blankDraft(crypto.randomUUID())])}><Plus size={18} aria-hidden /> Añadir algo</button>
      <div className="choices"><button type="button" className="button primary large" disabled={!items.some((item) => item.title.trim())} onClick={() => saveReview(message.id)}>Guardar todo</button><button type="button" className="button quiet" onClick={() => dismissReview(message.id)}>No guardar nada</button></div>
    </div>
  );
}
