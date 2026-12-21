import { useLocalSearchParams, useRouter } from "expo-router";

import { CustomScreen, ErrorState, ScreenHeader } from "@/components/common";
import { MeasurementLog } from "@/features/measurements/components/MeasurementLog";
import {
  isBodyMeasurementType,
  MEASUREMENT_LABELS,
} from "@/features/measurements/types";

export default function BodyMeasurementTypeScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ type: string }>();
  // A deep link can carry anything here; only circumferences belong on this
  // screen (weight and height have their own, with their own units).
  const type = isBodyMeasurementType(params.type) ? params.type : null;

  if (!type) {
    return (
      <CustomScreen scroll contentContainerStyle={{ gap: 16 }}>
        <ScreenHeader title="Body measurements" />
        <ErrorState
          title="That measurement doesn't exist"
          actions={[
            {
              label: "All measurements",
              onPress: () => router.replace("/profile/measurements"),
            },
          ]}
        />
      </CustomScreen>
    );
  }

  const label = MEASUREMENT_LABELS[type];
  return (
    <CustomScreen scroll contentContainerStyle={{ gap: 16 }}>
      <ScreenHeader title={label} />
      <MeasurementLog type={type} chartLabel={label} />
    </CustomScreen>
  );
}
