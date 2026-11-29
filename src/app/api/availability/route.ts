import { NextResponse } from "next/server";
import { openSlots } from "@/lib/data";
import { TZ } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const slots = await openSlots();
    return NextResponse.json(
      { timeZone: TZ, slots },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Availability is temporarily unavailable." }, { status: 503 });
  }
}
