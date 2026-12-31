import { Body, Controller, Get, Headers, HttpCode, Inject, Post } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { normalizePhone, type Me } from "@kidora/shared";
import { DB } from "../common/db.module.js";
import { AppError } from "../common/errors.js";
import { ClientIp, text, Valid, Viewer } from "../common/http.js";
import type { Db } from "../db/index.js";
import { users, wishlistItems } from "../db/schema.js";
import { hashPassword, verifyPassword } from "../domain/password.js";
import { rateLimit } from "../domain/rate-limit.js";
import { endSession, startSession, type Viewer as V } from "./sessions.js";

export const phone = z.string("phone").transform((s, ctx) => {
  const n = normalizePhone(s);
  if (n) return n;
  ctx.addIssue({ code: "custom", message: "phone" });
  return z.NEVER;
});
const Login = z.object({ phone, password: z.string().max(200, "credentials") });
const Register = z.object({ name: text(80, 2, "name"), phone, password: z.string("password").min(8, "password").max(200, "password"), locale: z.enum(["am", "en"]).catch("am") });
const NOBODY = "00:" + "00".repeat(64);

@Controller("auth")
export class AuthController {
  constructor(@Inject(DB) private db: Db) {}

  @Post("login") @HttpCode(200)
  async login(@Body(new Valid(Login)) b: z.output<typeof Login>, @ClientIp() ip: string) {
    await rateLimit(this.db, `login:${b.phone}`, 8, 900);
    await rateLimit(this.db, `login-ip:${ip}`, 40, 900);
    const [u] = await this.db.select().from(users).where(eq(users.phone, b.phone));
    // Hash even when nobody has this number, so the timing doesn't tell.
    const ok = await verifyPassword(b.password, u?.passwordHash ?? NOBODY);
    if (!u || !ok) throw new AppError("credentials");
    return startSession(this.db, u.id);
  }

  @Post("register")
  async register(@Body(new Valid(Register)) { password, ...b }: z.output<typeof Register>, @ClientIp() ip: string) {
    await rateLimit(this.db, `register-ip:${ip}`, 20, 3600);
    const [u] = await this.db.insert(users).values({ ...b, passwordHash: await hashPassword(password) }).onConflictDoNothing({ target: users.phone }).returning();
    if (!u) throw new AppError("phoneTaken");
    return startSession(this.db, u.id);
  }

  @Post("logout") @HttpCode(200)
  async logout(@Headers("authorization") auth = "") {
    await endSession(this.db, auth.replace(/^Bearer /, ""));
    return { ok: true };
  }

  @Get("me")
  async me(@Viewer() v: V | null): Promise<{ me: Me | null }> {
    if (!v) return { me: null };
    const saved = await this.db.select({ id: wishlistItems.listingId }).from(wishlistItems).where(eq(wishlistItems.userId, v.id));
    const s = v.seller;
    return { me: { id: v.id, name: v.name, phone: v.phone, role: v.role as Me["role"], seller: s && { id: s.id, slug: s.slug, name: s.name, type: s.type, status: s.status }, saved: saved.map((r) => r.id) } };
  }
}
