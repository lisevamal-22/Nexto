"use client";
import { usePreferences } from "./settings/parts";

/** A photo, the first letter of the name or a small axolotl. */
export function Avatar({ size = 32 }: { size?: number }) {
  const { picture, photo, name } = usePreferences(), box = { width: size, height: size };
  if (picture === "photo" && photo) return <img className="avatar" src={photo} alt="" style={box} />;
  if (picture === "initial" && name) return <span className="avatar avatar-initial" aria-hidden="true" style={{ ...box, fontSize: size * 0.5 }}>{[...name][0]!.toUpperCase()}</span>;
  return <svg className="avatar" viewBox="0 0 32 32" style={box} aria-hidden="true"><circle cx="16" cy="16" r="16" className="avatar-back" />
    <g className="avatar-gills" fill="none" strokeWidth="2.4" strokeLinecap="round"><path d="M7.5 12 4.5 9.5M7 16H3.4M7.5 20l-3 2.5M24.500 12l3-2.500M25 16h3.600M24.500 20l3 2.500" /></g>
    <ellipse cx="16" cy="16.500" rx="9.500" ry="7.800" className="avatar-head" /><circle cx="12" cy="16" r="1.300" className="avatar-line" /><circle cx="20" cy="16" r="1.300" className="avatar-line" /><path d="M13.500 19.200q2.500 1.800 5 0" className="avatar-mouth" fill="none" strokeWidth="1.300" strokeLinecap="round" /></svg>;
}
