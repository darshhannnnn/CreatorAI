import Link from 'next/link';

export default function PublishingNav({ active }) {
  const linkClass = (name) => `rounded-lg px-3 py-2 text-sm font-medium transition ${
    active === name
      ? 'bg-brand-500 text-slate-950'
      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
  }`;

  return (
    <nav className="inline-flex rounded-xl border border-slate-700 bg-slate-900 p-1" aria-label="Publishing Center">
      <Link href="/publishing" className={linkClass('posts')}>Posts</Link>
      <Link href="/publishing/calendar" className={linkClass('calendar')}>Calendar</Link>
      <Link href="/publishing/approvals" className={linkClass('approvals')}>Approvals</Link>
    </nav>
  );
}
