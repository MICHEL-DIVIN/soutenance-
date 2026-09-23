import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { SeanceEntity } from "../planification/entities/seance.entity.js";
import { PointageModule } from "../pointage/pointage.module.js";
import { SmsModule } from "../auth/services/sms/sms.module.js";
import { SchedulerService } from "./scheduler.service.js";

@Module({
  imports: [PointageModule, SmsModule, TypeOrmModule.forFeature([SeanceEntity])],
  providers: [SchedulerService],
})
export class SchedulerModule {}
