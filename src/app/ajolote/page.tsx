"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Axolotl } from "@/components/Axolotl";
import { dayOf, relativeDay } from "@/domain/dates";
import { pointsOf, rewardText } from "@/domain/rewards";
import { capitalize } from "@/domain/text";
import { useApp } from "@/state/app-store";

export default function Page() {
  const snapshot = useApp((state) => state.snapshot);
  const [limit, setLimit] = useState(10);
  const today = dayOf(new Date());
  const { milestones, recent } = useMemo(() => {
    const own = Object.values(snapshot.rewards).filter((reward) => !reward.example).sort((a, b) => b.day.localeCompare(a.day) || b.createdAt.localeCompare(a.createdAt));
    return { milestones: own.filter((reward) => reward.points === 0), recent: own.filter((reward) => reward.points > 0) };
  }, [snapshot.rewards]);
  const points = pointsOf(snapshot.rewards);
  return (
    <div className="page pet-page"><h1>Ajolote</h1>
      <div className="pet-room"><Axolotl mood="sleep" className="soon-pet" /><p><span className="tag">Próximamente</span> Aquí tendrá su cuarto, con cama, alfombra y juguetes. No habrá que darle de comer ni cuidarlo: estará bien siempre, vengas cuando vengas.</p></div>
      <section><h2>Reconocimientos</h2>
        {!recent.length && !milestones.length ? <p className="muted">Cada hábito que apuntes deja aquí su huella, también los que hagas a medias. Nada de esto se pierde ni se gasta. <Link href="/habitos">Ir a Hábitos</Link></p> : <>
          <p>Llevas <strong>{points} puntos</strong>. No se pierden, pase el tiempo que pase.</p>
          {milestones.length > 0 && <ul className="milestones">{milestones.map((reward) => <li key={reward.id}><span className="mark" aria-hidden="true" /><span><strong>{rewardText(reward, snapshot)}</strong><small>{capitalize(relativeDay(reward.day, today))}</small></span></li>)}</ul>}
          <h3>Lo último</h3><ul className="rows">{recent.slice(0, limit).map((reward) => <li key={reward.id}><span>{rewardText(reward, snapshot)}<small>{capitalize(relativeDay(reward.day, today))}</small></span><small>+{reward.points}</small></li>)}</ul>
          {recent.length > limit && <button type="button" className="button quiet more" onClick={() => setLimit(limit + 30)}>Ver más</button>}</>}
      </section>
    </div>
  );
}
