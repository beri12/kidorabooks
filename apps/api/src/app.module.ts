import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { ScheduleModule } from "@nestjs/schedule";
import { AdminController } from "./admin/admin.controller.js";
import { AuthController } from "./auth/auth.controller.js";
import { CatalogController } from "./catalog/catalog.controller.js";
import { DbModule } from "./common/db.module.js";
import { AccessGuard, ErrorFilter } from "./common/http.js";
import { Jobs, JobsController } from "./jobs.js";
import { OrdersController } from "./orders/orders.controller.js";
import { PaymentsController } from "./payments/payments.controller.js";
import { SellerController } from "./seller/seller.controller.js";
import { SystemController } from "./system.controller.js";

@Module({ controllers: [AuthController] }) class AuthModule {}
@Module({ controllers: [CatalogController] }) class CatalogModule {}
@Module({ controllers: [OrdersController] }) class OrdersModule {}
@Module({ controllers: [SellerController] }) class SellerModule {}
@Module({ controllers: [AdminController] }) class AdminModule {}
@Module({ controllers: [PaymentsController, JobsController], providers: [Jobs] }) class PaymentsModule {}

@Module({
  imports: [DbModule, ScheduleModule.forRoot(), AuthModule, CatalogModule, OrdersModule, SellerModule, AdminModule, PaymentsModule],
  controllers: [SystemController],
  providers: [{ provide: APP_GUARD, useClass: AccessGuard }, { provide: APP_FILTER, useClass: ErrorFilter }],
})
export class AppModule {}
