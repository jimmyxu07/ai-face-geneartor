import LegalPage from "./LegalPage";
import docJson from "@/content/refund.json";

export default function RefundPage() {
  return <LegalPage doc={docJson} pathname="/refund/" />;
}
