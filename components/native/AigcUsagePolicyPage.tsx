import LegalPage from "./LegalPage";
import docJson from "@/content/aigc-usage-policy.json";

export default function AigcUsagePolicyPage() {
  return <LegalPage doc={docJson} pathname="/aigc-usage-policy/" />;
}
