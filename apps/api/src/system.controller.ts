import { Controller, Get, Inject, Param, Res } from "@nestjs/common";
import { eq, sql } from "drizzle-orm";
import type { Response } from "express";
import type { Viewer as V } from "./auth/sessions.js";
import { DB } from "./common/db.module.js";
import { AppError } from "./common/errors.js";
import { UuidPipe, Viewer } from "./common/http.js";
import type { Db } from "./db/index.js";
import { files } from "./db/schema.js";

@Controller()
export class SystemController {
  constructor(@Inject(DB) private db: Db) {}

  @Get("health")
  async health(@Res() res: Response) {
    const ok = await this.db.execute(sql`select 1`).then(() => true, () => false);
    res.status(ok ? 200 : 503).json({ ok });
  }

  @Get("files/:id")
  async file(@Param("id", UuidPipe) id: string, @Viewer() v: V | null, @Res() res: Response) {
    const [f] = await this.db.select().from(files).where(eq(files.id, id));
    // IDs and receipts: admins only, and a 404 so their existence isn't revealed.
    if (!f || (f.visibility !== "public" && v?.role !== "admin")) throw new AppError("notFound");
    res.set({
      "Content-Type": f.mime, "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff",
      "Cache-Control": f.visibility === "public" ? "public, max-age=31536000, immutable" : "private, no-store",
    }).end(f.data);
  }
}
