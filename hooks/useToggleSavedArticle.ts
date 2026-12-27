import { SavedArticleIdsContext } from "@/context/SavedArticleIdsContext";
import * as Haptics from "expo-haptics";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import Toast from "react-native-toast-message";

export function useToggleSavedArticle() {
  const { t } = useTranslation();
  const { toggleSavedArticleId } = useContext(SavedArticleIdsContext);

  async function toggleSavedArticle(articleId: string) {
    const isSaved = await toggleSavedArticleId(articleId);

    Haptics.performAndroidHapticsAsync(
      isSaved ? Haptics.AndroidHaptics.Confirm : Haptics.AndroidHaptics.Reject,
    );

    Toast.show({
      type: isSaved ? "success" : "error",
      text1: isSaved ? t("add") : t("remove"),
      text2: isSaved ? t("articleSaved") : t("articleRemoved"),
      position: "bottom",
      visibilityTime: isSaved ? 1000 : 5000,
      onPress: async () => {
        if (isSaved) return;
        await toggleSavedArticle(articleId);
        Toast.show({
          type: "success",
          text1: isSaved ? t("articleRemoved") : t("articleSaved"),
          position: "bottom",
        });
      },
    });

    return isSaved;
  }

  return { toggleSavedArticle };
}
