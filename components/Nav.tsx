'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import Icon from './Icon';

type Item = { href: string; label: string; icon: string };
export default function Nav({ groups }: { groups: { title: string; items: Item[] }[] }) {
  const path = usePathname();
  // close the phone menu after navigating
  useEffect(() => { const c = document.getElementById('navt') as HTMLInputElement | null; if (c) c.checked = false; }, [path]);
  return (
    <>
      {groups.map((g) => (
        <nav className="navg" key={g.title} aria-label={g.title}>
          <h2>{g.title}</h2>
          {g.items.map((it) => (
            <Link key={it.href} href={it.href} aria-current={path === it.href ? 'page' : undefined}><Icon n={it.icon} size={20} /><span>{it.label}</span></Link>
          ))}
        </nav>
      ))}
    </>
  );
}

/** Phones and tablets: the four main pages at the thumb, everything else under "More". */
export function TabBar({ items, more }: { items: Item[]; more: string }) {
  const path = usePathname();
  const on = items.some((i) => i.href === path);
  return (
    <nav className="tabbar" aria-label={more}>
      {items.map((it) => <Link key={it.href} href={it.href} aria-current={path === it.href ? 'page' : undefined}><Icon n={it.icon} size={24} /><span>{it.label}</span></Link>)}
      <label htmlFor="navt" className={on ? '' : 'on'}><Icon n="more" size={24} /><span>{more}</span></label>
    </nav>
  );
}
