import type { Item } from "@/domain/room";
import { artOf } from "../Axolotl";

/** The same thing as in its home, small and on its own. */
export function Thumb({ item: { id, place } }: { item: Item }) {
  return <span className="thumb" data-place={place} aria-hidden="true"><img alt="" decoding="async" src={artOf(`casa/${id === "luz-dia" ? "view-day" : id}`)} /></span>;
}
