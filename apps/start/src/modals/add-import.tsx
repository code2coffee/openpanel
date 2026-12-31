import { zodResolver } from '@hookform/resolvers/zod';
import type {
  IAmplitudeImportConfig,
  IImportConfig,
  IMixpanelImportConfig,
  IUmamiImportConfig,
} from '@openpanel/core/modules/import/import.constants';
import {
  zAmplitudeImportConfig,
  zMixpanelImportConfig,
  zUmamiImportConfig,
} from '@openpanel/core/modules/import/import.constants';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { CalendarIcon } from 'lucide-react';
import { useFieldArray, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { popModal, pushModal } from '.';
import { ModalContent, ModalHeader } from './Modal/Container';
import { InputWithLabel, WithLabel } from '@/components/forms/input-with-label';
import { ProjectMapper } from '@/components/project-mapper';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAppParams } from '@/hooks/use-app-params';
import { useTranslation } from '@/i18n';
import { useTRPC } from '@/integrations/trpc/react';
import { cn } from '@/lib/utils';

type Provider = 'umami' | 'plausible' | 'mixpanel' | 'amplitude';

interface AddImportProps {
  provider: Provider;
  name: string;
  types: ('file' | 'api')[];
}

type UmamiFormData = z.infer<typeof zUmamiImportConfig>;
type MixpanelFormData = z.infer<typeof zMixpanelImportConfig>;
type AmplitudeFormData = z.infer<typeof zAmplitudeImportConfig>;

interface UmamiImportProps {
  onSubmit: (config: IUmamiImportConfig) => void;
  isPending: boolean;
  organizationId: string;
}

function UmamiImport({
  onSubmit,
  isPending,
  organizationId,
}: UmamiImportProps) {
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const trpc = useTRPC();
  const { data: projects = [] } = useQuery(
    trpc.project.list.queryOptions({
      organizationId,
    })
  );

  const form = useForm<UmamiFormData>({
    resolver: zodResolver(zUmamiImportConfig),
    defaultValues: {
      provider: 'umami',
      type: 'file',
      fileUrl: '',
      projectMapper: [],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'projectMapper',
  });

  const handleSubmit = form.handleSubmit((data) => {
    onSubmit(data);
  });

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <div className="space-y-4 py-4">
        <InputWithLabel
          error={form.formState.errors.fileUrl?.message}
          info={
            isZh
              ? '请提供可公开访问的导出 CSV 文件 URL。'
              : 'Provide a publicly accessible URL to your exported CSV file.'
          }
          label={isZh ? '文件 URL' : 'File URL'}
          placeholder="https://example.com/export.csv"
          {...form.register('fileUrl')}
        />

        <ProjectMapper
          append={append}
          fields={fields}
          projects={projects}
          register={form.register}
          remove={remove}
          setValue={form.setValue}
          watch={form.watch}
        />
      </div>

      <div className="flex justify-between">
        <Button onClick={() => popModal()} type="button" variant="outline">
          {t('common.cancel')}
        </Button>
        <Button disabled={isPending} type="submit">
          {isPending
            ? isZh
              ? '启动中...'
              : 'Starting...'
            : isZh
              ? '开始导入'
              : 'Start Import'}
        </Button>
      </div>
    </form>
  );
}

interface MixpanelImportProps {
  onSubmit: (config: IMixpanelImportConfig) => void;
  isPending: boolean;
  organizationId: string;
}

