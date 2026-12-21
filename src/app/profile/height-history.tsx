import { CustomScreen, ScreenHeader } from "@/components/common";
import { MeasurementLog } from "@/features/measurements/components/MeasurementLog";

export default function HeightHistoryScreen() {
  return (
    <CustomScreen scroll contentContainerStyle={{ gap: 16 }}>
      <ScreenHeader title="Height" />
      <MeasurementLog type="height" />
    </CustomScreen>
  );
}
