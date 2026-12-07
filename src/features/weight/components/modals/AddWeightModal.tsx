import '../../../../shared/components/modals/entryDialog.css';
import { type FormEvent, useState } from 'react';
import { FiActivity } from 'react-icons/fi';
import { Input } from '../../../../shared/components/ui/input';
import { Label } from '../../../../shared/components/ui/label';
import { useUnitSettings } from '../../../../shared/hooks/useUnitSettings';
import type { CreateWeightInput } from '../../../../shared/types';
import {
  createDateTimeFromDateAndTimeValue,
  getCurrentTimeValue,
  getTodayDateValue,
} from '../../../../shared/utils/dateHelpers';
import { useProfile } from '../../../profile/ProfileContext';
import './AddWeightModal.css';
import { Button } from '../../../../shared/components/Button';
import { DateField } from '../../../../shared/components/DateField';
import { EntryDialog } from '../../../../shared/components/modals/EntryDialog';
import { TimeField } from '../../../../shared/components/TimeField';

interface AddWeightModalProps {
  open: boolean;
  isSubmitting?: boolean;
  error?: string | null;
  onClose: () => void;
  onWeightAdded: (weight: CreateWeightInput) => Promise<void>;
}

export const AddWeightModal = ({
  open,
  isSubmitting = false,
  error,
  onClose,
  onWeightAdded,
}: AddWeightModalProps) => {
  const { unitSystem } = useProfile();
  const { weightUnit, normalizeWeightToKg } = useUnitSettings(unitSystem);

  const [date, setDate] = useState<string>(getTodayDateValue());
  const [time, setTime] = useState<string>(getCurrentTimeValue());
  const [weight, setWeight] = useState<string>('');
  const [localError, setLocalError] = useState<string | null>(null);

  const resetForm = () => {
    setDate(getTodayDateValue());
    setTime(getCurrentTimeValue());
    setWeight('');
    setLocalError(null);
  };

  const handleClose = () => {
    if (isSubmitting) {
      return;
    }

    setLocalError(null);
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError(null);

    if (!date || !time || !weight) {
      setLocalError('Please enter date, time and weight.');
      return;
    }

    const parsedWeight = Number(weight);

    if (Number.isNaN(parsedWeight) || parsedWeight <= 0) {
      setLocalError('Please enter a valid weight.');
      return;
    }

    const weightInKg = normalizeWeightToKg(parsedWeight);

    if (!weightInKg || weightInKg <= 0) {
      setLocalError('Please enter a valid weight.');
      return;
    }

    const newWeight: CreateWeightInput = {
      dateTime: createDateTimeFromDateAndTimeValue(date, time),
      weight: weightInKg,
    };

    await onWeightAdded(newWeight);

    resetForm();
    onClose();
  };

  if (!open) {
    return null;
  }

  return (
    <EntryDialog
      open={open}
      title='Add weight'
      description='Log your current weight to track your progress'
      icon={<FiActivity size={30} />}
      closeLabel='Close add weight modal'
      isSubmitting={isSubmitting}
      backdropClassName='add-weight-modal-backdrop'
      dialogClassName='add-weight-modal'
      headerClassName='add-weight-modal__header'
      iconClassName='add-weight-modal__icon'
      titleClassName='add-weight-modal__title'
      descriptionClassName='add-weight-modal__description'
      onClose={handleClose}
    >
      <form className='entry-dialog__form add-weight-modal__form' onSubmit={handleSubmit}>
        <div className='entry-dialog__row add-weight-modal__row'>
          <DateField
            id='weight-date'
            label='Date'
            value={date}
            onChange={setDate}
            disabled={isSubmitting}
          />

          <TimeField
            id='weight-time'
            label='Time'
            value={time}
            onChange={setTime}
            disabled={isSubmitting}
          />
        </div>

        <Label className='entry-dialog__field add-weight-modal__field' htmlFor='weight-input'>
          <span className='entry-dialog__label add-weight-modal__label'>Weight</span>

          <div className='add-weight-modal__input-with-unit'>
            <Input
              id='weight-input'
              className='add-weight-modal__input add-weight-modal__input--with-unit'
              type='number'
              min='0'
              step='0.1'
              value={weight}
              onChange={(event) => setWeight(event.target.value)}
              placeholder={unitSystem === 'metric' ? '88.3' : '194.7'}
              disabled={isSubmitting}
              required
            />

            <span className='add-weight-modal__unit'>{weightUnit}</span>
          </div>
        </Label>

        {(localError || error) && (
          <p className='entry-dialog__error add-weight-modal__error'>{localError || error}</p>
        )}

        <footer className='entry-dialog__footer add-weight-modal__footer'>
          <Button
            size='lg'
            icon={<FiActivity size={20} />}
            variant='solid'
            color='primary'
            type='submit'
          >
            {isSubmitting ? 'Adding...' : 'Add weight'}
          </Button>

          <Button onClick={handleClose} disabled={isSubmitting} variant='text' color='muted'>
            Cancel
          </Button>
        </footer>
      </form>
    </EntryDialog>
  );
};
