import BottomModal from "@/components/BottomModal";
import CategoryPicker from "@/components/CategoryPicker";
import ReelCard from "@/components/ReelCard";
import { SettingsContext } from "@/context/SettingsContext";
import { useToggleSavedArticle } from "@/hooks/useToggleSavedArticle";
import { getRssArticles } from "@/lib/rss";
import { addViewedArticleId, getViewedArticleIds } from "@/lib/viewedArticles";
import { Article } from "@/types/article";
import { Category } from "@/types/categories";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Ionicons, {
  IoniconsIconName,
} from "@react-native-vector-icons/ionicons";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { Stack, Tabs, useNavigation, useRouter } from "expo-router";
import { openBrowserAsync } from "expo-web-browser";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  Switch,
  Text,
  TouchableOpacity,
  View,
  useTVEventHandler,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import Toast from "react-native-toast-message";

const appIcon = require("@/assets/images/icon.png");

export default function HomeScreen() {
  const [height, setHeight] = useState(0);
  const { t } = useTranslation();

  const indexRef = useRef(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [articles, setArticles] = useState<Article[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<Category>({
    name: t("all"),
    keywords: [],
  });

  const [refreshing, setRefreshing] = useState(false);
  const { settings, setSettings, saveSettings, resetSettings } =
    useContext(SettingsContext);

  const router = useRouter();
  const navigation = useNavigation<any>();
  const flatListRef = useRef<FlatList>(null);
  const insets = useSafeAreaInsets();
  const scrollEndTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [autoScroll, setAutoScroll] = useState(false);
  const [autoPlay, setAutoPlay] = useState(true);
  const [isLoaded, setIsLoaded] = useState(false);

  const [isFocused, setIsFocused] = useState(false);
  const { toggleSavedArticle } = useToggleSavedArticle();

  const sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, ms));

  const modalSettings: {
    text: string;
    value: any;
    onValueChange: (value: boolean) => void;
  }[] = [
    { text: t("autoScroll"), value: autoScroll, onValueChange: setAutoScroll },
    { text: t("autoPlay"), value: autoPlay, onValueChange: setAutoPlay },
  ];
  const modalActionButtons: {
    text: string;
    iconName: IoniconsIconName;
    onPress: () => void;
  }[] = [
    {
      text: "Open",
      iconName: "open-outline",
      onPress: async () => {
        openBrowserAsync(articles[activeIndex].url);
      },
    },
    {
      text: t("saved"),
      iconName: "bookmark",
      onPress: async () => {
        toggleSavedArticle(articles[activeIndex].id);
      },
    },
    {
      text: articles[activeIndex]?.source || "Source",
      iconName: "library-outline",
      onPress: async () => {
        router.push({
          pathname: "/article-list",
          params: {
            keywords: articles[activeIndex].source,
          },
        });
      },
    },
    {
      text: "Share",
      iconName: "share-outline",
      onPress: async () => {
        const url = articles[activeIndex].url;
        await Share.share({
          url: url,
          message: url,
        });
      },
    },
  ];

  const handleScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    // スクロール位置から現在のインデックスを計算
    indexRef.current =
      height > 0 ? Math.round(e.nativeEvent.contentOffset.y / height) : 0;
    setActiveIndex(indexRef.current);

    // 表示済みに追加
    const article = articles[indexRef.current];

    if (!article) return;

    addViewedArticleId(article.id);
  };

  const updateArticles = useCallback(
    async (useCache: boolean = true): Promise<Article[]> => {
      const hintArticles: Article[] = [
        {
          id: "1",
          title: t("hint1Title"),
          description: t("hint1Description"),
          imageUrl: appIcon,
          url: "rssscroll://settings",
          pubDate: "2026-05-10 15:30:00",
          summary: t("hint1Summary"),
          source: t("hintSource"),
        },
        {
          id: "2",
          title: t("hint2Title"),
          description: t("hint2Description"),
          imageUrl: appIcon,
          url: "rssscroll://feed",
          pubDate: "2026-05-10 15:30:00",
          summary: t("hint2Summary"),
          source: t("hintSource"),
        },
        {
          id: "3",
          title: t("hint3Title"),
          description: t("hint3Description"),
          imageUrl: appIcon,
          url: "rssscroll://settings",
          pubDate: "2026-05-10 15:30:00",
          summary: t("hint3Summary"),
          source: t("hintSource"),
        },
      ];

      const articlesData = await getRssArticles(
        useCache,
        settings,
        selectedCategory.name === t("all")
          ? undefined
          : selectedCategory.keywords,
      );

      const viewedArticleIds = await getViewedArticleIds();

      // 表示された記事を除外
      const unseenArticles = articlesData.filter(
        (article) => !viewedArticleIds.includes(article.id),
      );

      // スクロールせずにもう表示されてるので表示済みに追加
      if (unseenArticles.length > 0) {
        addViewedArticleId(unseenArticles[0].id);
      }

      setArticles(unseenArticles);

      // 一番上にスクロール
      try {
        flatListRef.current?.scrollToIndex({ animated: true, index: 0 });
      } catch (e) {
        console.log(e);
      }

      if (articlesData.length === 0) {
        setArticles(hintArticles);
      }

      if (unseenArticles.length === 0 && articlesData.length > 0) {
        Toast.show({
          type: "info",
          text1: t("noNewArticlesTitle"),
          text2: t("noNewArticlesMessage"),
          position: "bottom",
        });

        setArticles(articlesData);
      }

      // 最後までスクロールしたときのための記事を追加
      setArticles((prev) => [
        ...prev,
        {
          id: "0",
          title: t("allArticlesDisplayedTitle"),
          description: t("allArticlesDisplayedDescription"),
          imageUrl: appIcon,
          url: "",
          pubDate: new Date().toISOString(),
          summary: t("allArticlesDisplayedSummary"),
          source: t("hintSource"),
        },
      ]);
      return articlesData;
    },
    [selectedCategory, settings, t],
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);

    await updateArticles(false);

    setRefreshing(false);
  }, [updateArticles]);

  // 初回読み込み
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    onRefresh();
    (async () => {
      const savedAutoScroll = await AsyncStorage.getItem("autoScroll");
      const savedAutoPlay = await AsyncStorage.getItem("autoPlay");
      if (savedAutoScroll !== null) {
        setAutoScroll(JSON.parse(savedAutoScroll));
      }
      if (savedAutoPlay !== null) {
        setAutoPlay(JSON.parse(savedAutoPlay));
      }
      setIsLoaded(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ホームタブで再読み込み
  useEffect(() => {
    const unsubscribe = navigation.addListener("tabPress", (e: any) => {
      if (navigation.isFocused()) {
        onRefresh();
      }
    });
    return unsubscribe;
  }, [navigation, settings, onRefresh]);

  // カテゴリー変更で記事を更新
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    updateArticles(true);
  }, [selectedCategory, updateArticles]);

  // 自動スクロール
  useEffect(() => {
    if (!autoScroll) {
      if (Platform.OS === "android" || Platform.OS === "ios") {
        deactivateKeepAwake();
      }
      return;
    }

    Toast.show({
      type: "info",
      text1: t("autoScroll"),
      text2: t("autoScrollHint"),
      position: "bottom",
      onPress: () => setAutoScroll((prev) => !prev),
    });

    if (Platform.OS === "android" || Platform.OS === "ios") {
      activateKeepAwakeAsync();
    }

    const interval = setInterval(async () => {
      if (indexRef.current < articles.length - 1) {
        flatListRef.current?.scrollToIndex({
          animated: true,
          index: indexRef.current + 1,
        });
      } else {
        onRefresh();
      }
    }, 10000);

    return () => {
      if (Platform.OS === "android" || Platform.OS === "ios") {
        deactivateKeepAwake();
      }
      clearInterval(interval);
    };
  }, [t, autoScroll, articles.length, onRefresh]);

  // 自動スクロールと自動再生の状態を保存
  useEffect(() => {
    if (!isLoaded) return;
    AsyncStorage.setItem("autoScroll", JSON.stringify(autoScroll));
    AsyncStorage.setItem("autoPlay", JSON.stringify(autoPlay));
  }, [isLoaded, autoScroll, autoPlay]);

  // TV用
  useTVEventHandler?.((event) => {
    if (!isFocused) return;

    if (event.eventType === "select") {
      router.push(
        `/reader?url=${encodeURIComponent(articles[indexRef.current].url)}`,
      );
    } else if (event.eventType === "down") {
      if (indexRef.current >= articles.length - 1) return;

      flatListRef.current?.scrollToIndex({
        animated: true,
        index: indexRef.current + 1,
      });
    } else if (event.eventType === "up") {
      if (indexRef.current === 0) return;

      flatListRef.current?.scrollToIndex({
        animated: true,
        index: indexRef.current - 1,
      });
    } else if (event.eventType === "longDown") {
      if (indexRef.current >= articles.length - 1) return;

      flatListRef.current?.scrollToIndex({
        animated: true,
        index: indexRef.current + 1,
      });
    } else if (event.eventType === "longUp") {
      if (indexRef.current === 0) return;

      flatListRef.current?.scrollToIndex({
        animated: true,
        index: indexRef.current - 1,
      });
    } else if (event.eventType === "right") {
      if (autoScroll) {
        toggleSavedArticle(articles[indexRef.current].id);
        return;
      }

      setAutoScroll(true);
    } else if (event.eventType === "left") {
      setAutoScroll(false);
    }
  });

  return (
    <View
      style={{ flex: 1 }}
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      onFocus={() => {
        setIsFocused(true);
      }}
      onBlur={() => {
        setIsFocused(false);
      }}
    >
      {autoScroll ? (
        <Tabs.Screen options={{ tabBarStyle: { display: "none" } }} />
      ) : (
        <Tabs.Screen options={{ tabBarStyle: { display: "flex" } }} />
      )}

      <Stack.Screen options={{ headerShown: false }} />

      <SafeAreaView
        pointerEvents="box-none"
        style={{
          position: "absolute",
          zIndex: 100,
        }}
      >
        <CategoryPicker
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
        />
      </SafeAreaView>
      <FlatList
        data={articles}
        keyExtractor={(item) => item.id}
        pagingEnabled
        snapToInterval={height}
        getItemLayout={(_, index) => ({
          length: height,
          offset: height * index,
          index,
        })}
        snapToAlignment="start"
        disableIntervalMomentum
        showsVerticalScrollIndicator={false}
        decelerationRate="fast"
        renderItem={({ item, index }) => (
          <ReelCard
            article={item}
            height={height}
            modalVisible={modalVisible}
            setModalVisible={setModalVisible}
            active={activeIndex === index}
            autoPlay={autoPlay}
          />
        )}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            progressViewOffset={insets.top + 16}
          />
        }
        ref={flatListRef}
        onScroll={(e) => {
          if (Platform.OS !== "web") return;

          if (scrollEndTimerRef.current) {
            clearTimeout(scrollEndTimerRef.current);
          }

          scrollEndTimerRef.current = setTimeout(() => {
            handleScrollEnd(e);
          }, 500);
        }}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) =>
          Platform.OS !== "web" ? handleScrollEnd(e) : undefined
        }
      />

      <BottomModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
      >
        <ScrollView
          style={{
            // 余分なスペース出さないようにする
            flexGrow: 0,
          }}
          horizontal
        >
          {modalActionButtons.map((item, index) => (
            <View
              key={index}
              style={{
                borderRadius: 8,
                borderWidth: 1,
                width: 50,
                height: 50,
              }}
            >
              <TouchableOpacity
                style={{
                  alignItems: "center",
                  justifyContent: "center",
                }}
                onPress={() => {
                  setModalVisible(false);
                  item.onPress();
                }}
              >
                <Ionicons name={item.iconName} size={24} />
                <Text numberOfLines={1}>{item.text}</Text>
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>

        {modalSettings.map((item, index) => (
          <View key={index}>
            <Text>{item.text}</Text>
            <Switch value={item.value} onValueChange={item.onValueChange} />
          </View>
        ))}
      </BottomModal>
    </View>
  );
}