function MixpanelImport({
  onSubmit,
  isPending,
  organizationId,
}: MixpanelImportProps) {
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const trpc = useTRPC();
  const form = useForm<MixpanelFormData>({
    resolver: zodResolver(zMixpanelImportConfig),
    defaultValues: {
      provider: 'mixpanel',
      type: 'api',
      serviceAccount: '',
      serviceSecret: '',
      projectId: '',
      from: '',
      to: '',
    },
  });

  const handleDateRangeSelect = () => {
    pushModal('DateRangerPicker', {
      startDate: form.getValues('from')
        ? new Date(form.getValues('from'))
        : undefined,
      endDate: form.getValues('to')
        ? new Date(form.getValues('to'))
        : undefined,
      onChange: ({ startDate, endDate }) => {
        form.setValue('from', format(startDate, 'yyyy-MM-dd'));
        form.setValue('to', format(endDate, 'yyyy-MM-dd'));
        form.trigger('from');
        form.trigger('to');
      },
    });
  };

  const handleSubmit = form.handleSubmit((data) => {
    onSubmit(data);
  });

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <div className="space-y-4 py-4">
        <InputWithLabel
          error={form.formState.errors.serviceAccount?.message}
          label="Service Account"
          placeholder="Eg. xxx.xxx.mp-service-account"
          {...form.register('serviceAccount')}
        />

        <InputWithLabel
          error={form.formState.errors.serviceSecret?.message}
          label="Service Secret"
          placeholder={
            isZh
              ? '你的 Mixpanel Service Secret'
              : 'Your Mixpanel service secret'
          }
          type="password"
          {...form.register('serviceSecret')}
        />

        <InputWithLabel
          error={form.formState.errors.projectId?.message}
          label="Project ID"
          placeholder={
            isZh ? '你的 Mixpanel Project ID' : 'Your Mixpanel project ID'
          }
          {...form.register('projectId')}
        />

        <WithLabel
          info={
            form.getValues('from') && form.getValues('to')
              ? undefined
              : isZh
                ? '选择要导入的数据日期范围'
                : 'Select the date range for importing data'
          }
          label={isZh ? '日期范围' : 'Date Range'}
        >
          <Button
            className={cn(
              'w-full justify-start text-left font-normal',
              !(form.getValues('from') && form.getValues('to')) &&
                'text-muted-foreground'
            )}
            onClick={handleDateRangeSelect}
            type="button"
            variant="outline"
          >
            <CalendarIcon className="mr-2 h-4 w-4" />
            {form.getValues('from') && form.getValues('to') ? (
              <>
                {format(new Date(form.getValues('from')), 'LLL dd, y')} -{' '}
                {format(new Date(form.getValues('to')), 'LLL dd, y')}
              </>
            ) : (
              <span>{isZh ? '选择日期范围' : 'Pick a date range'}</span>
            )}
          </Button>
        </WithLabel>

        <InputWithLabel
          error={form.formState.errors.mapScreenViewProperty?.message}
          info={isZh ? '如不适用可留空' : 'Leave empty if not applicable'}
          label={isZh ? '页面名称属性' : 'Screen View Property'}
          placeholder={
            isZh
              ? '输入包含页面名称的属性名'
              : 'Enter the name of the property that contains the screen name'
          }
          {...form.register('mapScreenViewProperty')}
        />

        <WithLabel
          info={
            isZh
              ? '选择项目所在的 Mixpanel 数据中心'
              : 'Select the Mixpanel data center your project uses'
          }
          label={isZh ? '数据驻留区域' : 'Data Residency'}
        >
          <Select
            onValueChange={(value) =>
              form.setValue('dataResidency', value as 'us' | 'eu' | 'in')
            }
            value={form.watch('dataResidency') ?? 'us'}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder={isZh ? 'US（默认）' : 'US (default)'} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="us">
                {isZh ? 'US（默认）' : 'US (default)'}
              </SelectItem>
              <SelectItem value="eu">EU</SelectItem>
              <SelectItem value="in">{isZh ? '印度' : 'India'}</SelectItem>
            </SelectContent>
          </Select>
        </WithLabel>
      </div>

      <div className="flex justify-between">
        <Button onClick={() => popModal()} type="button" variant="outline">
          {t('common.cancel')}
        </Button>
        <Button disabled={isPending} type="submit">
          {isPending
            ? isZh
              ? '启动中...'
              : 'Starting...'
            : isZh
              ? '开始导入'
              : 'Start Import'}
        </Button>
      </div>
    </form>
  );
}

interface AmplitudeImportProps {
  onSubmit: (config: IAmplitudeImportConfig) => void;
  isPending: boolean;
  organizationId: string;
}

