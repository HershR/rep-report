import { Image as ExpoImage } from "expo-image";
import { View } from "react-native";

import { ChoiceChip } from "@/components/common";
import { Text } from "@/components/ui/text";
import type { TrackingType } from "@/db/schema";
import { ExerciseChipGroup } from "@/features/exercises/components/detail/ExerciseChipGroup";
import { TRACKING_TYPE_OPTIONS } from "@/features/exercises/tracking";
import type { ExerciseDetail } from "@/features/exercises/types";

const blurhash =
  "|rF?hV%2WCj[ayj[a|j[az_NaeWBj@ayfRayfQfQM{M|azj[azf6fQfQfQIpWXofj[ayj[j[fQayWCoeoeaya}j[ayfQa{oLj?j[WVj[ayayj[fQoff7azayj[ayj[j[ayofayayayj[fQj[ayayj[ayfjj[j[ayjuayj[";

type ExerciseHowToProps = {
  exercise: ExerciseDetail;
  /**
   * Only for exercises on the device; the choice changes how their sets are
   * entered, recorded and charted. Null hides the picker.
   */
  onChangeTrackingType: ((trackingType: TrackingType) => void) | null;
};

/** The "How to" tab: picture, description, muscles and the tracking picker. */
export function ExerciseHowTo({
  exercise,
  onChangeTrackingType,
}: ExerciseHowToProps) {
  return (
    <View className="gap-4 pt-2">
      {exercise.imageUrl ? (
        // Light ground on purpose: WGER drawings are black line art on
        // transparency and vanish against the dark theme.
        <View className="border-border bg-neutral-200 overflow-hidden rounded-lg border">
          <ExpoImage
            source={{ uri: exercise.imageUrl }}
            style={{ width: "100%", aspectRatio: 16 / 10 }}
            contentFit={"contain"}
            placeholder={blurhash}
          />
        </View>
      ) : null}

      {exercise.description ? (
        <Text variant="body">{exercise.description}</Text>
      ) : null}

      <View className="gap-3">
        <ExerciseChipGroup title="Equipment" items={exercise.equipment} />
        <ExerciseChipGroup
          title="Primary muscles"
          items={exercise.primaryMuscles}
        />
        <ExerciseChipGroup
          title="Secondary muscles"
          items={exercise.secondaryMuscles}
        />
      </View>

      {onChangeTrackingType ? (
        <View className="gap-2.5">
          <Text variant="sectionLabel">TRACK AS</Text>
          <View className="flex-row flex-wrap gap-2">
            {TRACKING_TYPE_OPTIONS.map((option) => (
              <ChoiceChip
                key={option.value}
                label={option.label}
                selected={exercise.trackingType === option.value}
                onPress={() => onChangeTrackingType(option.value)}
              />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
