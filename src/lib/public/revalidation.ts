import { revalidateTag } from "next/cache";
import { PUBLIC_CARS_TAG, PUBLIC_CONTENT_TAG } from "@/lib/public/homepage-content";

export function revalidatePublicHomepage() {
  revalidateTag(PUBLIC_CONTENT_TAG, "max");
  revalidateTag(PUBLIC_CARS_TAG, "max");
}
