import {
  getNotifications,
  initNotifications,
  scheduleArticleNotifications,
} from "@/lib/notifications";
import { getRssArticles } from "@/lib/rss";
import { getViewedArticleIds } from "@/lib/viewedArticles";
import { SettingItem } from "@/types/settings";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";

TaskManager.defineTask("ARTICLE_NOTIFICATIONS_TASK", async () => {
  try {
    initNotifications();
    const Notifications = getNotifications();
    if (!Notifications) {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }

    const data = await AsyncStorage.getItem("settings");
    if (!data) {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
    const settings = JSON.parse(data) as SettingItem[];
    if (!settings.find((setting) => setting.key === "notifications")?.value) {
      return BackgroundTask.BackgroundTaskResult.Success;
    }

    const articles = await getRssArticles(false, settings);
    const viewedArticleIds = await getViewedArticleIds();

    if (!articles || articles.length === 0) {
      return BackgroundTask.BackgroundTaskResult.Success;
    }

    await scheduleArticleNotifications(
      articles
        .filter((article) => !viewedArticleIds.includes(article.id))
        .slice(0, 6),
    );

    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (e) {
    console.error(e);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});
