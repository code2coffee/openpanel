import { zodResolver } from '@hookform/resolvers/zod';
import { zCreateReference } from '@openpanel/core/modules/reference/reference.constants';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { popModal } from '.';
import { ModalContent, ModalHeader } from './Modal/Container';
import { InputWithLabel } from '@/components/forms/input-with-label';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { InputDateTime } from '@/components/ui/input-date-time';
import { useAppParams } from '@/hooks/use-app-params';
import { useTranslation } from '@/i18n';
import { handleError, useTRPC } from '@/integrations/trpc/react';

type IForm = z.infer<typeof zCreateReference>;

interface AddReferenceProps {
  title?: string;
  description?: string;
  datetime?: string;
}

export default function AddReference({
  title,
  description,
  datetime,
}: AddReferenceProps = {}) {
  const { projectId } = useAppParams();
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const queryClient = useQueryClient();
  const { register, handleSubmit, formState, control } = useForm<IForm>({
    resolver: zodResolver(zCreateReference),
    defaultValues: {
      title: title ?? '',
      description: description ?? '',
      projectId,
      datetime: datetime || new Date().toISOString(),
    },
  });

  const trpc = useTRPC();
  const mutation = useMutation(
    trpc.reference.create.mutationOptions({
      onSuccess() {
        queryClient.invalidateQueries(trpc.reference.pathFilter());
        toast(isZh ? '操作成功' : 'Success', {
          description: isZh ? '参考标记已创建。' : 'Reference created.',
        });
        popModal();
      },
      onError: handleError,
    })
  );

  return (
    <ModalContent>
      <ModalHeader title={isZh ? '新建参考标记' : 'Add reference'} />
      <form
        className="flex flex-col gap-4"
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
      >
        <InputWithLabel
          label={isZh ? '标题' : 'Title'}
          {...register('title')}
          autoFocus
        />
        <InputWithLabel
          label={t('common.description')}
          {...register('description')}
        />
        <Controller
          control={control}
          name="datetime"
          render={({ field }) => (
            <InputDateTime
              {...field}
              label={isZh ? '日期与时间' : 'Date and time'}
            />
          )}
        />
        <DialogFooter>
          <Button onClick={() => popModal()} type="button" variant="outline">
            {t('common.cancel')}
          </Button>
          <Button disabled={!formState.isDirty} type="submit">
            {t('common.create')}
          </Button>
        </DialogFooter>
      </form>
    </ModalContent>
  );
}
