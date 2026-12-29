import { ThemeContext } from "@/context/ThemeContext";
import { useToggleSavedArticle } from "@/hooks/useToggleSavedArticle";
import { Article } from "@/types/article";
import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { ImageBackground } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useContext, useEffect, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import {
  Directions,
  Gesture,
  GestureDetector,
} from "react-native-gesture-handler";
import MediaPlayer from "./MediaPlayer";

const styles = StyleSheet.create({
  card: {
    justifyContent: "flex-end",
    padding: 24,
  },
  gradient: {
    ...StyleSheet.absoluteFill,
  },
  source: { fontSize: 14, marginBottom: 8 },
  title: { fontSize: 30, fontWeight: "bold", marginBottom: 12 },
  description: { fontSize: 20 },
  summary: { fontSize: 18 },
});

type Props = {
  article: Article;
  height: number;
  modalVisible: boolean;
  setModalVisible: (visible: boolean) => void;
  active: boolean;
  autoPlay: boolean;
};
export default function ReelCard({
  article,
  height,
  modalVisible,
  setModalVisible,
  active,
  autoPlay,
}: Props) {
  const c = useContext(ThemeContext);
  const router = useRouter();
  const { toggleSavedArticle } = useToggleSavedArticle();
  const [canPlay, setCanPlay] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);

  const nativeGesture = Gesture.Native();

  const singleTap = Gesture.Tap()
    .runOnJS(true)
    .numberOfTaps(1)
    .onEnd(() => {
      router.push(`/reader?url=${encodeURIComponent(article.url)}`);
    });

  const doubleTap = Gesture.Tap()
    .runOnJS(true)
    .numberOfTaps(2)
    .onEnd(async () => {
      toggleSavedArticle(article.id);
    });

  const longPress = Gesture.LongPress()
    .runOnJS(true)
    .maxDistance(400)
    .onStart(() => {
      setModalVisible(true);
    });

  const swipeLeft = Gesture.Fling()
    .runOnJS(true)
    .direction(Directions.LEFT)
    .onStart(() => {
      Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Gesture_Start);
      router.push({
        pathname: "/article-list",
        params: {
          keywords: article.source,
        },
      });
    });

  // 優先順位
  const composed = Gesture.Simultaneous(
    nativeGesture,
    Gesture.Exclusive(
      swipeLeft,
      Gesture.Exclusive(longPress, doubleTap, singleTap),
    ),
  );

  useEffect(() => {
    // アプリを閉じている間再生されないようにする
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        setCanPlay(true);
      } else if (state === "background") {
        setCanPlay(false);
      }
    });
  }, []);

  return (
    <GestureDetector gesture={composed}>
      <View style={[{ height }]}>
        <ImageBackground
          source={article.imageUrl}
          style={[styles.card, { height }]}
          contentFit="cover"
          cachePolicy="memory-disk"
        >
          <LinearGradient
            colors={c.gradientColors}
            locations={[0.4, 1]}
            style={styles.gradient}
          />

          {article.mediaUrl && active && canPlay && (isPlaying || autoPlay) ? (
            <GestureDetector
              gesture={Gesture.Native().blocksExternalGesture(
                singleTap,
                doubleTap,
                swipeLeft,
                longPress,
              )}
            >
              <MediaPlayer uri={article.mediaUrl} />
            </GestureDetector>
          ) : null}

          <Text style={[styles.source, { color: c.source }]}>
            {article.source}
            {article.pubDate
              ? ` · ${new Date(article.pubDate).toLocaleString()}`
              : ""}
          </Text>
          <Text style={[styles.title, { color: c.text }]}>{article.title}</Text>
          <Text style={[styles.summary, { color: c.text }]}>
            {article.summary}
          </Text>
          <Text style={[styles.description, { color: c.text }]}>
            {article.description}
          </Text>

          {article?.mediaUrl && !autoPlay ? (
            <GestureDetector
              gesture={Gesture.Native().blocksExternalGesture(
                singleTap,
                doubleTap,
                swipeLeft,
                longPress,
              )}
            >
              <Pressable
                style={{
                  zIndex: 2,
                }}
                onPress={() => {
                  setIsPlaying(!isPlaying);
                }}
              >
                {!isPlaying ? (
                  <Ionicons name="play" size={16} />
                ) : (
                  <Ionicons name="stop" size={16} />
                )}
              </Pressable>
            </GestureDetector>
          ) : null}
        </ImageBackground>
      </View>
    </GestureDetector>
  );
}
