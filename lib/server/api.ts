import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { readSession, type SessionUser } from "@/lib/auth/session";

/** An error with a message that is safe to show to the user. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Wraps a route handler: requires a verified, allow-listed session and turns
 * ApiError into a JSON error response. Unexpected errors are logged and returned as 500.
 */
export function withUser<Ctx>(handler: (request: Request, user: SessionUser, ctx: Ctx) => Promise<Response>) {
  return async (request: Request, ctx: Ctx): Promise<Response> => {
    const session = await readSession();
    if (session.status === "signed_out") return errorJson(401, "Vui lòng đăng nhập lại.");
    if (session.status === "not_allowed") return errorJson(403, "Tài khoản của bạn không có trong danh sách được phép.");
    return handleErrors(() => handler(request, session.user, ctx));
  };
}

export async function handleErrors(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ApiError) return errorJson(err.status, err.message);
    console.error(err);
    return errorJson(500, "Đã có lỗi xảy ra. Vui lòng thử lại.");
  }
}

/** Deleting videos and posts is for super admins only; the UI hides the buttons, this enforces it. */
export function assertSuperAdmin(user: SessionUser): void {
  if (!user.isSuperAdmin) throw new ApiError(403, "Chỉ super admin mới được xoá.");
}

export const errorJson = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function parseJson<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  const body: unknown = await request.json().catch(() => undefined);
  const result = schema.safeParse(body);
  if (!result.success) throw new ApiError(400, result.error.issues.map((i) => i.message).join(". "));
  return result.data;
}
