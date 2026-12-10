import { redirect } from "next/navigation";

/** The admin dashboard is planned for a later phase; open the completed fleet tools for now. */
export default function AdminHomePage() {
  redirect("/admin/cars");
}
