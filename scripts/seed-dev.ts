import Database from "better-sqlite3";
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";

if (!process.argv.includes("--dev")) {
  throw new Error("This seed only targets the local development database. Run `pnpm db:seed:dev`.");
}
if (process.env.NODE_ENV === "production") {
  throw new Error("Development seed data must never be applied in production.");
}

const databaseDirectory = resolve(process.cwd(), ".wrangler/state/v3/d1/miniflare-D1DatabaseObject");
const databaseFiles = readdirSync(databaseDirectory).filter((name) => name.endsWith(".sqlite") && name !== "metadata.sqlite");
if (databaseFiles.length !== 1) {
  throw new Error("Expected exactly one local Wrangler D1 database. Apply migrations with `pnpm db:migrate:local` first.");
}

const databasePath = join(databaseDirectory, databaseFiles[0]!);
const database = new Database(databasePath);
database.pragma("foreign_keys = ON");

const carSeeds = [
  {
    id: "d6000000-0000-4000-8000-000000000001", slug: "seed-hyundai-grand-i10",
    name: "Hyundai Grand i10", brand: "Hyundai", model: "Grand i10",
    mainImageUrl: "/seed-assets/cars/compact-hatchback.svg", dailyRate: 1800, mileageKmpl: 18,
    fuelType: "Petrol", transmission: "Manual", seats: 5, ac: true, bodyType: "Hatchback",
    description: "A compact, comfortable hatchback for city trips around Kolkata.",
    features: ["Air conditioning", "Bluetooth audio", "Power steering"], registrationNo: "WB-SAMPLE-01", displayOrder: 1,
  },
  {
    id: "d6000000-0000-4000-8000-000000000002", slug: "seed-honda-amaze",
    name: "Honda Amaze", brand: "Honda", model: "Amaze",
    mainImageUrl: "/seed-assets/cars/sedan.svg", dailyRate: 2400, mileageKmpl: 18,
    fuelType: "Petrol", transmission: "Manual", seats: 5, ac: true, bodyType: "Sedan",
    description: "A spacious sedan suited to family outings and airport transfers.",
    features: ["Air conditioning", "Large boot", "Rear parking sensors"], registrationNo: "WB-SAMPLE-02", displayOrder: 2,
  },
  {
    id: "d6000000-0000-4000-8000-000000000003", slug: "seed-tata-nexon",
    name: "Tata Nexon", brand: "Tata", model: "Nexon",
    mainImageUrl: "/seed-assets/cars/suv.svg", dailyRate: 3200, mileageKmpl: 17,
    fuelType: "Petrol", transmission: "Automatic", seats: 5, ac: true, bodyType: "Compact SUV",
    description: "A versatile compact SUV with extra room for longer journeys.",
    features: ["Automatic transmission", "Air conditioning", "Touchscreen audio"], registrationNo: "WB-SAMPLE-03", displayOrder: 3,
  },
] as const;

const locationSeeds = [
  {
    id: "d7000000-0000-4000-8000-000000000001", name: "Howrah Railway Station",
    address: "Howrah Railway Station, Howrah, West Bengal 711101", lat: 22.5839, lng: 88.3428,
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=Howrah+Railway+Station",
    charge: 0, isFree: true, sortOrder: 1,
  },
  {
    id: "d7000000-0000-4000-8000-000000000002", name: "Netaji Subhas Chandra Bose International Airport",
    address: "Airport Gate 1, Jessore Road, Kolkata, West Bengal 700052", lat: 22.6547, lng: 88.4467,
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=Netaji+Subhas+Chandra+Bose+International+Airport",
    charge: 500, isFree: false, sortOrder: 2,
  },
  {
    id: "d7000000-0000-4000-8000-000000000003", name: "Esplanade",
    address: "Esplanade, Dharmatala, Kolkata, West Bengal 700069", lat: 22.5619, lng: 88.3522,
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=Esplanade+Kolkata",
    charge: 250, isFree: false, sortOrder: 3,
  },
  {
    id: "d7000000-0000-4000-8000-000000000004", name: "Salt Lake Sector V",
    address: "Sector V, Bidhannagar, Kolkata, West Bengal 700091", lat: 22.5726, lng: 88.4331,
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=Salt+Lake+Sector+V+Kolkata",
    charge: 300, isFree: false, sortOrder: 4,
  },
] as const;

const addonSeeds = [
  { id: "d8000000-0000-4000-8000-000000000001", key: "fastag-toll-pass", name: "FASTag Toll Pass", price: 200, description: "A prepaid toll pass for a smoother journey through supported toll plazas.", sortOrder: 1 },
  { id: "d8000000-0000-4000-8000-000000000002", key: "child-safety-seat", name: "Child Safety Seat", price: 150, description: "A child seat for safer, more comfortable family travel.", sortOrder: 2 },
  { id: "d8000000-0000-4000-8000-000000000003", key: "additional-driver-cover", name: "Additional Driver Cover", price: 300, description: "Add cover for one additional approved driver.", sortOrder: 3 },
  { id: "d8000000-0000-4000-8000-000000000004", key: "full-tank-prepaid", name: "Full Tank Prepaid", price: 1000, description: "Prepay for a full tank of fuel before your trip.", sortOrder: 4 },
] as const;

try {
  const requiredTables = new Set(database.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('cars', 'locations', 'addons')",
  ).pluck().all() as string[]);
  if (!requiredTables.has("cars") || !requiredTables.has("locations") || !requiredTables.has("addons")) {
    throw new Error("Local D1 migrations are missing. Run `pnpm db:migrate:local` before seeding.");
  }

  const insertCar = database.prepare(`
    INSERT OR IGNORE INTO cars (
      id, slug, name, brand, model, main_image_url, daily_rate, mileage_kmpl,
      fuel_type, transmission, seats, ac, body_type, description, features_json,
      registration_no, display_order, is_active, is_archived
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
  `);
  const insertLocation = database.prepare(`
    INSERT OR IGNORE INTO locations (
      id, name, address, lat, lng, maps_url, charge, is_free, image_url, is_active, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, ?)
  `);
  const insertAddon = database.prepare(`
    INSERT OR IGNORE INTO addons (id, key, name, price, description, is_enabled, sort_order)
    VALUES (?, ?, ?, ?, ?, 1, ?)
  `);

  let insertedCars = 0;
  let insertedLocations = 0;
  let insertedAddons = 0;
  const seed = database.transaction(() => {
    for (const car of carSeeds) {
      insertedCars += insertCar.run(
        car.id, car.slug, car.name, car.brand, car.model, car.mainImageUrl, car.dailyRate,
        car.mileageKmpl, car.fuelType, car.transmission, car.seats, Number(car.ac), car.bodyType,
        car.description, JSON.stringify(car.features), car.registrationNo, car.displayOrder,
      ).changes;
    }
    for (const location of locationSeeds) {
      insertedLocations += insertLocation.run(
        location.id, location.name, location.address, location.lat, location.lng,
        location.mapsUrl, location.charge, Number(location.isFree), location.sortOrder,
      ).changes;
    }
    for (const addon of addonSeeds) {
      insertedAddons += insertAddon.run(
        addon.id, addon.key, addon.name, addon.price, addon.description, addon.sortOrder,
      ).changes;
    }
  });
  seed();
  process.stdout.write(`Local development seed complete: ${insertedCars} cars, ${insertedLocations} locations, and ${insertedAddons} add-ons added. Existing sample rows were left unchanged.\n`);
} finally {
  database.close();
}
