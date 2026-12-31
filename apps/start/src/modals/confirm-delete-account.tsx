import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { popModal } from '.';
import { ModalContent, ModalHeader } from './Modal/Container';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n';
import { handleError, useTRPC } from '@/integrations/trpc/react';

const CONFIRMATION = 'DELETE';

export default function ConfirmDeleteAccount() {
  const trpc = useTRPC();
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const [confirmation, setConfirmation] = useState('');

  const mutation = useMutation(
    trpc.user.delete.mutationOptions({
      onError: handleError,
      onSuccess: () => {
        toast.success(
          isZh ? '你的账号已删除' : 'Your account has been deleted'
        );
        // The session is now gone server-side; send the user back to the start.
        window.location.href = '/';
      },
    })
  );

  const canDelete = confirmation.trim() === CONFIRMATION;

  return (
    <ModalContent>
      <ModalHeader
        text={
          isZh
            ? '你的账号及所有个人数据将被永久删除。你创建且没有其他管理员的工作区及其下所有项目与事件也将一并移除，此操作无法撤销。'
            : 'Your account and all of your personal data will be permanently deleted. Organizations you created that have no other admin will also be removed, along with their projects and events. This cannot be undone.'
        }
        title={t('account.deleteAccount')}
      />
      <div className="col gap-2">
        <label className="font-medium text-sm" htmlFor="confirm-delete-account">
          {isZh ? (
            <>
              请输入 <span className="font-bold">{CONFIRMATION}</span> 以确认
            </>
          ) : (
            <>
              Type <span className="font-bold">{CONFIRMATION}</span> to confirm
            </>
          )}
        </label>
        <Input
          autoComplete="off"
          autoFocus
          id="confirm-delete-account"
          onChange={(e) => setConfirmation(e.target.value)}
          placeholder={CONFIRMATION}
          value={confirmation}
        />
      </div>
      <DialogFooter>
        <Button onClick={() => popModal()} variant="secondary">
          {t('common.cancel')}
        </Button>
        <Button
          disabled={!canDelete}
          loading={mutation.isPending}
          onClick={() => mutation.mutate()}
          variant="destructive"
        >
          {t('account.deleteAccount')}
        </Button>
      </DialogFooter>
    </ModalContent>
  );
}
