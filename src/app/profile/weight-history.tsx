import { CustomScreen, ScreenHeader } from "@/components/common";
import { MeasurementLog } from "@/features/measurements/components/MeasurementLog";

export default function WeightHistoryScreen() {
  return (
    <CustomScreen scroll contentContainerStyle={{ gap: 16 }}>
      <ScreenHeader title="Weight" />
      <MeasurementLog type="weight" chartLabel="Body weight" />
    </CustomScreen>
  );
}
