"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Ban, BookOpen, CarFront, ChevronLeft, ChevronRight, ClipboardList, LayoutDashboard, Mail, MapPin, Menu, Package, Settings2, ShieldCheck, Tags, Users, X } from "lucide-react";
import { logoutAdmin } from "@/app/admin/actions";

const sections = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Booking Management", href: "/admin/bookings", icon: ClipboardList },
  { label: "Customer Management", href: "/admin/customers", icon: Users },
  { label: "Car Management", href: "/admin/cars", icon: CarFront },
  { label: "Pickup Location Management", href: "/admin/locations", icon: MapPin },
  { label: "Stop All Bookings", href: "/admin/stop-bookings", icon: Ban },
  { label: "Pricing, Add-ons & Terms", href: "/admin/pricing", icon: Tags },
  { label: "Website Content Management", href: "/admin/content/reviews", icon: BookOpen },
  { label: "Email Management", href: "/admin/email", icon: Mail },
  { label: "Storage Management", href: "/admin/storage", icon: Package },
  { label: "No-Service Management", href: "/admin/no-service", icon: Settings2 },
  { label: "Admin Security", href: "/admin/security", icon: ShieldCheck },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  function navItems(onNavigate?: () => void) {
    return sections.map(({ label, href, icon: Icon }) => {
      const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
      return <Link key={href} href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
        title={collapsed ? label : undefined}
        className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors hover:bg-bg-alt focus-visible:outline-accent ${active ? "bg-bg-alt text-accent" : "text-text"}`}>
        <Icon aria-hidden="true" size={19} className="shrink-0" />
        <span className={collapsed ? "lg:sr-only" : ""}>{label}</span>
      </Link>;
    });
  }

  return <div className="min-h-screen bg-bg-alt text-text lg:flex">
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-bg px-4 lg:hidden">
      <Link href="/admin" className="font-semibold">Car Rental Admin</Link>
      <button type="button" aria-label="Open navigation menu" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)} className="flex size-11 items-center justify-center rounded-lg hover:bg-bg-alt"><Menu /></button>
    </header>
    {drawerOpen && <button aria-label="Close navigation menu" className="fixed inset-0 z-40 bg-text/40 lg:hidden" onClick={() => setDrawerOpen(false)} />}
    <aside className={`fixed inset-y-0 left-0 z-50 flex w-[min(20rem,88vw)] flex-col border-r border-border bg-bg p-4 transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${drawerOpen ? "translate-x-0" : "-translate-x-full"} ${collapsed ? "lg:w-20" : "lg:w-72"}`}>
      <div className="flex min-h-16 items-center justify-between gap-2 border-b border-border px-2 pb-4">
        <div className={collapsed ? "lg:sr-only" : ""}><p className="font-bold">Car Rental Admin</p><p className="text-xs text-text-muted">Management Panel · Secure</p></div>
        <button type="button" aria-label="Close navigation menu" onClick={() => setDrawerOpen(false)} className="flex size-11 items-center justify-center rounded-lg hover:bg-bg-alt lg:hidden"><X /></button>
        <button type="button" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)} className="hidden size-11 items-center justify-center rounded-lg hover:bg-bg-alt lg:flex">{collapsed ? <ChevronRight /> : <ChevronLeft />}</button>
      </div>
      <nav aria-label="Admin sections" className="mt-4 flex-1 space-y-1 overflow-y-auto">{navItems(() => setDrawerOpen(false))}</nav>
      <form action={logoutAdmin} className="border-t border-border pt-3"><button type="submit" className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium hover:bg-bg-alt"><X size={19} aria-hidden="true" /><span className={collapsed ? "lg:sr-only" : ""}>Log out</span></button></form>
    </aside>
    <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
  </div>;
}
