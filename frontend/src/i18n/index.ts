import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import enCommon from "@/locales/en/common.json";
import frCommon from "@/locales/fr/common.json";
import nlCommon from "@/locales/nl/common.json";
import trCommon from "@/locales/tr/common.json";

// Fixed UI copy only. en is the source. nl covers the Netherlands and Belgian
// Dutch. fr is Belgian French. tr is Turkish. Missing keys fall back to English.
// The header title stays English. One-Pager and Retailer are translated everywhere else.
void i18n.use(initReactI18next).init({
  resources: {
    en: { common: enCommon },
    nl: { common: nlCommon },
    fr: { common: frCommon },
    tr: { common: trCommon },
  },
  lng: "en",
  fallbackLng: "en",
  supportedLngs: ["en", "nl", "fr", "tr"],
  defaultNS: "common",
  interpolation: { escapeValue: false },
});

export default i18n;
