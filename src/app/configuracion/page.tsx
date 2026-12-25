"use client";
import { ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { usePreferences } from "@/components/settings/parts";
import { findSettings, hrefOf, SECTIONS, summaryOf } from "@/domain/settings";

export default function Settings() {
  const preferences = usePreferences(), [query, setQuery] = useState(""), found = findSettings(query);
  return (
    <div className="page settings"><header className="settings-head"><Avatar size={56} /><h1>Configuración</h1></header>
      <label className="find-box settings-find"><Search size={18} aria-hidden /><span className="sr-only">Buscar un ajuste</span><input type="search" placeholder="Buscar, por ejemplo «letra» o «ruido»" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      {query.trim().length > 1 ? <div role="status">{found.length ? <ul className="settings-list">{found.map(([id, { title, text, section }]) => <li key={id}><Link href={hrefOf(id)}><span><strong>{title}</strong><small>{SECTIONS.find(({ slug }) => slug === section)!.title}. {text}</small></span><ChevronRight size={20} aria-hidden /></Link></li>)}</ul> : <p className="empty">No encuentro nada con esa palabra. Prueba con otra o mira las categorías.</p>}</div>
        : <ul className="settings-list">{SECTIONS.map(({ slug, title }) => <li key={slug}><Link href={`/configuracion/${slug}`}><span><strong>{title}</strong><small>{summaryOf(slug, preferences)}</small></span><ChevronRight size={20} aria-hidden /></Link></li>)}</ul>}
    </div>
  );
}
