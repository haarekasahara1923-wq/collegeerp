import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { db } from "@/db";
import { draftRegistrations } from "@/db/schema";

const instituteDraftSchema = z.object({
  name: z.string().min(2).max(200),
  shortName: z.string().min(2).max(32),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  pincode: z.string().min(4).max(12).optional().default(""),
  affiliationNumber: z.string().max(80).optional().default(""),
  aisheCode: z.string().max(40).optional().default(""),
});

const step1Schema = z.object({
  tenantType: z.enum(["UNIVERSITY", "COLLEGE_GROUP"]),
  organisationName: z.string().min(3).max(200),
  affiliatingUniversityName: z.string().max(200).optional().default(""),
  affiliationCode: z.string().max(80).optional().default(""),
  officialEmail: z.string().email(),
  officialPhone: z.string().regex(/^[6-9]\d{9}$/, "Valid 10-digit Indian mobile required"),
  gstin: z.string().max(20).optional().default(""),
  pan: z.string().max(20).optional().default(""),
  adminFullName: z.string().min(2).max(160),
  adminDesignation: z.string().min(2).max(100),
  adminMobile: z.string().regex(/^[6-9]\d{9}$/, "Valid 10-digit Indian mobile required"),
  adminEmail: z.string().email().optional().or(z.literal("")),
  institutes: z.array(instituteDraftSchema).min(1).max(25),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = step1Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const token = crypto.randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await db.insert(draftRegistrations).values({
    token,
    payload: parsed.data as unknown as Record<string, unknown>,
    expiresAt,
  });

  return NextResponse.json({
    draftToken: token,
    expiresAt: expiresAt.toISOString(),
  });
}
