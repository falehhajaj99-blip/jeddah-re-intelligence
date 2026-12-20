'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

type Item = { href: string; label: string; tag: string };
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
            <Link key={it.href} href={it.href} aria-current={path === it.href ? 'page' : undefined}>
              <span>{it.label}</span><span className="tag">{it.tag}</span>
            </Link>
          ))}
        </nav>
      ))}
    </>
  );
}
