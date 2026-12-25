import UnconnectedPage from "@/components/afhub/UnconnectedPage";

export default function Verifications() {
  return (
    <UnconnectedPage
      title="Vérifications"
      description="Aucune source de demandes de vérification n’est raccordée."
      explanation="Aucun dossier d’identité, document KYC ou statut de vérification n’est disponible via le branchement actuel. Les profils clients visibles ne permettent pas d’inférer ces informations. Aucune approbation ni demande d’informations n’est proposée."
    />
  );
}
