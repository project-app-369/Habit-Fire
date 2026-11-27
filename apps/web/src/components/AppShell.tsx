"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Flame, ListTodo, Repeat, ShoppingBag, User } from "lucide-react";

const NAV = [
  { href: "/", label: "Today", icon: Flame },
  { href: "/habits", label: "Habits", icon: Repeat },
  { href: "/tasks", label: "Tasks", icon: ListTodo },
  { href: "/shop", label: "Shop", icon: ShoppingBag },
  { href: "/profile", label: "Profile", icon: User },
];

export function AppShell({ children, title, actions }: { children: ReactNode; title: string; actions?: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 pb-24 pt-6 sm:pb-8">
      <header className="mb-5 flex items-center justify-between gap-3 border-b border-slag pb-4">
        <div className="flex items-center gap-3">
          <div className="pixel-badge flex h-10 w-10 items-center justify-center rounded bg-forge text-ember">
            <Flame className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-wider text-zinc-500">Habit Fire</p>
            <h1 className="text-xl font-bold tracking-tight text-zinc-100">{title}</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">{actions}</div>
      </header>

      <nav className="mb-5 hidden gap-1 sm:flex">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${
                active ? "bg-forge text-ember" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Icon className="h-4 w-4" /> {label}
            </Link>
          );
        })}
      </nav>

      <main className="flex flex-1 flex-col gap-5">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-slag bg-obsidian/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex flex-col items-center gap-0.5 px-2 py-2 text-[11px] ${active ? "text-ember" : "text-zinc-500"}`}
            >
              <Icon className="h-5 w-5" />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
