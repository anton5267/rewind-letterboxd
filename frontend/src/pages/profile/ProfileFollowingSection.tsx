import { type ReactNode } from "react";
import { useLocale } from "../../i18n";
import styles from "../Profile.module.css";
import ProfileLoading from "../../components/ProfileLoading";
import RetryNotice from "../../components/RetryNotice";
import UserFollowRow from "../../components/UserFollowRow";
import Pagination from "../../components/Pagination";
import { type ProfileNetworkModel } from "./useProfileNetwork";
import { type ProfileRoute } from "./profileRoute";

interface Props {
  network: Pick<
    ProfileNetworkModel,
    | "followingLoading"
    | "followingError"
    | "retryNetwork"
    | "following"
    | "refreshNetwork"
    | "followingPage"
    | "changeNetworkPage"
    | "networkQuery"
  >;
  route: Pick<ProfileRoute, "profileView">;
  search: ReactNode;
}

export default function ProfileFollowingSection({ network, route, search }: Props) {
  const { followingLoading, followingError, retryNetwork, following, refreshNetwork, followingPage, changeNetworkPage, networkQuery } = network;
  const { profileView } = route;
  const { t, path } = useLocale();

  return <section className={styles.section} id="profile-following" aria-labelledby="profile-following-title" aria-busy={followingLoading}>
        <h2 id="profile-following-title">{t("following")}</h2>
        {search}
        {followingLoading && <ProfileLoading label={t("loading")} layout="rows" />}
        {followingError && <RetryNotice className={styles.feedback} message={t("loadNetworkError")} retryLabel={t("retry")} onRetry={() => retryNetwork("profile-following")} />}
        {!followingLoading && !followingError && following && (() => {
          const visible = following.content;
          return visible.length === 0 ? <p>{networkQuery ? t("noGlobalResults") : t("noFollowing")}</p> : <ul className={styles.networkList}>
            {(!profileView || profileView === "following") && visible.map(networkUser => <UserFollowRow key={networkUser.id} user={networkUser} href={path(`/users/${networkUser.id}`)} presentation="profileNetwork" hideMobileNetworkStats avatarFallback="silhouette" reviewerMetrics={networkUser.watchedCount != null && networkUser.listCount != null && networkUser.likes != null ? { watched: networkUser.watchedCount, lists: networkUser.listCount, likes: networkUser.likes } : undefined} onFollowSettled={refreshNetwork} />)}
          </ul>;
        })()}
        {!followingLoading && !followingError && following && <Pagination className={styles.pagination} page={followingPage} totalPages={following.totalPages} label={t("networkPagination")} busy={followingLoading} onPageChange={page => changeNetworkPage("following", page)} />}
      </section>;
}
