import LegalPage from "./LegalPage";
import docJson from "@/content/privacy.json";

export default function PrivacyPage() {
  return <LegalPage doc={docJson} pathname="/privacy/" />;
}
