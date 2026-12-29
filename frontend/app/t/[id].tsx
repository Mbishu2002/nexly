import { Redirect, useLocalSearchParams } from "expo-router";

/** The invite link teachers share: their public profile. */
export default function Invite() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={`/teacher/${id}`} />;
}
