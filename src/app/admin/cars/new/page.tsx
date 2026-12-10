import Link from "next/link";
import { CarForm } from "@/components/admin/car-form";

export default function NewCarPage() {
  return <div className="mx-auto w-full max-w-4xl space-y-6">
    <div><Link href="/admin/cars" className="text-sm font-medium text-text-muted hover:text-text">← Back to cars</Link><p className="mt-5 text-sm font-medium text-text-muted">Car Management</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Add a car</h1><p className="mt-2 text-text-muted">Enter the car details and upload its main photo.</p></div>
    <CarForm />
  </div>;
}
