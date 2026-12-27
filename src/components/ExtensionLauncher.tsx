import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Blocks, X } from 'lucide-react';
import { useStoreExtensions } from '../lib/extensions';

const SIZE = 52;
const clamp = (value: number, max: number) => Math.max(8, Math.min(value, max - SIZE - 8));

export function ExtensionLauncher({ storeId, storeName }: { storeId: string; storeName: string }) {
  const { items } = useStoreExtensions(storeId);
  const active = items.filter((item) => item.active);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ x: window.innerWidth - 76, y: window.innerHeight - 170 });
  const drag = useRef({ x: 0, y: 0, startX: 0, startY: 0, moved: false });
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const resize = () => setPosition((p) => ({ x: clamp(p.x, window.innerWidth), y: clamp(p.y, window.innerHeight) }));
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', close);
    window.addEventListener('pointerdown', outside);
    return () => { window.removeEventListener('resize', resize); window.removeEventListener('keydown', close); window.removeEventListener('pointerdown', outside); };
  }, []);
  if (!active.length) return null;
  const panelWidth = Math.min(300, window.innerWidth - 16);
  return <div ref={root} className="extension-launcher" style={{ left: position.x, top: position.y }}>
    {open && <section id="active-store-extensions" aria-label={`Extensions actives · ${storeName}`} className="extension-launcher-panel" style={{
      width: panelWidth,
      left: Math.max(8, Math.min(position.x, window.innerWidth - panelWidth - 8)) - position.x,
      ...(position.y > window.innerHeight / 2 ? { bottom: SIZE + 10, maxHeight: position.y - 18 } : { top: SIZE + 10, maxHeight: window.innerHeight - position.y - SIZE - 26 }),
    }}>
      <header><div><strong>Extensions actives</strong><small>{storeName}</small></div><button className="icon-btn" aria-label="Fermer les extensions" onClick={() => setOpen(false)}><X size={16} /></button></header>
      {active.map((item) => <Link key={item.key} to={`/app/store/${storeId}/extensions/${item.key}`} onClick={() => setOpen(false)}><Blocks size={18} /><span>{item.name}{item.state === 'setup' && <small>À configurer</small>}</span></Link>)}
    </section>}
    <button className="extension-launcher-button" aria-label="Extensions actives — déplacer avec les flèches" aria-expanded={open} aria-controls="active-store-extensions" title="Cliquez pour ouvrir · Glissez pour déplacer"
      onPointerDown={(event) => { if (event.button !== 0) return; event.currentTarget.setPointerCapture(event.pointerId); drag.current = { x: event.clientX, y: event.clientY, startX: position.x, startY: position.y, moved: false }; }}
      onPointerMove={(event) => { if (!event.currentTarget.hasPointerCapture(event.pointerId)) return; const d = drag.current; const dx = event.clientX - d.x; const dy = event.clientY - d.y; if (Math.hypot(dx, dy) > 5) d.moved = true; if (d.moved) setPosition({ x: clamp(d.startX + dx, window.innerWidth), y: clamp(d.startY + dy, window.innerHeight) }); }}
      onClick={() => { if (!drag.current.moved) setOpen(!open); drag.current.moved = false; }}
      onKeyDown={(event) => { const deltas: Record<string, [number, number]> = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }; const delta = deltas[event.key]; if (delta) { event.preventDefault(); setPosition((p) => ({ x: clamp(p.x + delta[0], window.innerWidth), y: clamp(p.y + delta[1], window.innerHeight) })); } else drag.current.moved = false; }}>
      <Blocks size={23} /><span>{active.length}</span>
    </button>
  </div>;
}
