import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { CarEditForm } from "@/components/admin/car-edit-form";
import { db } from "@/lib/db/client";
import { carImages, cars } from "@/lib/db/app-schema";

export default async function EditCarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [car] = await db.select().from(cars).where(eq(cars.id, id)).limit(1);
  if (!car) notFound();
  const images = await db.select({ url: carImages.url }).from(carImages).where(eq(carImages.carId, id)).orderBy(carImages.sortOrder);

  return <div className="mx-auto w-full max-w-4xl space-y-6">
    <div><p className="text-sm font-medium text-text-muted">Car Management</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Edit {car.name}</h1><p className="mt-2 text-text-muted">Update car details, images, price or status.</p></div>
    <CarEditForm car={{
      id: car.id, name: car.name, brand: car.brand, model: car.model, mainImageUrl: car.mainImageUrl,
      dailyRate: car.dailyRate, mileageKmpl: car.mileageKmpl, fuelType: car.fuelType,
      transmission: car.transmission, seats: car.seats, ac: car.ac, bodyType: car.bodyType,
      description: car.description, features: car.featuresJson, registrationNo: car.registrationNo,
      displayOrder: car.displayOrder, isActive: car.isActive, isArchived: car.isArchived, images,
    }} />
  </div>;
}
