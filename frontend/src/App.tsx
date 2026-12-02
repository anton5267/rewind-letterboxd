import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Routes, Route, Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { useLocale } from "./i18n";
import Layout from "./layout/Layout";
import RouteTransition from "./components/RouteTransition";
import { getPublicDefaultLocale, type SiteLocale } from "./api/site.api";
import { useSiteConfig } from "./context/SiteConfigContext";
import { useAuth } from "./context/AuthContext";
import MaintenancePage from "./pages/MaintenancePage";
import Home from "./pages/Home";

const Login = lazy(() => import("./auth/Login"));
const Register = lazy(() => import("./auth/Register"));
const ForgotPassword = lazy(() => import("./auth/ForgotPassword"));
const ResetPassword = lazy(() => import("./auth/ResetPassword"));
const AuthEntry = lazy(() => import("./auth/AuthEntry"));
const SupabaseLinkAccount = lazy(() => import("./auth/SupabaseLinkAccount"));
const EmailAction = lazy(() => import("./auth/EmailAction"));
const Search = lazy(() => import("./pages/Search"));
const FilmsDiscover = lazy(() => import("./pages/FilmsDiscover"));
const GlobalSearch = lazy(() => import("./pages/GlobalSearch"));
const MovieDetails = lazy(() => import("./pages/MovieDetails"));
const TmdbMoviePreview = lazy(() => import("./pages/TmdbMoviePreview"));
const ReviewDetails = lazy(() => import("./pages/ReviewDetails"));
const PopularReviews = lazy(() => import("./pages/PopularReviews"));
const Profile = lazy(() => import("./pages/Profile"));
const UserLists = lazy(() => import("./pages/UserLists"));
const PublicList = lazy(() => import("./pages/PublicList"));
const PublicLists = lazy(() => import("./pages/PublicLists"));
const PublicProfile = lazy(() => import("./pages/PublicProfile"));
const Person = lazy(() => import("./pages/Person"));
const About = lazy(() => import("./pages/About"));
const Community = lazy(() => import("./pages/Community"));
const PopularReviewers = lazy(() => import("./pages/PopularReviewers"));
const Notifications = lazy(() => import("./pages/Notifications"));
const Messages = lazy(() => import("./pages/Messages"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const Journal = lazy(() => import("./pages/Journal"));
const JournalArticle = lazy(() => import("./pages/JournalArticle"));
const ServicePage = lazy(() => import("./pages/ServicePage"));
const NotFound = lazy(() => import("./pages/NotFound"));
const PublicCatalogPreview = lazy(() => import("./pages/PublicCatalogPreview"));

function LegacyRedirect() {
  const location = useLocation();
  const [defaultLocale, setDefaultLocale] = useState<SiteLocale | null>(null);
  useEffect(() => {
    let active = true;
    getPublicDefaultLocale()
      .then(locale => { if (active) setDefaultLocale(locale); })
      .catch(() => { if (active) setDefaultLocale("uk"); });
    return () => { active = false; };
  }, []);
  const actionParams = new URLSearchParams(location.search);
  const action = actionParams.get("rewind_action");
  const tokenHash = actionParams.get("token_hash");
  const type = actionParams.get("type");
  const emailActionIsValid = location.pathname === "/"
    && ((action === "signup" && type === "email") || (action === "recovery" && type === "recovery"))
    && Boolean(tokenHash);
  if (emailActionIsValid) {
    const lang = actionParams.get("lang") === "en" ? "en" : "uk";
    return <Navigate to={`/${lang}/email-action${location.search}`} replace />;
  }
  if (defaultLocale === null) return <RouteLoading />;
  const target = location.pathname === "/" ? `/${defaultLocale}/home` : `/${defaultLocale}${location.pathname}`;
  return <Navigate to={`${target}${location.search}${location.hash}`} replace />;
}

function RouteLoading() {
  const { t } = useLocale();
  return <main className="routeLoading" aria-labelledby="route-loading-title" aria-busy={true}><h1 id="route-loading-title" className="srOnly">{t("loading")}</h1><p role="status">{t("loading")}</p></main>;
}

function JournalRoute({ children }: { children: ReactNode }) {
  const { config, loaded } = useSiteConfig();
  const { lang } = useParams();
  if (!loaded) return <RouteLoading />;
  if (config?.journalEnabled === false) return <Navigate to={`/${lang === "en" ? "en" : "uk"}/home`} replace />;
  return <Layout>{children}</Layout>;
}

function FilmsRoute() {
  const [searchParams] = useSearchParams();
  return searchParams.has("tmdb") ? <TmdbMoviePreview /> : <Search />;
}

function LocalizedApp() {
  const { lang } = useParams();
  const location = useLocation();
  const { config, loaded: siteConfigLoaded } = useSiteConfig();
  const { ready: authReady, user } = useAuth();
  useEffect(() => { document.documentElement.lang = lang === "en" ? "en" : "uk"; }, [lang]);
  if (lang !== "uk" && lang !== "en") {
    return <Navigate to={`/uk${location.pathname}${location.search}${location.hash}`} replace />;
  }
  const routeWithinLocale = location.pathname.replace(/^\/(uk|en)(?=\/|$)/, "").replace(/\/+$/, "") || "/";
  const emailActionParams = new URLSearchParams(location.hash.slice(1));
  const action = emailActionParams.get("rewind_action");
  const type = emailActionParams.get("type");
  const tokenHash = emailActionParams.get("token_hash");
  const redirectRoute = (routeWithinLocale === "/login" && (
    (action === "signup" && type === "email")
    || (action === "email_change" && type === "email_change")
  )) || (routeWithinLocale === "/reset-password" && action === "recovery" && type === "recovery");
  if (redirectRoute && tokenHash) {
    return <Navigate to={`/${lang}/email-action${location.search}${location.hash}`} replace />;
  }
  const authRecoveryRoutes = new Set(["/auth", "/login", "/forgot-password", "/reset-password", "/email-action"]);
  const administrator = authReady && user?.role === "ADMIN";
  if (siteConfigLoaded && config?.maintenanceMode && !administrator && !authRecoveryRoutes.has(routeWithinLocale)) {
    return <MaintenancePage />;
  }

  return <Suspense fallback={<RouteLoading />}><Routes>
    <Route index element={<Navigate to="home" replace />} />
    <Route path="home" element={<Layout><Home /></Layout>} />
    <Route path="films/discover" element={<Layout><FilmsDiscover /></Layout>} />
    <Route path="films/tmdb/:tmdbId" element={<Layout><TmdbMoviePreview /></Layout>} />
    <Route path="films" element={<Layout><FilmsRoute /></Layout>} />
    <Route path="search" element={<Layout><GlobalSearch /></Layout>} />
    <Route path="films/:id" element={<Layout><MovieDetails /></Layout>} />
    <Route path="reviews" element={<Layout><PopularReviews /></Layout>} />
    <Route path="reviews/:id" element={<Layout><ReviewDetails /></Layout>} />
    <Route path="profile" element={<Layout><Profile /></Layout>} />
    <Route path="notifications" element={<Layout><Notifications /></Layout>} />
    <Route path="messages" element={<Layout><Messages /></Layout>} />
    <Route path="admin" element={<Layout><AdminDashboard /></Layout>} />
    <Route path="journal" element={<JournalRoute><Journal /></JournalRoute>} />
    <Route path="journal/:slug" element={<JournalRoute><JournalArticle /></JournalRoute>} />
    <Route path="help" element={<Layout><ServicePage kind="help" /></Layout>} />
    <Route path="faq" element={<Layout><ServicePage kind="faq" /></Layout>} />
    <Route path="contact" element={<Layout><ServicePage kind="contact" /></Layout>} />
    <Route path="rules" element={<Layout><ServicePage kind="rules" /></Layout>} />
    <Route path="terms" element={<Layout><ServicePage kind="terms" /></Layout>} />
    <Route path="conditions" element={<Layout><ServicePage kind="conditions" /></Layout>} />
    <Route path="safety-notice" element={<Layout><ServicePage kind="safety-notice" /></Layout>} />
    <Route path="hq-accounts" element={<Layout><ServicePage kind="hq-accounts" /></Layout>} />
    <Route path="privacy" element={<Layout><ServicePage kind="privacy" /></Layout>} />
    <Route path="film-data" element={<Layout><ServicePage kind="film-data" /></Layout>} />
    <Route path="important-data" element={<Layout><ServicePage kind="important-data" /></Layout>} />
    <Route path="delete-account" element={<Layout><ServicePage kind="delete-account" /></Layout>} />
    <Route path="users/:id" element={<Layout><PublicProfile /></Layout>} />
    <Route path="people/:type/:id" element={<Layout><Person /></Layout>} />
    <Route path="lists" element={<Layout><UserLists /></Layout>} />
    <Route path="lists/discover" element={<Layout><PublicLists /></Layout>} />
    <Route path="lists/public/:id" element={<Layout><PublicList /></Layout>} />
    <Route path="about" element={<Layout><About /></Layout>} />
    <Route path="community" element={<Layout><Community /></Layout>} />
    <Route path="community/reviewers" element={<Layout><PopularReviewers /></Layout>} />
    <Route path="login" element={<Layout><Login /></Layout>} />
    <Route path="auth" element={<Layout><AuthEntry /></Layout>} />
    <Route path="register" element={<Layout><Register /></Layout>} />
    <Route path="forgot-password" element={<Layout><ForgotPassword /></Layout>} />
    <Route path="reset-password" element={<Layout><ResetPassword /></Layout>} />
    <Route path="link-account" element={<Layout><SupabaseLinkAccount /></Layout>} />
    <Route path="email-action" element={<Layout><EmailAction /></Layout>} />
    {/* Keep unknown localized paths inside the language namespace so the
        Figma-inspired error state can offer the correct localized home link. */}
    <Route path="*" element={<Layout><NotFound /></Layout>} />
  </Routes></Suspense>;
}

export default function App() {
  if (import.meta.env.VITE_PUBLIC_CATALOG_ONLY === "true") {
    return <Suspense fallback={<p>REWIND</p>}><Routes>
      <Route path="/:lang/*" element={<PublicCatalogPreview />} />
      <Route path="*" element={<Navigate to="/uk/home" replace />} />
    </Routes></Suspense>;
  }
  return <><RouteTransition /><Routes>
    <Route path="/:lang/*" element={<LocalizedApp />} />
    <Route path="*" element={<LegacyRedirect />} />
  </Routes></>;
}
