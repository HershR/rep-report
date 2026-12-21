import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";

type NoExercisesAlertProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Finish was pressed on a workout with no exercises. */
export function NoExercisesAlert({
  open,
  onOpenChange,
}: NoExercisesAlertProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Add at least one exercise</AlertDialogTitle>
          <AlertDialogDescription>
            Workout needs one exercise before completing.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button onPress={() => onOpenChange(false)}>
            <Text>OK</Text>
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type FinishCleanupDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What is left unlogged, from `finishCleanup`. */
  summary: string;
  /** Finish, dropping unticked sets and empty exercises. */
  onDiscard: () => void;
  /** Finish with everything as it is. */
  onKeep: () => void;
};

/** Finish was pressed with unticked sets or empty exercises left. */
export function FinishCleanupDialog({
  open,
  onOpenChange,
  summary,
  onDiscard,
  onKeep,
}: FinishCleanupDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Clean up before finishing?</AlertDialogTitle>
          <AlertDialogDescription>
            {`${summary} Discard them, or keep everything?`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="outline" onPress={() => onOpenChange(false)}>
            <Text>Cancel</Text>
          </Button>
          <Button
            variant="destructive"
            onPress={() => {
              onOpenChange(false);
              onDiscard();
            }}
          >
            <Text>Discard</Text>
          </Button>
          <Button
            onPress={() => {
              onOpenChange(false);
              onKeep();
            }}
          >
            <Text>Keep everything</Text>
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
