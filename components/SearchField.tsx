'use client';
import Icon from './Icon';

/** The large search field on the home page: opens the same quick search as the menu button and Ctrl K. */
export default function SearchField({ label }: { label: string }) {
  return <button type="button" className="searchf" onClick={() => window.dispatchEvent(new Event('open-search'))}><Icon n="search" size={20} /><span>{label}</span></button>;
}
