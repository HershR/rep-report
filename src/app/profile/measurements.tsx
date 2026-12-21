import { useRouter } from "expo-router";
import { View } from "react-native";

import { CustomScreen, ListRow, ScreenHeader } from "@/components/common";
import { useLatestMeasurements } from "@/features/measurements/hooks/useMeasurements";
import { latestLengthText } from "@/features/measurements/measurementInput";
import {
  BODY_MEASUREMENT_TYPES,
  MEASUREMENT_LABELS,
} from "@/features/measurements/types";
import { useAppSettings } from "@/features/settings/hooks/useAppSettings";

export default function BodyMeasurementsScreen() {
  const router = useRouter();
  const { heightUnit } = useAppSettings();
  const { latest } = useLatestMeasurements();

  return (
    <CustomScreen scroll contentContainerStyle={{ gap: 16 }}>
      <ScreenHeader title="Body measurements" />

      <View>
        {BODY_MEASUREMENT_TYPES.map((type) => (
          <ListRow
            key={type}
            label={MEASUREMENT_LABELS[type]}
            value={latestLengthText(latest[type]?.value, heightUnit)}
            onPress={() =>
              router.push({
                pathname: "/profile/measurements/[type]",
                params: { type },
              })
            }
          />
        ))}
      </View>
    </CustomScreen>
  );
}
