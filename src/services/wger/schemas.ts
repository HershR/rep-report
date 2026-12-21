import { z } from "zod";

/**
 * Runtime shapes of the WGER responses the app reads - and only the fields the
 * mappers actually use, so WGER adding or dropping anything else never breaks
 * search. Unknown keys are stripped. Fields the mappers already tolerate being
 * absent are `nullish`; a payload that fails these is a `WgerSchemaError`.
 */

/** A muscle or piece of equipment, expanded by `/exerciseinfo/`. */
const wgerNamedEntitySchema = z.object({
  id: z.number(),
  name: z.string().nullish(),
  /** Muscles only; "" where WGER has no English name. */
  name_en: z.string().nullish(),
});

/** An expanded entity, or a bare id where WGER didn't expand it. */
const wgerEntityRefSchema = z.union([wgerNamedEntitySchema, z.number()]);

const wgerCategorySchema = z.object({
  id: z.number(),
  name: z.string().nullish(),
});

const wgerTranslationSchema = z.object({
  language: z.number(),
  name: z.string().nullish(),
  description: z.string().nullish(),
});

const wgerImageSchema = z.object({
  image: z.string(),
  is_main: z.boolean().nullish(),
});

export const wgerExerciseInfoSchema = z.object({
  id: z.number().int(),
  name: z.string().nullish(),
  description: z.string().nullish(),
  category: z.union([wgerCategorySchema, z.number()]).nullish(),
  muscles: z.array(wgerEntityRefSchema).nullish(),
  muscles_secondary: z.array(wgerEntityRefSchema).nullish(),
  equipment: z.array(wgerEntityRefSchema).nullish(),
  images: z.array(wgerImageSchema).nullish(),
  translations: z.array(wgerTranslationSchema).nullish(),
});

export const wgerExerciseInfoListSchema = z.object({
  count: z.number().nullish(),
  next: z.string().nullish(),
  previous: z.string().nullish(),
  results: z.array(wgerExerciseInfoSchema),
});

export type WgerNamedEntity = z.infer<typeof wgerNamedEntitySchema>;
export type WgerCategory = z.infer<typeof wgerCategorySchema>;
export type WgerTranslation = z.infer<typeof wgerTranslationSchema>;
export type WgerImage = z.infer<typeof wgerImageSchema>;
export type WgerExerciseInfo = z.infer<typeof wgerExerciseInfoSchema>;
export type WgerExerciseInfoList = z.infer<typeof wgerExerciseInfoListSchema>;
