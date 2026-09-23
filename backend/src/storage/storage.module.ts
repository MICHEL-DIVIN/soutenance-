import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import type { EnvVariables } from "../config/env.validation.js";
import { LocalDiskStorageProvider } from "./local-disk.provider.js";
import { SupabaseStorageProvider } from "./supabase-storage.provider.js";
import { STORAGE_PROVIDER, type StorageProvider } from "./storage-provider.interface.js";

@Module({
  imports: [ConfigModule],
  providers: [
    LocalDiskStorageProvider,
    SupabaseStorageProvider,
    {
      provide: STORAGE_PROVIDER,
      useFactory: (config: ConfigService<EnvVariables, true>, supabase: SupabaseStorageProvider, disque: LocalDiskStorageProvider): StorageProvider =>
        config.get("SUPABASE_URL", { infer: true }) ? supabase : disque,
      inject: [ConfigService, SupabaseStorageProvider, LocalDiskStorageProvider],
    },
  ],
  exports: [STORAGE_PROVIDER],
})
export class StorageModule {}
