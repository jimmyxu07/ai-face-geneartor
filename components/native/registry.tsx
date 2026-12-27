import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import AiFaceGeneratorFromTextPage from "./AiFaceGeneratorFromTextPage";
import AiBabyFaceGeneratorPage from "./AiBabyFaceGeneratorPage";
import AiGeneratedFacesPage from "./AiGeneratedFacesPage";
import PerchanceFaceGeneratorPage from "./PerchanceFaceGeneratorPage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundPage from "./RefundPage";
import TermsPage from "./TermsPage";
import AigcUsagePolicyPage from "./AigcUsagePolicyPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/ai-face-generator-from-text/": AiFaceGeneratorFromTextPage,
  "/ai-baby-face-generator/": AiBabyFaceGeneratorPage,
  "/ai-generated-faces/": AiGeneratedFacesPage,
  "/perchance-face-generator/": PerchanceFaceGeneratorPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/terms/": TermsPage,
  "/aigc-usage-policy/": AigcUsagePolicyPage,
};

