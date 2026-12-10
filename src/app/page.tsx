import Link from "next/link";
import { ArrowRight, ArrowUpRight, CarFront, Check, Circle, Images, LayoutDashboard, ShieldCheck } from "lucide-react";

const delivered = [
  {
    number: "01",
    icon: ShieldCheck,
    title: "Secure admin access",
    description: "Email and password sign-in, TOTP verification, recovery codes, rate limits, and server-side admin checks.",
    status: "Implemented",
  },
  {
    number: "02",
    icon: LayoutDashboard,
    title: "Responsive admin workspace",
    description: "A mobile drawer, collapsible desktop sidebar, all 11 management sections, and logout.",
    status: "Implemented",
  },
  {
    number: "03",
    icon: CarFront,
    title: "Car management",
    description: "Search and filter cars, add a car, edit its details and price, and switch active status.",
    status: "Implemented",
  },
  {
    number: "04",
    icon: Images,
    title: "Image uploads",
    description: "Admin-authorized Vercel Blob uploads with image compression and type and size validation.",
    status: "Implemented",
  },
];

const nextTasks = [
  "Archive cars safely when bookings reference them",
  "Add and manage Kolkata pickup locations",
  "Seed development with sample cars and locations",
];

export default function Home() {
  return (
    <main className="min-h-screen bg-bg text-text">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-5 sm:px-6 lg:px-8">
        <Link href="/" className="flex min-h-11 items-center gap-3" aria-label="Kolkata Car Rental home">
          <span className="flex size-10 items-center justify-center rounded-xl bg-btn text-btn-text"><CarFront size={22} aria-hidden="true" /></span>
          <span><span className="block text-sm font-bold sm:text-base">Kolkata Car Rental</span><span className="block text-xs text-text-muted">Owner workspace preview</span></span>
        </Link>
        <Link href="/admin/login" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold hover:bg-bg-alt sm:px-4">
          Admin sign in <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </header>

      <section className="mx-auto w-full max-w-7xl px-4 pb-10 pt-5 sm:px-6 sm:pb-14 lg:px-8 lg:pt-10">
        <div className="overflow-hidden rounded-[2rem] bg-btn px-5 py-8 text-btn-text sm:px-9 sm:py-12 lg:px-14 lg:py-16">
          <div className="max-w-3xl">
            <p className="inline-flex min-h-9 items-center gap-2 rounded-full border border-btn-text/25 px-3 text-xs font-semibold uppercase tracking-[0.12em] text-btn-text/80">
              <span className="size-2 rounded-full bg-accent" /> Project progress · Part 2 in progress
            </p>
            <h1 className="mt-6 text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">A secure foundation for your Kolkata car rental.</h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-btn-text/75 sm:text-lg">
              Here’s what is ready to review so far: the admin foundation, car-management workflow, and protected image uploads. The customer booking experience comes in a later phase.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/admin/login" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-bg px-5 text-sm font-bold text-text hover:opacity-90">Open admin sign in <ArrowRight size={17} aria-hidden="true" /></Link>
              <a href="#completed" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-btn-text/30 px-5 text-sm font-semibold hover:bg-btn-text/10">Review completed work</a>
            </div>
          </div>
          <div className="mt-10 grid gap-3 border-t border-btn-text/20 pt-6 sm:grid-cols-3 sm:gap-6">
            <div><p className="text-3xl font-bold">28</p><p className="mt-1 text-sm text-btn-text/70">tracker tasks completed</p></div>
            <div><p className="text-3xl font-bold">11</p><p className="mt-1 text-sm text-btn-text/70">admin sections in the shell</p></div>
            <div><p className="text-3xl font-bold">5 / 9</p><p className="mt-1 text-sm text-btn-text/70">Part 2 tasks complete</p></div>
          </div>
        </div>
      </section>

      <section id="completed" className="mx-auto w-full max-w-7xl scroll-mt-6 px-4 pb-12 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div><p className="text-sm font-semibold uppercase tracking-[0.12em] text-accent">Ready to inspect</p><h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">What’s implemented</h2></div>
          <p className="max-w-lg text-sm leading-6 text-text-muted">The admin routes require an authenticated owner or developer account. Data-backed workflows depend on valid production database and Blob settings.</p>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {delivered.map(({ number, icon: Icon, title, description, status }) => (
            <article key={number} className="flex min-h-64 flex-col rounded-2xl border border-border bg-bg p-5 sm:p-6">
              <div className="flex items-center justify-between"><span className="flex size-11 items-center justify-center rounded-xl bg-bg-alt"><Icon size={21} aria-hidden="true" /></span><span className="text-xs font-semibold text-text-muted">{number}</span></div>
              <h3 className="mt-5 text-lg font-bold">{title}</h3>
              <p className="mt-2 flex-1 text-sm leading-6 text-text-muted">{description}</p>
              <p className="mt-5 inline-flex items-center gap-2 text-xs font-semibold"><Check size={16} className="text-accent" aria-hidden="true" />{status}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 pb-14 sm:px-6 lg:px-8">
        <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <article className="rounded-2xl border border-border bg-bg-alt p-5 sm:p-7">
            <p className="text-sm font-semibold uppercase tracking-[0.12em] text-text-muted">Next in Part 2</p>
            <h2 className="mt-2 text-2xl font-bold">Finishing the operations setup</h2>
            <ul className="mt-5 space-y-3">{nextTasks.map((task) => <li key={task} className="flex items-start gap-3 text-sm leading-6"><Circle size={17} className="mt-1 shrink-0 text-border" aria-hidden="true" />{task}</li>)}</ul>
          </article>
          <aside className="rounded-2xl border border-border bg-bg p-5 sm:p-7">
            <p className="text-sm font-semibold uppercase tracking-[0.12em] text-accent">Deployment status</p>
            <h2 className="mt-2 text-2xl font-bold">Production preview is live</h2>
            <p className="mt-3 text-sm leading-6 text-text-muted">Vercel Speed Insights is included. Visit this page after deployment to start collecting performance events. The booking website and customer-facing car catalogue have not been built yet.</p>
            <p className="mt-5 rounded-xl border border-border bg-bg-alt p-3 text-xs leading-5 text-text-muted">Admin sign-in and uploads depend on the production auth, D1 and Blob settings in Vercel. No local secrets are shown on this page.</p>
          </aside>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-4 py-6 text-xs text-text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>Kolkata Car Rental · Project preview</p><p>Built mobile-first · Admin features require sign-in</p>
        </div>
      </footer>
    </main>
  );
}
