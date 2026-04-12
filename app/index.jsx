import { Redirect } from "expo-router";

/** App entry: unauthenticated flow starts at the marketing / login hub. */
export default function Index() {
  return <Redirect href="/(auth)/Start" />;
}
