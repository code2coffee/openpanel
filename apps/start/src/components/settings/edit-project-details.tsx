import { zodResolver } from '@hookform/resolvers/zod';
import type { IServiceProjectWithClients } from '@openpanel/core';
import type { OrganizationLocale } from '@openpanel/core/modules/organization/organization.constants';
import { zProject } from '@openpanel/core/modules/project/project.constants';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { SaveIcon } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import AnimateHeight from '@/components/animate-height';
import { InputWithLabel, WithLabel } from '@/components/forms/input-with-label';
import TagInput from '@/components/forms/tag-input';
import { Button } from '@/components/ui/button';
import { CheckboxInput } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Widget, WidgetBody, WidgetHead } from '@/components/widget';
import { useOrganizationAccess } from '@/hooks/use-organization-access';
import {
  LOCALE_CONFIG,
  resolveOptionalLocale,
  SUPPORTED_LOCALES,
  useI18n,
} from '@/i18n';
import { handleError, useTRPC } from '@/integrations/trpc/react';

const FOLLOW_WORKSPACE_VALUE = '__workspace__';

type Props = { project: IServiceProjectWithClients };

const validator = zProject.pick({
  name: true,
  id: true,
  domain: true,
  cors: true,
  crossDomain: true,
  allowUnsafeRevenueTracking: true,
  defaultLocale: true,
});
type IForm = z.infer<typeof validator>;

