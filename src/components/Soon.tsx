export function Soon({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="page soon"><span className="tag">Próximamente</span><h1>{title}</h1>{children}</div>;
}
