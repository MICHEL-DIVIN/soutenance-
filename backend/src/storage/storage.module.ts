import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import type { EnvVariables } from "../config/env.validation.js";
import { LocalDiskStorageProvider } from "./local-disk.provider.js";
import { SupabaseStorageProvider } from "./supabase-storage.provider.js";
import { CloudinaryStorageProvider } from "./cloudinary-storage.provider.js";
import { StockageAvecRepli } from "./stockage-avec-repli.js";
import { STORAGE_PROVIDER, type StorageProvider } from "./storage-provider.interface.js";

@Module({
  imports: [ConfigModule],
  providers: [
    LocalDiskStorageProvider,
    SupabaseStorageProvider,
    CloudinaryStorageProvider,
    {
      provide: STORAGE_PROVIDER,
      // Cloudinary d'abord (avec repli en lecture sur Supabase pour les fichiers déjà envoyés), sinon Supabase,
      // sinon le disque local - développement et tests uniquement.
      useFactory: (
        config: ConfigService<EnvVariables, true>,
        cloudinary: CloudinaryStorageProvider,
        supabase: SupabaseStorageProvider,
        disque: LocalDiskStorageProvider,
      ): StorageProvider => {
        const aSupabase = Boolean(config.get("SUPABASE_URL", { infer: true }));
        if (config.get("CLOUDINARY_CLOUD_NAME", { infer: true })) return aSupabase ? new StockageAvecRepli(cloudinary, supabase) : cloudinary;
        return aSupabase ? supabase : disque;
      },
      inject: [ConfigService, CloudinaryStorageProvider, SupabaseStorageProvider, LocalDiskStorageProvider],
    },
  ],
  exports: [STORAGE_PROVIDER],
})
export class StorageModule {}
