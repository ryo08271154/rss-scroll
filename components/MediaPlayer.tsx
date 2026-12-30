import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import WebView from "react-native-webview";

type Props = {
  uri: string;
};

export default function MediaPlayer({ uri }: Props) {
  const insets = useSafeAreaInsets();
  //カテゴリーピッカーの部分空ける
  const marginTop = insets.top + 16;

  function getEmbedUrl() {
    let videoId: string | null;
    const url = new URL(uri);

    if (url.hostname === "www.youtube.com") {
      videoId = url.pathname.split("/")[2];
      if (!videoId) return;
      return `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1`;
    }
    return uri;
  }

  const embedUrl = getEmbedUrl();

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, shrink-to-fit=no">
        <style>
          html, body {
            width: 100%;
            height: 100%;
            margin: 0;
          }

          iframe {
            width: 100%;
            height: 100%;
          }
        </style>
      </head>
      <body>
        <iframe src="${embedUrl}" allow="autoplay"></iframe>
      </body>
    </html>
  `;

  if (Platform.OS === "web") {
    return (
      <div
        style={{ flex: 1, marginTop, zIndex: 100 }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
  return (
    <WebView
      style={{ flex: 1, marginTop }}
      source={{
        html,
        baseUrl: "https://rss-scroll.vercel.app/",
      }}
      allowsFullscreenVideo
      mediaPlaybackRequiresUserAction={false}
    />
  );
}
