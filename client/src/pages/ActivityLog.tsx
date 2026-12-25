import UnconnectedPage from "@/components/afhub/UnconnectedPage";

export default function ActivityLog() {
  return (
    <UnconnectedPage
      title="Journal d’activité"
      description="Aucune source d’événements d’audit ou de sessions n’est raccordée."
      explanation="Aucun historique d’actions, connexion, adresse IP ou liste de sessions n’est disponible dans cette vue. Les dates de création et de mise à jour des lignes Afhub ne sont pas présentées comme des événements d’audit. Aucune révocation de session n’est proposée."
    />
  );
}
