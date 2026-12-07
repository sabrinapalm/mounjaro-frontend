import { type FormEvent, useState } from 'react';
import { LuGoal } from 'react-icons/lu';
import { Input } from '../../../../shared/components/ui/input';
import { Label } from '../../../../shared/components/ui/label';
import { useUnitSettings } from '../../../../shared/hooks/useUnitSettings';
import { useProfileContext } from '../../../profile';
import './EditGoalWeightModal.css';
import { Button } from '../../../../shared/components/Button';
import { EntryDialog } from '../../../../shared/components/modals/EntryDialog';

interface EditGoalWeightModalProps {
  open: boolean;
  currentGoalWeight: number;
  isSubmitting?: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (goalWeight: number) => Promise<void>;
}

interface EditGoalWeightModalContentProps {
  currentGoalWeight: number;
  isSubmitting: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (goalWeight: number) => Promise<void>;
}

const EditGoalWeightModalContent = ({
  currentGoalWeight,
  isSubmitting,
  error,
  onClose,
  onSubmit,
}: EditGoalWeightModalContentProps) => {
  const { unitSystem } = useProfileContext();
  const { weightUnit, displayWeightFromKg, normalizeWeightToKg } = useUnitSettings(unitSystem);

  const [goalWeight, setGoalWeight] = useState(() => displayWeightFromKg(currentGoalWeight));
  const [localError, setLocalError] = useState<string | null>(null);

  const handleClose = () => {
    if (isSubmitting) {
      return;
    }

    setLocalError(null);
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!goalWeight.trim()) {
      setLocalError('Goal weight is required.');
      return;
    }

    const parsedGoalWeight = Number(goalWeight);

    if (Number.isNaN(parsedGoalWeight) || parsedGoalWeight <= 0) {
      setLocalError('Please enter a valid goal weight.');
      return;
    }

    const goalWeightInKg = normalizeWeightToKg(parsedGoalWeight);

    if (!goalWeightInKg || goalWeightInKg <= 0) {
      setLocalError('Please enter a valid goal weight.');
      return;
    }

    setLocalError(null);

    try {
      await onSubmit(goalWeightInKg);
    } catch (submitError) {
      setLocalError(
        submitError instanceof Error ? submitError.message : 'Could not update goal weight.'
      );
    }
  };

  return (
    <EntryDialog
      open
      title='Edit goal weight'
      description='Update your target weight and Tracksy will recalculate your progress'
      icon={<LuGoal size={32} />}
      closeLabel='Close edit goal modal'
      isSubmitting={isSubmitting}
      backdropClassName='edit-goal-modal-layer'
      dialogClassName='edit-goal-modal'
      headerClassName='edit-goal-modal__header'
      iconClassName='edit-goal-modal__icon'
      titleClassName='edit-goal-modal__title'
      descriptionClassName='edit-goal-modal__description'
      onClose={handleClose}
    >
      <form className='edit-goal-modal__form' onSubmit={handleSubmit}>
        <Label className='edit-goal-modal__field' htmlFor='goal-weight'>
          <span className='edit-goal-modal__label'>Goal weight</span>

          <div className='edit-goal-modal__input-with-unit'>
            <Input
              id='goal-weight'
              className='edit-goal-modal__input edit-goal-modal__input--with-unit'
              type='number'
              min='1'
              step='0.1'
              value={goalWeight}
              onChange={(event) => {
                setGoalWeight(event.target.value);
                setLocalError(null);
              }}
              placeholder={unitSystem === 'metric' ? '65' : '143'}
              disabled={isSubmitting}
              required
            />

            <span className='edit-goal-modal__unit'>{weightUnit}</span>
          </div>
        </Label>

        {(localError || error) && <p className='edit-goal-modal__error'>{localError || error}</p>}

        <footer className='edit-goal-modal__footer'>
          <Button
            variant='solid'
            color='primary'
            size='lg'
            fullWidth
            isLoading={isSubmitting}
            icon={<LuGoal size={20} />}
            type='submit'
          >
            {isSubmitting ? 'Saving...' : 'Save Goal'}
          </Button>
          <Button variant='text' color='muted' onClick={handleClose} disabled={isSubmitting}>
            Cancel
          </Button>
        </footer>
      </form>
    </EntryDialog>
  );
};

export const EditGoalWeightModal = ({
  open,
  currentGoalWeight,
  isSubmitting = false,
  error,
  onClose,
  onSubmit,
}: EditGoalWeightModalProps) => {
  if (!open) {
    return null;
  }

  return (
    <EditGoalWeightModalContent
      key={currentGoalWeight}
      currentGoalWeight={currentGoalWeight}
      isSubmitting={isSubmitting}
      error={error}
      onClose={onClose}
      onSubmit={onSubmit}
    />
  );
};