export default function EditProjectDetails({ project }: Props) {
  const { role } = useOrganizationAccess(project.organizationId);
  // Viewers are always read-only; per-project read/write grants for members
  // are enforced authoritatively by `project.update` on the server.
  const isReadOnly = role === 'viewer';
  const { workspaceEffectiveLocale, setProjectDefaultLocale, t } = useI18n();
  const router = useRouter();
  const [hasDomain, setHasDomain] = useState(project.domain !== null);
  const form = useForm<IForm>({
    resolver: zodResolver(validator),
    defaultValues: {
      id: project.id,
      name: project.name,
      domain: project.domain,
      cors: project.cors,
      crossDomain: project.crossDomain,
      allowUnsafeRevenueTracking: project.allowUnsafeRevenueTracking,
      defaultLocale: resolveOptionalLocale(project.defaultLocale),
    },
  });
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const mutation = useMutation(
    trpc.project.update.mutationOptions({
      onError: handleError,
      onSuccess: (updated) => {
        const nextLocale = resolveOptionalLocale(updated?.defaultLocale);
        setProjectDefaultLocale(nextLocale);
        toast.success(t('language.projectUpdatedToast'));
        form.reset({
          id: updated?.id ?? project.id,
          name: updated?.name ?? form.getValues('name'),
          domain: updated?.domain ?? null,
          cors: updated?.cors ?? [],
          crossDomain: updated?.crossDomain ?? false,
          allowUnsafeRevenueTracking:
            updated?.allowUnsafeRevenueTracking ?? false,
          defaultLocale: nextLocale,
        });
        queryClient.invalidateQueries(
          trpc.project.list.queryFilter({
            organizationId: project.organizationId,
          })
        );
        queryClient.invalidateQueries(
          trpc.project.getProjectWithClients.queryFilter({
            projectId: project.id,
          })
        );
        router.invalidate();
      },
    })
  );

  const onSubmit = (values: IForm) => {
    if (isReadOnly) {
      return;
    }
    if (hasDomain) {
      let error = false;
      if (values.cors.length === 0) {
        form.setError('cors', {
          type: 'required',
          message: t('language.projectDetails.corsRequired'),
        });
        error = true;
      }

      if (!values.domain) {
        form.setError('domain', {
          type: 'required',
          message: t('language.projectDetails.domainRequired'),
        });
        error = true;
      }

      if (error) {
        return;
      }
    }

    mutation.mutate(hasDomain ? values : { ...values, cors: [], domain: null });
  };

  return (
    <Widget className="w-full max-w-screen-md">
      <WidgetHead>
        <span className="title">{t('language.workspaceDetailsTitle')}</span>
      </WidgetHead>
      <WidgetBody>
        <form className="col gap-4" onSubmit={form.handleSubmit(onSubmit)}>
          <InputWithLabel
            disabled={isReadOnly}
            label={t('common.name')}
            {...form.register('name')}
          />

          <Controller
            control={form.control}
            name="defaultLocale"
            render={({ field }) => {
              const selectValue = field.value ?? FOLLOW_WORKSPACE_VALUE;
              return (
                <WithLabel label={t('language.projectDefaultLabel')}>
                  <Select
                    disabled={isReadOnly}
                    onValueChange={(nextValue) => {
                      field.onChange(
                        nextValue === FOLLOW_WORKSPACE_VALUE
                          ? null
                          : (nextValue as OrganizationLocale)
                      );
                    }}
                    value={selectValue}
                  >
                    <SelectTrigger
                      aria-label={t('language.projectDefaultLabel')}
                      className="w-full"
                      data-testid="project-default-locale-trigger"
                    >
                      <SelectValue
                        placeholder={t('language.workspaceDefaultPlaceholder')}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={FOLLOW_WORKSPACE_VALUE}>
                        {t('language.projectDefaultFollowWorkspace')}
                      </SelectItem>
                      {SUPPORTED_LOCALES.map((localeOption) => (
                        <SelectItem key={localeOption} value={localeOption}>
                          {LOCALE_CONFIG[localeOption].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="mt-1.5 text-muted-foreground text-xs">
                    {t('language.projectDefaultDescription', {
                      language: LOCALE_CONFIG[workspaceEffectiveLocale].label,
                    })}
                  </p>
                </WithLabel>
              );
            }}
          />

          <div className="-mb-2 flex items-center justify-between gap-2">
            <Label className="mb-0">
              {t('language.projectDetails.domain')}
            </Label>
            <Switch
              checked={hasDomain}
              disabled={isReadOnly}
              onCheckedChange={setHasDomain}
            />
          </div>
          <AnimateHeight open={hasDomain}>
            <Input
              disabled={isReadOnly}
              placeholder="https://example.com"
              {...form.register('domain')}
              className="mb-4"
              error={form.formState.errors.domain?.message}
            />

            <Controller
              control={form.control}
              name="cors"
              render={({ field }) => (
                <WithLabel
                  error={form.formState.errors.cors?.message}
                  label={t('language.projectDetails.allowedDomains')}
                >
                  <TagInput
                    {...field}
                    error={form.formState.errors.cors?.message}
                    onChange={(newValue) => {
                      field.onChange(
                        newValue.map((item) => {
                          const trimmed = item.trim();
                          if (
                            trimmed.startsWith('http://') ||
                            trimmed.startsWith('https://') ||
                            trimmed === '*'
                          ) {
                            return trimmed;
                          }
                          return `https://${trimmed}`;
                        })
                      );
                    }}
                    placeholder={t('language.projectDetails.addDomain')}
                    renderTag={(tag) =>
                      tag === '*'
                        ? t('language.projectDetails.allowAllDomains')
                        : tag
                    }
                    value={field.value ?? []}
                  />
                </WithLabel>
              )}
            />
            <Controller
              control={form.control}
              name="crossDomain"
              render={({ field }) => {
                return (
                  <WithLabel
                    className="mt-4"
                    label={t('language.projectDetails.crossDomainSupport')}
                  >
                    <CheckboxInput
                      checked={field.value}
                      disabled={isReadOnly}
                      onBlur={field.onBlur}
                      onCheckedChange={field.onChange}
                      ref={field.ref}
                    >
                      <div>
                        {t('language.projectDetails.enableCrossDomain')}
                      </div>
                      <div className="font-normal text-muted-foreground">
                        {t('language.projectDetails.enableCrossDomainDesc')}
                      </div>
                    </CheckboxInput>
                  </WithLabel>
                );
              }}
            />
          </AnimateHeight>

          <Controller
            control={form.control}
            name="allowUnsafeRevenueTracking"
            render={({ field }) => {
              return (
                <WithLabel label={t('language.projectDetails.revenueTracking')}>
                  <CheckboxInput
                    checked={field.value}
                    disabled={isReadOnly}
                    onBlur={field.onBlur}
                    onCheckedChange={field.onChange}
                    ref={field.ref}
                  >
                    <div>{t('language.projectDetails.allowUnsafeRevenue')}</div>
                    <div className="font-normal text-muted-foreground">
                      {t('language.projectDetails.allowUnsafeRevenueDesc')}
                    </div>
                  </CheckboxInput>
                </WithLabel>
              );
            }}
          />

          {isReadOnly && (
            <p className="text-muted-foreground text-xs">
              {t('language.projectReadOnlyHint')}
            </p>
          )}

          <Button
            className="self-start"
            disabled={isReadOnly || mutation.isPending}
            icon={SaveIcon}
            loading={mutation.isPending}
            type="submit"
          >
            {t('common.save')}
          </Button>
        </form>
      </WidgetBody>
    </Widget>
  );
}
