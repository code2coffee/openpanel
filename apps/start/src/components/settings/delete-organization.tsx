import type { IServiceOrganization } from '@openpanel/core';
import { isOrganizationAdminRole } from '@openpanel/core/modules/organization/organization.constants';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addHours, format, startOfHour } from 'date-fns';
import { TrashIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Widget, WidgetBody, WidgetHead } from '@/components/widget';
import { useTranslation } from '@/i18n';
import { handleError, useTRPC } from '@/integrations/trpc/react';
import { pushModal } from '@/modals';

interface Props {
  organization: IServiceOrganization;
}

export default function DeleteOrganization({ organization }: Props) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { data: myAccess } = useQuery(
    trpc.organization.myAccess.queryOptions({
      organizationId: organization.id,
    })
  );

  const cancelDeletionMutation = useMutation(
    trpc.organization.cancelDeletion.mutationOptions({
      onError: handleError,
      onSuccess: () => {
        toast.success(t('language.deletionCancelledToast'));
        queryClient.invalidateQueries(
          trpc.organization.get.queryFilter({
            organizationId: organization.id,
          })
        );
      },
    })
  );

  // Only admins can delete the organization. The server enforces this too.
  if (!(myAccess && isOrganizationAdminRole(myAccess.role))) {
    return null;
  }

  // Block deletion while a paid subscription is still active and not cancelled.
  const blockDeletion =
    organization.hasSubscription && !organization.isWillBeCanceled;

  return (
    <Widget className="w-full max-w-screen-md">
      <WidgetHead>
        <span className="title">{t('language.deleteOrganizationTitle')}</span>
      </WidgetHead>
      <WidgetBody className="space-y-4">
        <p>{t('language.deleteOrganizationDescription')}</p>
        {organization.deleteAt && (
          <Alert variant="destructive">
            <AlertTitle>{t('language.scheduledDeletionTitle')}</AlertTitle>
            <AlertDescription>
              {t('language.scheduledDeletionDescription', {
                date: format(
                  startOfHour(addHours(organization.deleteAt, 1)),
                  'yyyy-MM-dd HH:mm:ss'
                ),
              })}
            </AlertDescription>
          </Alert>
        )}
        {blockDeletion && !organization.deleteAt && (
          <Alert variant="destructive">
            <AlertTitle>{t('language.activeSubscriptionTitle')}</AlertTitle>
            <AlertDescription>
              {t('language.activeSubscriptionDescription')}
            </AlertDescription>
          </Alert>
        )}
        <div className="flex justify-start gap-4">
          {organization.deleteAt && (
            <Button
              loading={cancelDeletionMutation.isPending}
              onClick={() => {
                cancelDeletionMutation.mutate({
                  organizationId: organization.id,
                });
              }}
              variant="outline"
            >
              {t('language.cancelDeletion')}
            </Button>
          )}
          <Button
            disabled={blockDeletion || !!organization.deleteAt}
            icon={TrashIcon}
            onClick={() => {
              pushModal('ConfirmDeleteOrganization', {
                organizationId: organization.id,
                organizationName: organization.name,
              });
            }}
            variant="destructive"
          >
            {t('language.deleteOrganizationTitle')}
          </Button>
        </div>
      </WidgetBody>
    </Widget>
  );
}
