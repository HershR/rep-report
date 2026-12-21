import { useRouter, type Href } from "expo-router";
import { Pencil, Ruler, Settings, Weight } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { CustomScreen, ListRow } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { EditProfileDialog } from "@/features/profile/components/EditProfileDialog";
import { useProfileSummary } from "@/features/profile/hooks/useProfileSummary";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View className="border-border bg-card h-[72px] flex-1 justify-between rounded-lg border p-3">
      <Text variant="microLabel">{label.toUpperCase()}</Text>
      <Text variant="numeral" className="text-[21px]" numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

export default function ProfileScreen() {
  const router = useRouter();
  const summary = useProfileSummary();
  const [editOpen, setEditOpen] = useState(false);

  return (
    <CustomScreen scroll contentContainerStyle={{ paddingBottom: 24 }}>
      <View className="h-9 flex-row items-center justify-between">
        <Text variant="screenTitle">Profile</Text>
        <Button
          variant="ghost"
          className="-mr-2.5 h-9 px-2.5"
          accessibilityLabel="Edit profile"
          onPress={() => setEditOpen(true)}
        >
          <Icon as={Pencil} className="text-text-3 size-4" />
          <Text className="text-text-3 text-[13px] font-semibold">Edit</Text>
        </Button>
      </View>

      {summary.isLoading ? (
        <View className="mt-4 gap-4">
          <Skeleton className="h-14 w-52" />
          <Skeleton className="h-[72px] w-full" />
        </View>
      ) : (
        <>
          <View className="mt-4 flex-row items-center gap-3.5">
            <View className="border-border-strong bg-surface-raised size-14 items-center justify-center rounded-full border">
              <Text variant="numeral" className="text-primary text-[18px]">
                {summary.initials}
              </Text>
            </View>
            <View className="flex-1 gap-1">
              <Text className="text-[19px] font-bold tracking-tight">
                {summary.displayName}
              </Text>
              <Text variant="microLabel">{summary.memberSince}</Text>
            </View>
          </View>

          <View className="mt-4 flex-row gap-2">
            <Stat label="Age" value={summary.age} />
            <Stat label="Weight" value={summary.weight} />
            <Stat label="Height" value={summary.height} />
          </View>
        </>
      )}

      <View className="mt-6">
        <Text variant="sectionLabel" className="mb-2.5">
          BODY
        </Text>
        <ListRow
          icon={Weight}
          label="Weight history"
          value={summary.weightChange}
          onPress={() => router.push("/profile/weight-history" as Href)}
        />
        <ListRow
          icon={Ruler}
          label="Height history"
          onPress={() => router.push("/profile/height-history" as Href)}
        />
        <ListRow
          icon={Ruler}
          label="Body measurements"
          onPress={() => router.push("/profile/measurements" as Href)}
        />
      </View>

      <View className="mt-6">
        <Text variant="sectionLabel" className="mb-2.5">
          PREFERENCES
        </Text>
        <ListRow
          icon={Settings}
          label="Settings"
          value={summary.units}
          onPress={() => router.push("/settings" as Href)}
        />
      </View>

      <EditProfileDialog open={editOpen} onOpenChange={setEditOpen} />
    </CustomScreen>
  );
}
