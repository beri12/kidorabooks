import {
  applyDecorators, Catch, createParamDecorator, HttpException, Inject, Injectable, Logger, SetMetadata, UseInterceptors,
  type ArgumentsHost, type CanActivate, type ExceptionFilter, type ExecutionContext, type PipeTransform,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { FileInterceptor } from "@nestjs/platform-express";
import { timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import { z } from "zod";
import { parseMoney } from "@kidora/shared";
import type { Db } from "../db/index.js";
import { MAX_IMAGE } from "../domain/files.js";
import { findViewer, type Viewer as V } from "../auth/sessions.js";
import { DB } from "./db.module.js";
import { AppError } from "./errors.js";
import { internalKey } from "./internal-key.js";

/** What a service returns for a contract type: the same shape, with real dates that JSON turns into strings. */
export type Out<T> = T extends readonly (infer U)[] ? Out<U>[]
  : T extends object ? { [K in keyof T]: K extends "createdAt" | "expiresAt" ? Date | Exclude<T[K], string> : Out<T[K]> } : T;

// ---------------------------------------------------------------- who is asking
type Req = Request & { viewer: V | null };
export type Level = "user" | "seller" | "admin";
const ACCESS = "access";
/** Routes without this are public. */
export const Access = (level: Level) => SetMetadata(ACCESS, level);
export const Viewer = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<Req>().viewer);

function sessionToken(req: Request) {
  const bearer = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (bearer) return bearer;
  // Browsers attach cookies to requests other sites start, so a cookie may read but never change anything.
  if (req.method !== "GET") return null;
  return req.headers.cookie?.match(/(?:^|;\s*)kb_session=([^;]+)/)?.[1] ?? null;
}

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(@Inject(DB) private db: Db, @Inject(Reflector) private reflector: Reflector) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<Req>();
    const token = sessionToken(req);
    const v = (req.viewer = token ? await findViewer(this.db, token) : null);
    const level = this.reflector.getAllAndOverride<Level | undefined>(ACCESS, [ctx.getHandler(), ctx.getClass()]);
    if (!level) return true;
    if (!v) throw new AppError("signIn");
    if (level === "admin" && v.role !== "admin") throw new AppError("notAllowed");
    if (level === "seller" && v.seller?.status !== "approved") throw new AppError("sellerNotApproved");
    return true;
  }
}

/** Only the website may say who the real visitor is; anyone else is counted by their own address. */
export function clientIp(req: Request) {
  const claimed = req.get("x-client-ip"), key = internalKey();
  if (!claimed) return req.ip ?? "unknown";
  if (!key) return process.env.NODE_ENV === "production" ? (req.ip ?? "unknown") : claimed;
  const a = Buffer.from(req.get("x-internal-key") ?? ""), b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b) ? claimed : (req.ip ?? "unknown");
}
export const ClientIp = createParamDecorator((_: unknown, ctx: ExecutionContext) => clientIp(ctx.switchToHttp().getRequest()));
export const OrderToken = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<Request>().get("x-order-token") ?? "");

// ---------------------------------------------------------------- input
/** Schema messages are error codes from the `errors` dictionary. zod's own English messages become "required". */
export class Valid<S extends z.ZodType> implements PipeTransform<unknown, z.output<S>> {
  constructor(private schema: S) {}
  transform(value: unknown) {
    const r = this.schema.safeParse(value ?? {});
    if (r.success) return r.data;
    const code = r.error.issues[0]?.message ?? "";
    throw new AppError(/^[a-z]+(?:[A-Z][a-z]+)*$/.test(code) ? code : "required");
  }
}
export const UuidPipe = new Valid(z.uuid("notFound"));

/** Form fields arrive as strings, and an empty box may be left out entirely. */
export const text = (max: number, min = 0, code = "required") =>
  z.string().default("").transform((s) => s.trim().slice(0, max)).refine((s) => s.length >= min, code);
export const optionalText = (max: number) => text(max).transform((s) => s || null);
export const money = (code = "price", lowest = 1) => text(20).transform((s, ctx) => {
  const n = parseMoney(s);
  if (n !== null && n >= lowest) return n;
  ctx.addIssue({ code: "custom", message: code });
  return z.NEVER;
});
export const whole = (lo: number, hi: number, code = "required") => text(10).refine((s) => /^\d+$/.test(s) && Number(s) >= lo && Number(s) <= hi, code).transform(Number);
export const optionalWhole = (lo: number, hi: number) => text(10).refine((s) => !s || (/^\d+$/.test(s) && Number(s) >= lo && Number(s) <= hi), "required").transform((s) => (s ? Number(s) : null));

export type Upload = Express.Multer.File | undefined;
/** One image, kept in memory only as long as the request. Runs after the access check. */
export const ImageUpload = (field: string) => applyDecorators(UseInterceptors(FileInterceptor(field, { limits: { fileSize: MAX_IMAGE, files: 1, fields: 40, fieldSize: 20_000 } })));

// ---------------------------------------------------------------- failures
const STATUS: Record<string, number> = { signIn: 401, credentials: 401, notAllowed: 403, sellerNotApproved: 403, reviewNotAllowed: 403, notFound: 404, orderNotFound: 404, rateLimited: 429, gateway: 502 };

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private log = new Logger("Api");
  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (e instanceof AppError) return void res.status(STATUS[e.code] ?? 400).json({ error: e.code });
    if (e instanceof HttpException) {
      const status = e.getStatus();
      return void res.status(status).json({ error: status === 413 ? "fileTooLarge" : status === 404 ? "notFound" : "generic" });
    }
    // body-parser's own errors carry a status
    const status = (e as { status?: unknown } | null)?.status;
    if (typeof status === "number" && status >= 400 && status < 500) return void res.status(status).json({ error: "generic" });
    this.log.error(e instanceof Error ? (e.stack ?? e.message) : e);
    res.status(500).json({ error: "generic" });
  }
}
