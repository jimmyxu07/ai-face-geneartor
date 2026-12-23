import LegalPage from "./LegalPage";
import docJson from "@/content/terms.json";

export default function TermsPage() {
  return <LegalPage doc={docJson} pathname="/terms/" />;
}