function AmplitudeImport({ onSubmit, isPending }: AmplitudeImportProps) {
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const form = useForm<AmplitudeFormData>({
    resolver: zodResolver(zAmplitudeImportConfig),
    defaultValues: {
      provider: 'amplitude',
      type: 'api',
      apiKey: '',
      secretKey: '',
      from: '',
      to: '',
    },
  });

  const handleDateRangeSelect = () => {
    pushModal('DateRangerPicker', {
      startDate: form.getValues('from')
        ? new Date(form.getValues('from'))
        : undefined,
      endDate: form.getValues('to')
        ? new Date(form.getValues('to'))
        : undefined,
      onChange: ({ startDate, endDate }) => {
        form.setValue('from', format(startDate, 'yyyy-MM-dd'));
        form.setValue('to', format(endDate, 'yyyy-MM-dd'));
        form.trigger('from');
        form.trigger('to');
      },
    });
  };

  const handleSubmit = form.handleSubmit((data) => {
    onSubmit(data);
  });

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <div className="space-y-4 py-4">
        <InputWithLabel
          error={form.formState.errors.apiKey?.message}
          info={
            isZh
              ? '位于 Amplitude 的 Settings → Projects → General。'
              : 'Settings → Projects → General in Amplitude.'
          }
          label="API Key"
          placeholder={
            isZh ? '你的 Amplitude API Key' : 'Your Amplitude API key'
          }
          {...form.register('apiKey')}
        />

        <InputWithLabel
          error={form.formState.errors.secretKey?.message}
          label="Secret Key"
          placeholder={
            isZh ? '你的 Amplitude Secret Key' : 'Your Amplitude secret key'
          }
          type="password"
          {...form.register('secretKey')}
        />

        <WithLabel
          info={
            form.getValues('from') && form.getValues('to')
              ? undefined
              : isZh
                ? '选择要导入的数据日期范围'
                : 'Select the date range for importing data'
          }
          label={isZh ? '日期范围' : 'Date Range'}
        >
          <Button
            className={cn(
              'w-full justify-start text-left font-normal',
              !(form.getValues('from') && form.getValues('to')) &&
                'text-muted-foreground'
            )}
            onClick={handleDateRangeSelect}
            type="button"
            variant="outline"
          >
            <CalendarIcon className="mr-2 h-4 w-4" />
            {form.getValues('from') && form.getValues('to') ? (
              <>
                {format(new Date(form.getValues('from')), 'LLL dd, y')} -{' '}
                {format(new Date(form.getValues('to')), 'LLL dd, y')}
              </>
            ) : (
              <span>{isZh ? '选择日期范围' : 'Pick a date range'}</span>
            )}
          </Button>
        </WithLabel>

        <InputWithLabel
          error={form.formState.errors.mapScreenViewProperty?.message}
          info={isZh ? '如不适用可留空' : 'Leave empty if not applicable'}
          label={isZh ? '页面名称属性' : 'Screen View Property'}
          placeholder={
            isZh
              ? '输入包含页面名称的属性名'
              : 'Enter the name of the property that contains the screen name'
          }
          {...form.register('mapScreenViewProperty')}
        />

        <WithLabel
          info={
            isZh
              ? '选择项目所在的 Amplitude 数据区域'
              : 'Select the Amplitude data region your project uses'
          }
          label={isZh ? '数据驻留区域' : 'Data Residency'}
        >
          <Select
            onValueChange={(value) =>
              form.setValue('dataResidency', value as 'us' | 'eu')
            }
            value={form.watch('dataResidency') ?? 'us'}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder={isZh ? 'US（默认）' : 'US (default)'} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="us">
                {isZh ? 'US（默认）' : 'US (default)'}
              </SelectItem>
              <SelectItem value="eu">EU</SelectItem>
            </SelectContent>
          </Select>
        </WithLabel>
      </div>

      <div className="flex justify-between">
        <Button onClick={() => popModal()} type="button" variant="outline">
          {t('common.cancel')}
        </Button>
        <Button disabled={isPending} type="submit">
          {isPending
            ? isZh
              ? '启动中...'
              : 'Starting...'
            : isZh
              ? '开始导入'
              : 'Start Import'}
        </Button>
      </div>
    </form>
  );
}

export default function AddImport({ provider, name }: AddImportProps) {
  const { projectId, organizationId } = useAppParams();
  const { locale } = useTranslation();
  const isZh = locale === 'zh-CN';
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const createImport = useMutation(
    trpc.import.create.mutationOptions({
      onSuccess() {
        toast.success(isZh ? '已开始导入' : 'Import started', {
          description: isZh
            ? '你的数据导入任务已加入处理队列。'
            : 'Your data import has been queued for processing.',
        });
        popModal();
        queryClient.invalidateQueries(trpc.import.list.pathFilter());
      },
      onError: (error) => {
        toast.error(isZh ? '导入失败' : 'Import failed', {
          description: error.message,
        });
      },
    })
  );

  const handleImportSubmit = (config: IImportConfig) => {
    createImport.mutate({
      projectId,
      provider: config.provider,
      config,
    });
  };

  return (
    <ModalContent>
      <ModalHeader title={isZh ? `从 ${name} 导入` : `Import from ${name}`} />

      {provider === 'umami' && (
        <UmamiImport
          isPending={createImport.isPending}
          onSubmit={handleImportSubmit}
          organizationId={organizationId}
        />
      )}

      {provider === 'mixpanel' && (
        <MixpanelImport
          isPending={createImport.isPending}
          onSubmit={handleImportSubmit}
          organizationId={organizationId}
        />
      )}

      {provider === 'amplitude' && (
        <AmplitudeImport
          isPending={createImport.isPending}
          onSubmit={handleImportSubmit}
          organizationId={organizationId}
        />
      )}
    </ModalContent>
  );
}
