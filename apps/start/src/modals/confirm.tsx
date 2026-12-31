import { popModal } from '.';
import { ModalContent, ModalHeader } from './Modal/Container';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';

export type ConfirmProps = {
  title: string;
  text: string;
  onConfirm: () => void;
  onCancel?: () => void;
};

export default function Confirm({
  title,
  text,
  onConfirm,
  onCancel,
}: ConfirmProps) {
  const { t } = useTranslation();
  return (
    <ModalContent>
      <ModalHeader title={title} />
      <p className="-mt-2 text-base">{text}</p>
      <DialogFooter>
        <Button
          onClick={() => {
            popModal('Confirm');
            onCancel?.();
          }}
          variant="outline"
        >
          {t('common.cancel')}
        </Button>
        <Button
          onClick={() => {
            popModal('Confirm');
            onConfirm();
          }}
        >
          {t('common.confirm')}
        </Button>
      </DialogFooter>
    </ModalContent>
  );
}
