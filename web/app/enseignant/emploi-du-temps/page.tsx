"use client";

import { useRouter } from "next/navigation";
import { VueEmploiDuTemps } from "@/components/seances/VueEmploiDuTemps";

export default function PageEmploiDuTempsEnseignant() {
  const router = useRouter();
  return <VueEmploiDuTemps perspective="enseignant" onSelection={(s) => router.push(`/enseignant/seances/${s.id}`)} />;
}
