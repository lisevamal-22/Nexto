"use client";
import { artOf } from "./Axolotl";
import { usePreferences } from "./settings/parts";

/** A photo, the first letter of the name or a small axolotl. */
export function Avatar({ size = 32 }: { size?: number }) {
  const { picture, photo, name } = usePreferences(), box = { width: size, height: size };
  if (picture === "photo" && photo) return <img className="avatar" src={photo} alt="" style={box} />;
  if (picture === "initial" && name) return <span className="avatar avatar-initial" aria-hidden="true" style={{ ...box, fontSize: size * 0.5 }}>{[...name][0]!.toUpperCase()}</span>;
  return <img className="avatar" src={artOf("cara")} alt="" style={box} />;
}
