import { getSharedPayloads } from "expo-sharing";

export async function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}) {
  const payloads = getSharedPayloads();
  try {
    if (new URL(path).hostname === "expo-sharing") {
      return `/settings?url=${encodeURIComponent(payloads.map((payload) => payload.value)[0])}`;
    }
    return path;
  } catch {
    return "/";
  }
}
