export type PersonalRecordEntry = {
  weight: number | null;
  reps: number | null;
  volume: number | null;
  achievedAt: string;
  workoutSessionId: string;
};

export type EstimatedOneRepMaxEntry = PersonalRecordEntry & {
  estimatedOneRepMaxKg: number;
};

export type ExercisePersonalRecords = {
  exerciseId: string;
  /** Heaviest weighted set; on a tie in weight, the one with more reps. */
  heaviestWeight: PersonalRecordEntry | null;
  bestSetVolume: PersonalRecordEntry | null;
  bestSessionVolume: PersonalRecordEntry | null;
  /**
   * Most reps in a bodyweight set (no weight logged). Weighted sets are left
   * out: a light back-off set would otherwise out-rep the real working sets.
   */
  mostReps: PersonalRecordEntry | null;
  /** Best estimated 1RM (Epley), and the set it was estimated from. */
  bestEstimated1RM: EstimatedOneRepMaxEntry | null;
};

export type ExercisePersonalRecordsSummary = ExercisePersonalRecords & {
  exerciseName: string;
  exerciseCategory: string | null;
};

export type SetPrResult = {
  exerciseName: string;
  /**
   * The set is the new heaviest set: heavier than any before, or as heavy
   * with more reps (then `isRepsPr` is set too).
   */
  isWeightPr: boolean;
  /**
   * More reps than the record it is measured against: the heaviest set it
   * ties in weight, or - for a bodyweight set - the most bodyweight reps.
   */
  isRepsPr: boolean;
  weightKg: number | null;
  reps: number | null;
};

/** One finished session of an exercise, as the progress chart plots it. */
export type ExerciseSessionPoint = {
  /** Epoch ms of the session's completedAt — the chart x value. */
  t: number;
  /** Heaviest weighted set, in kg; 0 when the session had none. */
  maxWeightKg: number;
  sessionVolumeKg: number;
  /** Best estimated 1RM (Epley) across the session's weighted sets, in kg. */
  maxEpleyKg: number;
  /** Most reps in a bodyweight set; 0 when the session had none. */
  maxBodyweightReps: number;
};
