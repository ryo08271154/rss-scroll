import UpdateAvailable from "@/components/UpdateAvailable";
import { SettingsContext } from "@/context/SettingsContext";
import { ThemeContext } from "@/context/ThemeContext";
import { exportFile, saveFile } from "@/lib/file";
import {
  cancelAllNotifications,
  requestNotificationPermission,
} from "@/lib/notifications";
import { clearCachedRssItems, fetchRss, parseXml } from "@/lib/rss";
import { reloadAppAsync } from "expo";
import * as Application from "expo-application";
import * as BackgroundTask from "expo-background-task";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import * as Haptics from "expo-haptics";
import { router, Tabs, useLocalSearchParams } from "expo-router";
import { openBrowserAsync } from "expo-web-browser";
import { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Button,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import Toast from "react-native-toast-message";

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { settings, setSettings, saveSettings, resetSettings } =
    useContext(SettingsContext);
  const { url, text } = useLocalSearchParams<{ url?: string; text?: string }>();
  const [newUrl, setNewUrl] = useState(url || text || "");
  const [isCheckingUrl, setIsCheckingUrl] = useState(false);

  const c = useContext(ThemeContext);

  const [isUpdateAvailable, setIsUpdateAvailable] = useState(false);
  const [latestVersion, setLatestVersion] = useState("");
  const [updateDescription, setUpdateDescription] = useState("");

  async function handleChange(key: string, value: any) {
    const newSettings = settings.map((item) =>
      item.key === key ? { ...item, value } : item,
    );

    if (key === "notifications") {
      if (value === true) {
        // TV用
        if (Platform.isTV) {
          Alert.alert(
            t("error"),
            "Notifications are not supported on TV devices.",
          );
          return;
        }

        const status = await requestNotificationPermission();
        if (status === false) {
          Alert.alert(
            t("error"),
            "Notification permission is required to enable notifications.",
            [
              {
                text: t("ok"),
                onPress: () => {
                  Linking.openSettings();
                },
              },
            ],
          );
          return;
        }
      } else {
        await BackgroundTask.unregisterTaskAsync("ARTICLE_NOTIFICATIONS_TASK");
        cancelAllNotifications();
      }
    }

    setSettings(newSettings);
    saveSettings(newSettings);
  }

  async function handleAddUrl(url: string) {
    const trimmedUrl = url.trim();
    if (!trimmedUrl) {
      return;
    }

    // URLチェック
    try {
      const parsedUrl = new URL(trimmedUrl);
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        Toast.show({
          type: "error",
          text1: t("error"),
          text2: t("invalidUrl"),
          position: "bottom",
        });
        return;
      }
    } catch (e) {
      Toast.show({
        type: "error",
        text1: t("error"),
        text2: t("invalidUrl"),
        position: "bottom",
      });
      return;
    }

    const currentItem = settings.find((item) => item.key === "rssFeedUrls");
    const urls = Array.isArray(currentItem?.value) ? currentItem.value : [];
    if (urls.includes(trimmedUrl)) {
      setNewUrl("");
      return;
    }

    setIsCheckingUrl(true);
    try {
      const feed = await fetchRss(trimmedUrl);
      const channel =
        feed?.rss?.channel ?? feed?.feed ?? feed?.["rdf:RDF"] ?? feed?.channel;
      const items: any[] = [
        channel?.item ??
          channel?.entry ??
          feed?.["rdf:RDF"]?.item ??
          feed?.entry ??
          feed?.item,
      ]
        .flat()
        .filter(Boolean);

      if (items.length === 0) {
        Toast.show({
          type: "error",
          text1: t("error"),
          text2: t("invalidUrl"),
          position: "bottom",
        });
        return;
      }

      const nextUrls = [...urls, trimmedUrl];
      handleChange("rssFeedUrls", nextUrls);
      setNewUrl("");
    } catch (error) {
      Toast.show({
        type: "error",
        text1: t("error"),
        text2: t("invalidUrl"),
        position: "bottom",
      });
    } finally {
      setIsCheckingUrl(false);
    }
  }

  async function handleRemoveUrl(indexToRemove: number) {
    const currentItem = settings.find((item) => item.key === "rssFeedUrls");
    const urls = Array.isArray(currentItem?.value) ? currentItem.value : [];
    const nextUrls = urls.filter((_, index) => index !== indexToRemove);
    handleChange("rssFeedUrls", nextUrls);
    await clearCachedRssItems(urls[indexToRemove]);
  }

  function collectFeedUrls(node: any): string[] {
    if (Array.isArray(node)) return node.flatMap(collectFeedUrls);
    if (!node || typeof node !== "object") return [];

    const url = node["@_xmlUrl"];
    if (typeof url === "string") return [url];
    return collectFeedUrls(node.outline);
  }

  async function handleImportOpml() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type:
          Platform.OS === "web"
            ? ["*/*"]
            : [
                "text/x-opml",
                "text/xml",
                "application/xml",
                "application/octet-stream",
              ],
      });
      if (result.canceled) return;
      const asset = result.assets[0];

      let xml: string;
      if (Platform.OS === "web") {
        if (!asset.file) return;
        xml = await asset.file.text();
      } else {
        const file = new File(asset.uri);
        xml = await file.text();
      }

      const parsed = await parseXml(xml);
      const outline = parsed?.opml?.body?.outline;
      if (!outline) {
        throw new Error("No outlines found in OPML file.");
      }

      // 追加されているURLを除外して取得する
      const urls = collectFeedUrls(outline).filter(
        (url: string) =>
          !settings.find((s) => s.key === "rssFeedUrls")?.value.includes(url),
      );

      await handleChange("rssFeedUrls", [
        ...settings.find((item) => item.key === "rssFeedUrls")?.value,
        ...urls,
      ]);
      Toast.show({
        type: "success",
        text1: t("import"),
        text2: `${t("success")}: ${urls.length}`,
        position: "bottom",
      });
    } catch (error: any) {
      console.error(error);
      Toast.show({
        type: "error",
        text1: t("import"),
        text2: `${t("error")}: ${error.message}`,
        position: "bottom",
      });
    }
  }

  async function handleExportOpml() {
    const urls = settings.find((item) => item.key === "rssFeedUrls")?.value;
    const opml = `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head>
    <title>RSS Scroll</title>
  </head>
  <body>
    <outline text="RSS Scroll" title="RSS Scroll">
      ${urls
        .map(
          (url: string) =>
            `<outline text="${url}" title="${url}" type="rss" xmlUrl="${url}" />`,
        )
        // 改行してインデントを揃える
        .join("\n      ")}
    </outline>
  </body>
</opml>`;

    const fileName = `rss-scroll-export-${new Date().toISOString().replaceAll("/", "-").replaceAll(":", "-")}.opml`;
    if (Platform.OS === "web") {
      const blob = new Blob([opml], {
        type: "application/xml;charset=utf-8",
      });

      const blobUrl = URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = fileName;

      document.body.appendChild(a);
      a.click();
      a.remove();
    } else {
      const file = await saveFile(fileName, opml);
      const directory = await exportFile(file);
      if (directory) {
        Toast.show({
          type: "success",
          text1: t("export"),
          text2: `${directory?.name}/${fileName}`,
          position: "bottom",
        });
      }
    }
  }

  function launchNotice() {
    if (
      Constants.appOwnership === "expo" ||
      Constants.executionEnvironment === "storeClient"
    ) {
      // Expo Goでは表示不可
      Alert.alert(
        "Notice",
        "Open source licenses are not available in Expo Go.",
      );
      return;
    }

    if (Platform.OS === "android" || Platform.OS === "ios") {
      const { ReactNativeLegal } = require("react-native-legal");
      ReactNativeLegal.launchLicenseListScreen("OSS Notice");
    } else {
      router.push("/licenses");
    }
  }

  //アップデート確認
  useEffect(() => {
    (async () => {
      if (Device.brand === "oculus") return;

      try {
        const currentVersion = Application.nativeApplicationVersion;
        if (!currentVersion) return;

        const response = await fetch(
          "https://api.github.com/repos/ryo08271154/rss-scroll/releases/latest",
        );
        if (!response.ok) return;

        const data = await response.json();

        const fetchedVersion = data.tag_name.replace("v", "");

        setLatestVersion(fetchedVersion);
        setIsUpdateAvailable(currentVersion !== fetchedVersion);
        setUpdateDescription(data.body);
      } catch {}
    })();
  }, []);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {isUpdateAvailable && (
        <UpdateAvailable
          version={latestVersion}
          description={updateDescription}
        />
      )}
      <Tabs.Screen
        options={{ tabBarBadge: isUpdateAvailable ? "!" : undefined }}
      />

      {settings.map((item, index) => {
        const setting = settings.find((s) => s.key === item.key) || item;
        return (
          <View key={item.key} style={styles.settingBlock}>
            <Text style={[styles.title, { color: c.title }]}>{item.name}</Text>
            <Text style={[styles.description, { color: c.text }]}>
              {item.description}
            </Text>
            {item.type === "switch" && (
              <Switch
                value={setting.value}
                onValueChange={(newValue) => {
                  Haptics.performAndroidHapticsAsync(
                    newValue === true
                      ? Haptics.AndroidHaptics.Toggle_On
                      : Haptics.AndroidHaptics.Toggle_Off,
                  );
                  handleChange(setting.key, newValue);
                }}
              />
            )}
            {item.type === "text" && (
              <TextInput
                style={styles.input}
                value={setting.value}
                onChangeText={(newValue) => {
                  handleChange(setting.key, newValue);
                }}
                placeholder={t("enterValue")}
              />
            )}
            {item.type === "urls" && (
              <View style={styles.urlsContainer}>
                <TextInput
                  style={[styles.input, { color: c.text }]}
                  value={newUrl}
                  onChangeText={setNewUrl}
                  keyboardType="url"
                  autoCapitalize="none"
                  editable={!isCheckingUrl}
                />
                {isCheckingUrl ? (
                  <ActivityIndicator size="small" />
                ) : (
                  <Button
                    title={t("add")}
                    onPress={() => handleAddUrl(newUrl)}
                  />
                )}

                <Button
                  title={`${t("import")} (OPML)`}
                  onPress={handleImportOpml}
                />
                <Button
                  title={`${t("export")} (OPML)`}
                  onPress={handleExportOpml}
                />

                {Array.isArray(setting.value) && setting.value.length > 0 ? (
                  <View style={styles.urlList}>
                    {setting.value.map((url: string, urlIndex: number) => (
                      <View key={`${url}-${urlIndex}`} style={styles.urlRow}>
                        <Text style={[styles.urlText, { color: c.text }]}>
                          {url}
                        </Text>
                        <Button
                          title={t("remove")}
                          onPress={() => handleRemoveUrl(urlIndex)}
                        />
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.emptyMessage}>{t("noUrls")}</Text>
                )}
              </View>
            )}
            {item.action && item.value && (
              <Button onPress={item.action} title={item.name} />
            )}
          </View>
        );
      })}
      {__DEV__ && <Button title="Labs" onPress={() => router.push("/labs")} />}

      {!Platform.isTV && Device.brand !== "oculus" && Platform.OS !== "web" && (
        <Button
          title={t("languageSettings")}
          onPress={() => {
            // 設定画面から戻ってきたら再読み込みして言語を反映する
            const sub = AppState.addEventListener("change", (state) => {
              if (state === "active") {
                sub.remove();
                reloadAppAsync();
              }
            });

            Alert.alert(
              "Open Settings",
              "Please open the app settings to change language.",
            );

            try {
              Linking.openSettings();
            } catch (e) {
              console.log(e);
            }
          }}
        />
      )}
      <Button
        title={t("resetSettings")}
        onPress={() => {
          if (Platform.OS === "web") {
            confirm(t("resetSettings")) && resetSettings();
          } else {
            Alert.alert(t("resetSettings"), "", [
              {
                text: t("cancel"),
                style: "cancel",
              },
              {
                text: t("ok"),
                onPress: () => {
                  resetSettings();
                },
              },
            ]);
          }
        }}
      />
      <Button
        title="GitHub"
        onPress={() =>
          openBrowserAsync("https://github.com/ryo08271154/rss-scroll")
        }
      />
      <Button onPress={launchNotice} title="Open source licenses" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 20,
  },
  settingBlock: {
    marginBottom: 24,
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 8,
  },
  description: {
    color: "#666",
    marginBottom: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  urlsContainer: {
    marginBottom: 12,
    gap: 20,
  },
  urlList: {
    marginTop: 12,
  },
  urlRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  urlText: {
    flex: 1,
    marginRight: 12,
  },
  emptyMessage: {
    color: "#999",
  },
  infoText: {
    color: "#333",
  },
});
