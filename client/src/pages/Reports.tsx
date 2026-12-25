import UnconnectedPage from "@/components/afhub/UnconnectedPage";

export default function Reports() {
  return (
    <UnconnectedPage
      title="Signalements"
      description="Aucune source de signalements n’est raccordée à cette interface."
      explanation="Aucune file de signalements, priorité ou demande de traitement ne peut être présentée. Les contenus Afhub visibles ne sont pas transformés en signalements et aucune action de modération n’est proposée."
    />
  );
}
