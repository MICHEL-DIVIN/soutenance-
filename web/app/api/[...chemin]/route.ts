import { traiterRequete } from "@/lib/server/facade";

type Parametres = { params: Promise<{ chemin: string[] }> };

async function gerer(requete: Request, { params }: Parametres) {
  const { chemin } = await params;
  return traiterRequete(requete, chemin);
}

export { gerer as GET, gerer as POST, gerer as PATCH, gerer as DELETE };
