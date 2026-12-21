import { CustomScreen, ScreenHeader } from "@/components/common";
import { PlateCalculator } from "@/features/plate-calculator/components/PlateCalculator";
import { useAppSettings } from "@/features/settings/hooks/useAppSettings";

export default function PlateCalculatorScreen() {
  const { weightUnit } = useAppSettings();

  return (
    <CustomScreen scroll contentContainerStyle={{ gap: 16 }}>
      <ScreenHeader title="Plate calculator" />
      <PlateCalculator weightUnit={weightUnit} />
    </CustomScreen>
  );
}
