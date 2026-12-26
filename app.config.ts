import { ConfigContext } from "expo/config";

module.exports = ({ config }: ConfigContext) => {
  return {
    ...config,
    extra: {
      ...config.extra,
      date: new Date()
        .toLocaleString("sv-SE", { timeZone: "Asia/Tokyo" })
        .replaceAll(":", "")
        .replaceAll(" ", "-"),
    },
  };
};
