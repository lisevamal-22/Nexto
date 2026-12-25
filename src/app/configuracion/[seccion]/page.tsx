"use client";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { ComponentType } from "react";
import { AboutYou } from "@/components/settings/AboutYou";
import { Appearance } from "@/components/settings/Appearance";
import { AssistantSettings } from "@/components/settings/Assistant";
import { DataSettings } from "@/components/settings/Data";
import { NoticeSettings } from "@/components/settings/Notifications";
import { Reset, useTarget } from "@/components/settings/parts";
import { HabitSettings, PetSettings } from "@/components/settings/Simple";
import { YourTime } from "@/components/settings/YourTime";
import { SECTIONS, type Section } from "@/domain/settings";

const BODY: Record<Section, ComponentType> = { "sobre-ti": AboutYou, tiempo: YourTime, asistente: AssistantSettings, habitos: HabitSettings, avisos: NoticeSettings, ajolote: PetSettings, apariencia: Appearance, datos: DataSettings };
export default function SettingsSection() {
  const { seccion } = useParams<{ seccion: string }>(), section = SECTIONS.find(({ slug }) => slug === seccion);
  useTarget();
  const back = <Link className="back" href="/configuracion"><ArrowLeft size={18} aria-hidden /> Configuración</Link>;
  if (!section) return <div className="page settings">{back}<h1>No encuentro esa página</h1></div>;
  const Body = BODY[section.slug];
  return <div className="page settings">{back}<h1>{section.title}</h1><Body /><Reset section={section.slug} /></div>;
}
