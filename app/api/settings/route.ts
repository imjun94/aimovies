import { NextResponse } from "next/server";
import { parseJson, withUser } from "@/lib/server/api";
import { getSettings, updateSettings } from "@/lib/server/settings";
import { updateSettingsSchema } from "@/lib/schemas";

export const GET = withUser(async () => NextResponse.json(await getSettings()));

export const PATCH = withUser(async (request, user) => NextResponse.json(await updateSettings(user, await parseJson(request, updateSettingsSchema))));
