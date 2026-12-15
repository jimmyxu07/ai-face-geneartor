import LegalPage from "./LegalPage";
import docJson from "@/content/cookies.json";

export default function CookiesPage() {
  return <LegalPage doc={docJson} pathname="/cookies/" />;
}
