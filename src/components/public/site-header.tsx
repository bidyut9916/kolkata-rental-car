"use client";

import Link from "next/link";
import { useState } from "react";
import { CarFront, Menu, X } from "lucide-react";

const links = [
  { label: "Cars", href: "/#cars" },
  { label: "How it works", href: "/#how-it-works" },
  { label: "Locations", href: "/#locations" },
  { label: "Reviews", href: "/#reviews" },
  { label: "Spots", href: "/#spots" },
];

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <header className="relative z-20 border-b border-border bg-bg">
      <div className="mx-auto flex min-h-18 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" onClick={closeMenu} className="flex min-h-11 shrink-0 items-center gap-2.5" aria-label="Kolkata Car Rental home">
          <span className="flex size-10 items-center justify-center rounded-xl bg-btn text-btn-text"><CarFront size={22} aria-hidden="true" /></span>
          <span className="text-sm font-bold leading-tight sm:text-base">Kolkata Car Rental</span>
        </Link>

        <nav aria-label="Main navigation" className="hidden items-center gap-5 lg:flex xl:gap-7">
          {links.map((link) => <Link key={link.href} href={link.href} className="flex min-h-11 items-center text-sm font-medium text-text-muted transition-colors hover:text-text">{link.label}</Link>)}
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/#contact" className="hidden min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold transition-colors hover:bg-bg-alt sm:inline-flex">Call</Link>
          <button type="button" className="flex size-11 items-center justify-center rounded-xl border border-border transition-colors hover:bg-bg-alt lg:hidden" aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"} aria-expanded={menuOpen} aria-controls="mobile-site-navigation" onClick={() => setMenuOpen((open) => !open)}>
            {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {menuOpen && <nav id="mobile-site-navigation" aria-label="Mobile navigation" className="absolute inset-x-0 top-full border-b border-border bg-bg px-4 pb-4 pt-2 shadow-lg sm:px-6 lg:hidden">
        <div className="mx-auto flex w-full max-w-7xl flex-col">
          {links.map((link) => <Link key={link.href} href={link.href} onClick={closeMenu} className="flex min-h-12 items-center border-b border-border text-base font-medium last:border-b-0">{link.label}</Link>)}
          <Link href="/#contact" onClick={closeMenu} className="mt-3 flex min-h-12 items-center justify-center rounded-xl bg-btn px-4 text-sm font-semibold text-btn-text">Call</Link>
        </div>
      </nav>}
    </header>
  );
}
