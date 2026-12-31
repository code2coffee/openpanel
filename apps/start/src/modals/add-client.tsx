import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SaveIcon } from 'lucide-react';
import { useId } from 'react';
import type { SubmitHandler } from 'react-hook-form';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { popModal } from '.';
import { ModalContent, ModalHeader } from './Modal/Container';
import { CreateClientSuccess } from '@/components/clients/create-client-success';
import {
  fieldMessageId,
  InputWithLabel,
  WithLabel,
} from '@/components/forms/input-with-label';
import { Button, buttonVariants } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { DialogFooter } from '@/components/ui/dialog';
import { useAppParams } from '@/hooks/use-app-params';
import { useTranslation } from '@/i18n';
import { handleError, useTRPC } from '@/integrations/trpc/react';
import { cn } from '@/utils/cn';

type ClientType = 'write' | 'read' | 'root';

const CLIENT_TYPE_ITEMS: { value: ClientType; label: string }[] = [
  { value: 'write', label: 'Write (for ingestion)' },
  { value: 'read', label: 'Read (access export API)' },
  { value: 'root', label: 'Root (access export API)' },
];

const CLIENT_TYPE_HINTS: Record<ClientType, string> = {
  write: 'The default client type, used for ingesting data',
  read: "Can read this project's data from the export API",
  root: "Can read any project's data from the export API",
};

const validation = z.object({
  name: z.string().min(1),
  type: z.enum(['read', 'write', 'root']),
});

type IForm = z.infer<typeof validation>;

export interface AddClientProps {
  name?: string;
  type?: IForm['type'];
}

export default function AddClient({ name, type }: AddClientProps = {}) {
  const clientTypeId = useId();
  const { organizationId, projectId } = useAppParams();
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const clientTypeItems: { value: ClientType; label: string }[] = isZh
    ? [
        { value: 'write', label: 'Write（用于事件上报）' },
        { value: 'read', label: 'Read（访问导出 API）' },
        { value: 'root', label: 'Root（访问导出 API）' },
      ]
    : CLIENT_TYPE_ITEMS;
  const clientTypeHints: Record<ClientType, string> = isZh
    ? {
        write: '默认客户端类型，用于上报事件数据',
        read: '可通过导出 API 读取当前项目的数据',
        root: '可通过导出 API 读取任意项目的数据',
      }
    : CLIENT_TYPE_HINTS;
  const form = useForm<IForm>({
    resolver: zodResolver(validation),
    defaultValues: {
      name: name ?? '',
      type: type ?? 'write',
    },
  });
  const queryClient = useQueryClient();
  const trpc = useTRPC();
  const mutation = useMutation(
    trpc.client.create.mutationOptions({
      onSuccess() {
        toast.success(isZh ? '客户端创建成功' : 'Client created successfully');
        queryClient.invalidateQueries(
          trpc.project.getProjectWithClients.pathFilter()
        );
        queryClient.invalidateQueries(
          trpc.client.list.queryFilter({ projectId })
        );
      },
      onError: handleError,
    })
  );

  const onSubmit: SubmitHandler<IForm> = (values) => {
    mutation.mutate({
      name: values.name,
      type: values.type,
      projectId,
      organizationId,
    });
  };

  return (
    <ModalContent>
      {mutation.isSuccess ? (
        <>
          <ModalHeader
            text={isZh ? '客户端已创建' : 'Your client is created'}
            title={isZh ? '操作成功' : 'Success'}
          />
          <CreateClientSuccess {...mutation.data} />
          <div className="mt-4 flex gap-4">
            <a
              className={cn(buttonVariants({ variant: 'secondary' }), 'flex-1')}
              href="https://openpanel.dev/docs"
              rel="noreferrer"
              target="_blank"
            >
              {isZh ? '阅读文档' : 'Read docs'}
            </a>
            <Button className="flex-1" onClick={() => popModal()}>
              {t('common.close')}
            </Button>
          </div>
        </>
      ) : (
        <>
          <ModalHeader title={isZh ? '创建客户端' : 'Create a client'} />
          <form
            className="flex flex-col gap-4"
            onSubmit={form.handleSubmit(onSubmit)}
          >
            <InputWithLabel
              error={form.formState.errors.name?.message}
              label={isZh ? '客户端名称' : 'Client name'}
              placeholder={isZh ? '例如：我的应用客户端' : 'Eg. My App Client'}
              {...form.register('name')}
            />

            <Controller
              control={form.control}
              name="type"
              render={({ field }) => (
                <WithLabel
                  hint={clientTypeHints[field.value]}
                  id={clientTypeId}
                  label={isZh ? '客户端类型' : 'Type of client'}
                >
                  <Combobox
                    {...field}
                    aria-describedby={fieldMessageId(clientTypeId)}
                    className="w-full"
                    id={clientTypeId}
                    items={clientTypeItems}
                    onChange={field.onChange}
                    placeholder={
                      isZh ? '选择客户端类型' : 'Select a client type'
                    }
                  />
                </WithLabel>
              )}
            />
            <DialogFooter>
              <Button
                onClick={() => popModal()}
                type="button"
                variant={'secondary'}
              >
                {t('common.cancel')}
              </Button>
              <Button
                icon={SaveIcon}
                loading={mutation.isPending}
                type="submit"
              >
                {t('common.create')}
              </Button>
            </DialogFooter>
          </form>
        </>
      )}
    </ModalContent>
  );
}
