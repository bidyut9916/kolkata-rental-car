import { updateTag } from "next/cache";
import { PUBLIC_CARS_TAG, PUBLIC_CONTENT_TAG } from "@/lib/public/homepage-content";

export function revalidatePublicHomepage() {
  updateTag(PUBLIC_CONTENT_TAG);
  updateTag(PUBLIC_CARS_TAG);
}
