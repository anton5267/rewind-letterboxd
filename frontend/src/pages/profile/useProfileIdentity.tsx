import type { ProfileMediaResponse } from "../../api/profile-media.api";
import { usesHostedSupabaseAuth } from "../../api/supabaseClient";
import { useAuth } from "../../context/AuthContext";
import { useLocation } from "react-router-dom";
import { useLocale } from "../../i18n";
import { useState, useRef, useLayoutEffect, useEffect, useCallback } from "react";
import { getProfile, updateProfile, type ProfileResponse, type ProfileReplyPreference } from "../../api/profile.api";
import { safeHttpUrl } from "../../utils/externalUrl";
import { type ProfileRoute } from "./profileRoute";
import { type ProfileFeedbackModel } from "./useProfileFeedback";

export function useProfileIdentity({ route, feedback }: {
  route: Pick<ProfileRoute, "settingsTab">;
  feedback: Pick<
    ProfileFeedbackModel,
    | "activeUserId"
    | "settingsFeedbackGeneration"
    | "settingsMounted"
    | "setError"
    | "setMessage"
    | "setSettingsFeedback"
    | "settingsFeedbackSequence"
  >;
}) {
  const { isAuth, user } = useAuth();
  const location = useLocation();
  const { t, lang } = useLocale();
  const { settingsTab } = route;
  const {
    activeUserId,
    settingsFeedbackGeneration,
    settingsMounted,
    setError,
    setMessage,
    setSettingsFeedback,
    settingsFeedbackSequence,
  } = feedback;

  const [profile, setProfile] = useState<ProfileResponse | null>(null);

  const [profileLoading, setProfileLoading] = useState(false);

  const [profileLoadError, setProfileLoadError] = useState(false);

  const [profileAttempt, setProfileAttempt] = useState(0);

  const profileLoadRequest = useRef(0);

  const profileLoadFocusScope = JSON.stringify([location.key, lang, isAuth, user?.id ?? null, settingsTab]);

  const currentProfileLoadFocusScope = useRef(profileLoadFocusScope);

  currentProfileLoadFocusScope.current = profileLoadFocusScope;

  const pendingProfileLoadFocus = useRef<{ origin: HTMLElement | null; attempt: number; scope: string; request: number } | null>(null);

  useLayoutEffect(() => {
    if (pendingProfileLoadFocus.current?.scope !== profileLoadFocusScope) pendingProfileLoadFocus.current = null;
  }, [profileLoadFocusScope]);

  const [displayName, setDisplayName] = useState("");

  const [avatarUrl, setAvatarUrl] = useState("");

  const [bio, setBio] = useState("");

  const [website, setWebsite] = useState("");

  const [profileLocation, setProfileLocation] = useState("");

  const [pronoun, setPronoun] = useState("");

  const [replyPreference, setReplyPreference] = useState<ProfileReplyPreference>("ANYONE");

  const [givenName, setGivenName] = useState("");
  const [pinnedListId, setPinnedListId] = useState<number | null>(null);
  const [familyName, setFamilyName] = useState("");

  const [nameBusy, setNameBusy] = useState(false);
  const nameBusyRef = useRef(false);

  const applyProfileDraft = useCallback((data: ProfileResponse) => {
    setDisplayName(data.displayName ?? "");
    setGivenName(data.givenName ?? "");
    setFamilyName(data.familyName ?? "");
    setPinnedListId(data.pinnedListId ?? null);
    setAvatarUrl(data.avatarUrl ?? "");
    setBio(data.bio ?? "");
    setWebsite(data.website ?? "");
    setProfileLocation(data.location ?? "");
    setPronoun(data.pronoun ?? "");
    setReplyPreference(data.replyPreference ?? "ANYONE");
  }, []);

  const discardProfileDraft = () => {
    if (profile && profile.id === activeUserId.current) applyProfileDraft(profile);
  };

  const identityMutation = useRef(0);

  useEffect(() => {
    identityMutation.current += 1;
    nameBusyRef.current = false;
    setNameBusy(false);
    setGivenName("");
    setFamilyName("");
    setPinnedListId(null);
    setWebsite("");
  }, [isAuth, user?.id]);

  useEffect(() => {
    if (!isAuth) return;
    let current = true;
    const request = ++profileLoadRequest.current;
    const isCurrentRequest = () => current && profileLoadRequest.current === request;
    setProfileLoading(true);
    setProfileLoadError(false);
    setProfile(null);
    getProfile().then(({ data }) => {
      if (!isCurrentRequest()) return;
      setProfile(data);
      applyProfileDraft(data);
    }).catch(() => { if (isCurrentRequest()) setProfileLoadError(true); })
      .finally(() => { if (isCurrentRequest()) setProfileLoading(false); });
    return () => { current = false; };
  }, [applyProfileDraft, isAuth, profileAttempt, user?.id]);

  useEffect(() => {
    const pending = pendingProfileLoadFocus.current;
    if (!pending || pending.attempt !== profileAttempt || pending.scope !== currentProfileLoadFocusScope.current || pending.request !== profileLoadRequest.current || profileLoading) return;
    const frame = window.requestAnimationFrame(() => {
      if (pendingProfileLoadFocus.current !== pending) return;
      pendingProfileLoadFocus.current = null;
      if (pending.scope !== currentProfileLoadFocusScope.current || pending.request !== profileLoadRequest.current) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      if (profileLoadError) {
        const root = settingsTab ? '[aria-labelledby="account-settings-title"]' : '[aria-labelledby="profile-page-title"]';
        document.querySelector<HTMLElement>(`${root} [data-retry-button]:not(:disabled)`)?.focus();
      } else if (settingsTab) {
        const headingId = window.matchMedia("(max-width: 767px)").matches ? "account-settings-mobile-title" : "account-settings-title";
        document.getElementById(headingId)?.focus();
      } else document.getElementById("profile-page-title")?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [profileAttempt, profileLoading, profileLoadError, settingsTab, profile?.id, location.key, lang, isAuth, user?.id]);

  const beginMediaChange = (expectedUserId: number) => {
    if (!settingsMounted.current || activeUserId.current !== expectedUserId || nameBusyRef.current) return null;
    const token = ++identityMutation.current;
    nameBusyRef.current = true;
    setNameBusy(true);
    settingsFeedbackGeneration.current += 1;
    setError(""); setMessage(""); setSettingsFeedback(null);
    return token;
  };
  const finishMediaChange = (expectedUserId: number, token: number, media?: ProfileMediaResponse) => {
    if (!settingsMounted.current || activeUserId.current !== expectedUserId || identityMutation.current !== token) return;
    if (media) {
      setProfile(current => current?.id === expectedUserId ? { ...current, ...media } : current);
      setAvatarUrl(media.avatarUrl ?? "");
    }
    nameBusyRef.current = false;
    setNameBusy(false);
  };

  const saveName = async (event: React.FormEvent, fields: "name" | "avatar" | "both" = "both") => {
    event.preventDefault();
    if (nameBusyRef.current) return;
    const requestId = ++identityMutation.current;
    const requestUserId = activeUserId.current;
    if (requestUserId === null) return;
    const scope = ++settingsFeedbackGeneration.current;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const origin = submitter instanceof HTMLElement ? submitter : document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const isCurrentRequest = () => settingsMounted.current && requestUserId !== null && activeUserId.current === requestUserId && identityMutation.current === requestId;
    const report = (kind: "success" | "error", text: string) => {
      if (!isCurrentRequest() || settingsFeedbackGeneration.current !== scope) return;
      if (kind === "success") { setError(""); setMessage(text); }
      else { setMessage(""); setError(text); }
      setSettingsFeedback({ id: ++settingsFeedbackSequence.current, origin, kind });
    };
    nameBusyRef.current = true;
    setNameBusy(true);
    setSettingsFeedback(null);
    setMessage("");
    setError("");
    try {
      const normalizedAvatarUrl = safeHttpUrl(avatarUrl);
      if (fields !== "name" && avatarUrl.trim() && !normalizedAvatarUrl) { report("error", t("invalidAvatarUrl")); return; }
      const normalizedWebsite = safeHttpUrl(website);
      if (fields !== "avatar" && website.trim() && !normalizedWebsite) { report("error", t("invalidSocialLinkUrl")); return; }
      const { data } = await updateProfile({
        ...(fields !== "avatar" ? { displayName: displayName.trim() } : {}),
        ...(fields !== "name" ? { avatarUrl: normalizedAvatarUrl ?? "" } : {}),
        ...(fields !== "avatar" ? { bio: bio.trim(), location: profileLocation.trim(), pronoun, replyPreference } : {}),
        ...(fields !== "avatar" ? { website: normalizedWebsite ?? "" } : {}),
        ...(fields !== "avatar" && usesHostedSupabaseAuth ? { givenName: givenName.trim(), familyName: familyName.trim() } : {}),
        ...(fields !== "avatar" && usesHostedSupabaseAuth ? { pinnedListId } : {}),
      }, requestUserId);
      if (!isCurrentRequest()) return;
      // The response can predate independently confirmed profile actions.
      setProfile(current => current?.id === requestUserId ? {
        ...current,
        ...(fields !== "name" ? { avatarUrl: data.avatarUrl } : {}),
        ...(fields !== "avatar" ? {
          displayName: data.displayName,
          bio: data.bio,
          website: data.website,
          location: data.location,
          pronoun: data.pronoun,
          replyPreference: data.replyPreference,
        } : {}),
        ...(fields !== "avatar" && usesHostedSupabaseAuth ? {
          givenName: data.givenName,
          familyName: data.familyName,
          pinnedListId: data.pinnedListId,
        } : {}),
      } : current);
      if (fields !== "avatar") setDisplayName(data.displayName ?? "");
      if (fields !== "name") setAvatarUrl(data.avatarUrl ?? "");
      if (fields !== "avatar") {
        setGivenName(data.givenName ?? "");
        setFamilyName(data.familyName ?? "");
        setPinnedListId(data.pinnedListId ?? null);
        setBio(data.bio ?? "");
        setWebsite(data.website ?? "");
        setProfileLocation(data.location ?? "");
        setPronoun(data.pronoun ?? "");
        setReplyPreference(data.replyPreference ?? "ANYONE");
      }
      report("success", fields === "avatar" ? (lang === "uk" ? "Аватар оновлено." : "Avatar updated.") : t("nameSaved"));
    } catch { report("error", t(fields === "avatar" ? "saveAvatarError" : "saveNameError")); }
    finally { if (isCurrentRequest()) { nameBusyRef.current = false; setNameBusy(false); } }
  };

  return {
    profile,
    setProfile,
    profileLoading,
    profileLoadError,
    nameBusy,
    pendingProfileLoadFocus,
    profileAttempt,
    currentProfileLoadFocusScope,
    profileLoadRequest,
    setProfileLoading,
    setProfileLoadError,
    setProfileAttempt,
    saveName,
    discardProfileDraft,
    beginMediaChange,
    finishMediaChange,
    displayName,
    setDisplayName,
    givenName,
    pinnedListId,
    setPinnedListId,
    setGivenName,
    familyName,
    setFamilyName,
    bio,
    setBio,
    website,
    setWebsite,
    profileLocation,
    setProfileLocation,
    pronoun,
    setPronoun,
    replyPreference,
    setReplyPreference,
    avatarUrl,
    setAvatarUrl,
  };
}

export type ProfileIdentityModel = ReturnType<typeof useProfileIdentity>;
