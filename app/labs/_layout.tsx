import { Stack } from "expo-router";

export default function LabsLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: "Labs" }} />
    </Stack>
  );
}
