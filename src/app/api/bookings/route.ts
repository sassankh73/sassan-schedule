import { NextResponse } from "next/server";
import { bookingSchema } from "@/lib/validation";
import { bookSlot } from "@/lib/data";
import { clientIp, rateLimit } from "@/lib/auth";
import { sendBookingEmails } from "@/lib/email";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = bookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Please check the form." },
      { status: 400 }
    );
  }
  const data = parsed.data;
  if (data.website) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  try {
    const ip = await clientIp();
    if (!(await rateLimit("book", ip, 20, 60))) {
      return NextResponse.json(
        { error: "Too many booking attempts. Please try again later." },
        { status: 429 }
      );
    }
    const result = await bookSlot(data);
    if (!result.ok) {
      return NextResponse.json(
        {
          error:
            result.reason === "taken"
              ? "Sorry — this time was just booked by someone else. Please choose another time."
              : "This time is no longer available. Please choose another time.",
          code: result.reason,
        },
        { status: 409 }
      );
    }
    await sendBookingEmails(result.booking);
    return NextResponse.json({ ref: result.booking.ref }, { status: 201 });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
