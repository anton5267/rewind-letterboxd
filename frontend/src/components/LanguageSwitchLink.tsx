import { Link, useLocation } from "react-router-dom";
import { getAuthReturnTo } from "../auth/authReturnTo";
import { useLocale } from "../i18n";

export default function LanguageSwitchLink({ compact = false }: { compact?: boolean }) {
  const { state } = useLocation();
  const { lang, path, otherLanguagePath } = useLocale();
  const destination = lang === "uk" ? "en" : "uk";
  const returnTo = getAuthReturnTo(state, path);
  const destinationState = state?.returnTo
    ? { ...state, returnTo: returnTo ? `/${destination}${returnTo.slice(3)}` : undefined }
    : state;
  const label = destination === "en"
    ? (compact ? "EN" : "English")
    : (compact ? "УКР" : "Українська");

  return <Link to={otherLanguagePath} state={destinationState} lang={destination}>{label}</Link>;
}
