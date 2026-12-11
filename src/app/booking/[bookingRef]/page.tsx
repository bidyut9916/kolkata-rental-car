import type { Metadata } from "next";
import { BookingSuccessPage } from "@/components/public/booking-success-page";

type BookingPageProps = {
  params: Promise<{ bookingRef: string }>;
};

export const metadata: Metadata = {
  title: "Booking confirmation | Kolkata Car Rental",
  robots: { index: false, follow: false },
};

export default async function BookingPage({ params }: BookingPageProps) {
  const { bookingRef } = await params;
  return <BookingSuccessPage bookingRef={bookingRef} />;
}
