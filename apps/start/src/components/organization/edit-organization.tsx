import type { IServiceOrganization } from '@openpanel/core';
import type {
  OrganizationLocale,
  zEditOrganization,
} from '@openpanel/core/modules/organization/organization.constants';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { InputWithLabel, WithLabel } from '@/components/forms/input-with-label';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Widget, WidgetBody, WidgetHead } from '@/components/widget';
import { useOrganizationAccess } from '@/hooks/use-organization-access';
import {
  LOCALE_CONFIG,
  resolveOptionalLocale,
  SUPPORTED_LOCALES,
  useI18n,
} from '@/i18n';
import { handleError, useTRPC } from '@/integrations/trpc/react';

const UNSET_LOCALE_VALUE = '__default__';

type IForm = z.infer<typeof zEditOrganization>;

interface EditOrganizationProps {
  organization: IServiceOrganization;
}

export default function EditOrganization({
  organization,
}: EditOrganizationProps) {
  const { isAdmin } = useOrganizationAccess(organization.id);
  const { setWorkspaceDefaultLocale, t } = useI18n();
  const router = useRouter();
  const { register, handleSubmit, formState, reset, control } = useForm<IForm>({
    defaultValues: {
      id: organization.id,
      name: organization.name,
      timezone: organization.timezone ?? undefined,
      defaultLocale: resolveOptionalLocale(organization.defaultLocale),
    },
  });

  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const mutation = useMutation(
    trpc.organization.update.mutationOptions({
      onSuccess(res) {
        const nextLocale = resolveOptionalLocale(res.defaultLocale);
        setWorkspaceDefaultLocale(nextLocale);
        toast(t('language.updatedToastTitle'), {
          description: t('language.updatedToastDescription'),
        });
        reset({
          id: res.id,
          name: res.name,
          timezone: res.timezone ?? undefined,
          defaultLocale: nextLocale,
        });
        queryClient.invalidateQueries(trpc.organization.get.pathFilter());
        queryClient.invalidateQueries(trpc.organization.list.pathFilter());
        router.invalidate();
      },
      onError: handleError,
    })
  );

  return (
    <form
      onSubmit={handleSubmit((values) => {
        if (!isAdmin) {
          return;
        }
        mutation.mutate(values);
      })}
    >
      <Widget>
        <WidgetHead className="flex items-center justify-between">
          <span className="title">{t('language.workspaceDetailsTitle')}</span>
        </WidgetHead>
        <WidgetBody className="col gap-4">
          <InputWithLabel
            className="flex-1"
            disabled={!isAdmin}
            label={t('common.name')}
            {...register('name')}
          />
          <Controller
            control={control}
            name="timezone"
            render={({ field }) => (
              <WithLabel label={t('settings.timezone')}>
                <Combobox
                  className="w-full"
                  disabled={!isAdmin}
                  items={['UTC', ...Intl.supportedValuesOf('timeZone')].map(
                    (item) => ({
                      value: item,
                      label: item,
                    })
                  )}
                  onChange={field.onChange}
                  placeholder={t('common.selectOption')}
                  value={field.value}
                  variant="input"
                />
              </WithLabel>
            )}
          />
          <Controller
            control={control}
            name="defaultLocale"
            render={({ field }) => {
              const selectValue = field.value ?? UNSET_LOCALE_VALUE;
              return (
                <WithLabel label={t('language.workspaceDefaultLabel')}>
                  <Select
                    disabled={!isAdmin}
                    onValueChange={(nextValue) => {
                      field.onChange(
                        nextValue === UNSET_LOCALE_VALUE
                          ? null
                          : (nextValue as OrganizationLocale)
                      );
                    }}
                    value={selectValue}
                  >
                    <SelectTrigger
                      aria-label={t('language.workspaceDefaultLabel')}
                      className="w-full"
                      data-testid="workspace-default-locale-trigger"
                    >
                      <SelectValue
                        placeholder={t('language.workspaceDefaultPlaceholder')}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={UNSET_LOCALE_VALUE}>
                        {t('language.workspaceDefaultUnset')}
                      </SelectItem>
                      {SUPPORTED_LOCALES.map((localeOption) => (
                        <SelectItem key={localeOption} value={localeOption}>
                          {LOCALE_CONFIG[localeOption].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="mt-1.5 text-muted-foreground text-xs">
                    {t('language.workspaceDefaultDescription')}
                  </p>
                </WithLabel>
              );
            }}
          />
          {!isAdmin && (
            <p className="text-muted-foreground text-xs">
              {t('language.adminOnlyHint')}
            </p>
          )}
          <Button
            className="self-end"
            disabled={!(isAdmin && formState.isDirty) || mutation.isPending}
            loading={mutation.isPending}
            size="sm"
            type="submit"
          >
            {t('common.save')}
          </Button>
        </WidgetBody>
      </Widget>
    </form>
  );
}
