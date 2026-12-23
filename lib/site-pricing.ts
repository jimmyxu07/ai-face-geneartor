// The pricing contract's entry offer (pricing.md → paywall.moments): the
// contract sells exactly one OfferCard at the result moment, beside the
// finished on-device face. The catalog has no intro price, so the entry is
// the cheapest tier: Pro, $9/month, 100 photo-realistic cloud renders.
// Pages pass this to their tool; the tool renders the card
// (components/Paywall). One number per plan, matching the pricing page.
import type { PaywallOffer } from "@/components/Paywall";

export const RESULT_OFFER: PaywallOffer = {
  id: "pro",
  tierId: "pro",
  button: "Render photo-realistic — $9/month",
  terms: "Pro plan · billed monthly · cancel anytime",
  href: "/api/pay/checkout?plan=pro",
};
