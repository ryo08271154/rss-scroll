import * as BackgroundTask from "expo-background-task";
import { router } from "expo-router";

import * as TaskManager from "expo-task-manager";
import { useEffect, useState } from "react";
import { AppState, Button, Text } from "react-native";

export default function LabsScreen() {
  const [BackgroundTaskStatus, setBackgroundTaskStatus] =
    useState<BackgroundTask.BackgroundTaskStatus | null>(null);
  const [isRegistered, setIsRegistered] = useState(false);

  AppState.addEventListener("change", async (state) => {
    if (state === "background") {
      const result = await BackgroundTask.triggerTaskWorkerForTestingAsync();

      console.log(result);
      console.log(await BackgroundTask.getStatusAsync());
      console.log(
        await TaskManager.isTaskRegisteredAsync("ARTICLE_NOTIFICATIONS_TASK"),
      );
      console.log(TaskManager.isTaskDefined("ARTICLE_NOTIFICATIONS_TASK"));
    }
  });
  useEffect(() => {
    (async () => {
      setBackgroundTaskStatus(await BackgroundTask.getStatusAsync());
      setIsRegistered(
        await TaskManager.isTaskRegisteredAsync("ARTICLE_NOTIFICATIONS_TASK"),
      );
    })();
  }, []);
  return (
    <>
      <Text>test</Text>
      <Text>
        BackgroundTaskStatus: {BackgroundTaskStatus}
        {"\n"}IsRegistered: {isRegistered ? "true" : "false"}
      </Text>
      <Button title="app" onPress={() => router.push("/(tabs)/app")} />
      <Button title="licenses" onPress={() => router.push("/licenses")} />
    </>
  );
}
