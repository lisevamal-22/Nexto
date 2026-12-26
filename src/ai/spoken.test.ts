import { describe, expect, it } from "vitest";
import { normalize } from "./contract";
import { organizeLocally } from "./local-parser";
import { understandLocally } from "./local-understanding";

const read = (text: string) => understandLocally({ text, today: "2026-12-24", focus: null, tasks: [] });
const tasks = (text: string) => read(text).new_items.filter((item) => item.type === "task").map((item) => item.title);

describe("hablar con rodeos", () => {
  it.each<[string, string[]]>([
    ["Ay, pues tengo que hacer la compra y necesito llamar al banco y debería ordenar el armario", ["Hacer la compra", "Llamar al banco", "Ordenar el armario"]],
    ["tengo que hacer la compra necesito llamar al banco debería ordenar el armario", ["Hacer la compra", "Llamar al banco", "Ordenar el armario"]],
    ["debería llamar a mi madre", ["Llamar a mi madre"]],
    ["tendría que pedir cita en el dentista", ["Pedir cita en el dentista"]],
    ["ah y necesitaría renovar el DNI", ["Renovar el DNI"]],
    ["y creo que debería mirar lo del seguro del coche", ["Mirar lo del seguro del coche"]],
    ["sí, tengo que comprar leche", ["Comprar leche"]],
    ["lo primero que tengo que hacer es fregar los platos", ["Fregar los platos"]],
    ["no me puedo olvidar de pagar el recibo de la luz", ["Pagar el recibo de la luz"]],
    ["necesito que me arreglen la caldera", ["Conseguir que me arreglen la caldera"]],
    ["voy a tener que llamar al fontanero", ["Llamar al fontanero"]],
    ["Pues nada tengo que recoger el paquete y ay sí también necesito comprar pilas", ["Recoger el paquete", "Comprar pilas"]],
  ])("%s", (said, titles) => expect(tasks(said)).toEqual(titles));

  it("lo que suena a hábito no se lleva lo demás por delante", () => {
    const { new_items, habit_actions } = read("vale pues hoy tengo que hacer la cena y además debería estudiar inglés un rato");
    expect(new_items.map(({ title, deadline }) => [title, deadline])).toEqual([["Hacer la cena", "2026-12-24"]]);
    expect(habit_actions.map(({ name }) => name)).toEqual(["Estudiar inglés un rato"]);
  });
  it("estar mal no borra la tarea que se dice después", () => {
    expect(tasks("estoy agobiada tengo que entregar el informe")).toEqual(["Entregar el informe"]);
    expect(read("estoy agobiada tengo que entregar el informe").emotion).toBe("overwhelmed");
  });
  it("cada día va con lo suyo", () => {
    expect(read("el lunes tengo que llamar a Ana el martes tengo que ir al banco").new_items.map(({ title, deadline }) => [title, deadline])).toEqual([["Llamar a Ana", "2026-12-28"], ["Ir al banco", "2026-12-29"]]);
  });
  it.each(["ya no tengo que llamar al banco", "no sé si debería llamar a Luis", "¿qué debería hacer?", "nada de energía", "debería haber estudiado más"])("no es una tarea: %s", (said) => expect(tasks(said)).toEqual([]));
  it.each<[string, string]>([
    ["tengo que hacer la lista de lo que tengo que comprar", "Hacer la lista de lo que tengo que comprar"],
    ["tengo que preguntarle a Ana si tengo que llevar algo", "Preguntarle a Ana si tengo que llevar algo"],
    ["tengo que quedar con Eva para ver a qué hora hay que ir", "Quedar con Eva para ver a qué hora hay que ir"],
    ["tengo que recordar a Pablo que tiene que pagar", "Recordar a Pablo que tiene que pagar"],
  ])("lo que va dentro se queda: %s", (said, title) => expect(tasks(said)).toEqual([title]));
  it("un deseo se guarda limpio, y sigue siendo un deseo", () => {
    expect(read("me gustaría apuntarme a clases de cerámica").new_items.map(({ type, title }) => [type, title])).toEqual([["intention", "Apuntarme a clases de cerámica"]]);
    expect(read("quiero más tiempo para mí").new_items[0]!.title).toBe("Quiero más tiempo para mí");
  });
  it("si la IA deja el rodeo en el nombre, se quita igual", () => {
    const [item] = organizeLocally("comprar pan", "2026-12-24", "adaptive").items;
    expect(normalize({ urgent_help: false, reply: "", items: [{ ...item!, title: "Debería llamar al banco" }] }).items[0]!.title).toBe("Llamar al banco");
  });
  it("con textos larguísimos no se atasca", () => {
    const from = performance.now();
    for (const piece of ["ay pues ", "y que ", "tengo que ", "debería hacer ", "a ver a ", "creo que ", "   ", "hoy "]) read(piece.repeat(8000 / piece.length));
    expect(performance.now() - from).toBeLessThan(3000);
  });
});
