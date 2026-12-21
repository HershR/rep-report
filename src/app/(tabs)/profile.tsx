import DateTimePicker, {
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { format } from "date-fns";
import { useRouter, type Href } from "expo-router";
import { Pencil, Ruler, Settings, Weight } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { CustomScreen, ListRow } from "@/components/common";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useMeasurements } from "@/features/measurements/hooks/useMeasurements";
import { useAppSettings } from "@/features/profile/hooks/useAppSettings";
import { useProfile } from "@/features/profile/hooks/useProfile";
import {
  ageOn,
  formatDateOfBirth,
  parseDateOfBirth,
} from "@/features/profile/utils/dateOfBirth";
import { useWorkoutActivity } from "@/features/workouts/hooks/useWorkoutActivity";
import { useToday } from "@/hooks/useToday";
import { toDisplayHeightCm, toDisplayWeight, weightToText } from "@/lib/units";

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
  const {
    profile,
    saveProfile,
    isSaving,
    isLoading: profileLoading,
  } = useProfile();
  const { weightUnit, heightUnit } = useAppSettings();
  const { latest: latestWeight, history: weightHistory } =
    useMeasurements("weight");
  const { latest: latestHeight } = useMeasurements("height");
  const { dailyTotals } = useWorkoutActivity();
  const today = useToday();

  const [editOpen, setEditOpen] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState<Date | null>(null);
  const [showDobPicker, setShowDobPicker] = useState(false);

  const openEdit = () => {
    setDisplayName(profile?.displayName ?? "");
    setDateOfBirth(parseDateOfBirth(profile?.dateOfBirth));
    setShowDobPicker(false);
    setEditOpen(true);
  };

  const onChangeDob = (event: DateTimePickerEvent, selected?: Date) => {
    if (event.type === "dismissed") {
      setShowDobPicker(false);
      return;
    }
    if (!selected) return;
    setDateOfBirth(selected);
    setShowDobPicker(false);
  };

  const onSaveProfile = async () => {
    if (!displayName.trim()) return;
    await saveProfile({
      displayName: displayName.trim(),
      dateOfBirth: dateOfBirth ? formatDateOfBirth(dateOfBirth) : null,
    });
    setEditOpen(false);
  };

  const initials =
    (profile?.displayName ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "—";

  const sessionTotal = dailyTotals.reduce(
    (total, day) => total + day.sessionCount,
    0,
  );

  const memberSince = profile?.createdAt
    ? [
        `TRAINING SINCE ${format(new Date(profile.createdAt), "MMM yyyy").toUpperCase()}`,
        sessionTotal > 0
          ? `${sessionTotal} SESSION${sessionTotal === 1 ? "" : "S"}`
          : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "SET UP YOUR PROFILE";

  const storedDob = parseDateOfBirth(profile?.dateOfBirth);
  const ageText = storedDob ? String(ageOn(storedDob, today)) : "—";

  const weightText = latestWeight
    ? `${weightToText(latestWeight.value, weightUnit)} ${weightUnit}`
    : "—";

  const previousWeight = weightHistory.at(-2) ?? null;
  const weightChangeText =
    latestWeight && previousWeight
      ? (() => {
          const change =
            toDisplayWeight(latestWeight.value, weightUnit) -
            toDisplayWeight(previousWeight.value, weightUnit);
          const rounded = Math.round(change * 10) / 10;
          if (rounded === 0) return undefined;
          return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded)} ${weightUnit}`;
        })()
      : undefined;

  const heightText = latestHeight
    ? toDisplayHeightCm(latestHeight.value, heightUnit)
    : "—";

  return (
    <CustomScreen scroll contentContainerStyle={{ paddingBottom: 24 }}>
      <View className="h-9 flex-row items-center justify-between">
        <Text variant="screenTitle">Profile</Text>
        <Button
          variant="ghost"
          className="-mr-2.5 h-9 px-2.5"
          accessibilityLabel="Edit profile"
          onPress={openEdit}
        >
          <Icon as={Pencil} className="text-text-3 size-4" />
          <Text className="text-text-3 text-[13px] font-semibold">Edit</Text>
        </Button>
      </View>

      {profileLoading ? (
        <View className="mt-4 gap-4">
          <Skeleton className="h-14 w-52" />
          <Skeleton className="h-[72px] w-full" />
        </View>
      ) : (
        <>
          <View className="mt-4 flex-row items-center gap-3.5">
            <View className="border-border-strong bg-surface-raised size-14 items-center justify-center rounded-full border">
              <Text variant="numeral" className="text-primary text-[18px]">
                {initials}
              </Text>
            </View>
            <View className="flex-1 gap-1">
              <Text className="text-[19px] font-bold tracking-tight">
                {profile?.displayName ?? "Your name"}
              </Text>
              <Text variant="microLabel">{memberSince}</Text>
            </View>
          </View>

          <View className="mt-4 flex-row gap-2">
            <Stat label="Age" value={ageText} />
            <Stat label="Weight" value={weightText} />
            <Stat label="Height" value={heightText} />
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
          value={weightChangeText}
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
          value={`${weightUnit} · ${heightUnit}`}
          onPress={() => router.push("/settings" as Href)}
        />
      </View>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit profile</DialogTitle>
          </DialogHeader>

          <View className="gap-4">
            <View className="gap-2">
              <Label>What should we call you?</Label>
              <Input
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Display name"
              />
            </View>

            <View className="gap-2">
              <Label>Date of birth (optional)</Label>
              <Button variant="outline" onPress={() => setShowDobPicker(true)}>
                <Text>
                  {dateOfBirth
                    ? format(dateOfBirth, "PPP")
                    : "Set date of birth"}
                </Text>
              </Button>
              {showDobPicker ? (
                <DateTimePicker
                  mode="date"
                  value={dateOfBirth ?? new Date(2000, 0, 1)}
                  onChange={onChangeDob}
                />
              ) : null}
            </View>
          </View>

          <DialogFooter>
            <Button variant="outline" onPress={() => setEditOpen(false)}>
              <Text>Cancel</Text>
            </Button>
            <Button loading={isSaving} onPress={() => void onSaveProfile()}>
              <Text>Save</Text>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </CustomScreen>
  );
}
