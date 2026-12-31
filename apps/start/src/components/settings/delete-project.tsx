import type { IServiceProjectWithClients } from '@openpanel/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addHours, format, startOfHour } from 'date-fns';
import { TrashIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Widget, WidgetBody, WidgetHead } from '@/components/widget';
import { useTranslation } from '@/i18n';
import { handleError, useTRPC } from '@/integrations/trpc/react';
import { showConfirm } from '@/modals';

interface Props {
  project: IServiceProjectWithClients;
}

export default function DeleteProject({ project }: Props) {
  const trpc = useTRPC();
  const { locale } = useTranslation();
  const isZh = locale === 'zh-CN';

  const queryClient = useQueryClient();
  const { data: organization } = useQuery(
    trpc.organization.get.queryOptions({
      organizationId: project.organizationId,
    })
  );
  // When the whole organization is scheduled for deletion, this project's
  // deletion is part of it and can only be cancelled at the organization level.
  const isOrgScheduledForDeletion = !!organization?.deleteAt;
  const mutation = useMutation(
    trpc.project.delete.mutationOptions({
      onError: handleError,
      onSuccess: () => {
        toast.success(
          isZh ? '项目已加入删除计划' : 'Project is scheduled for deletion'
        );
        queryClient.invalidateQueries(
          trpc.project.getProjectWithClients.queryFilter({
            projectId: project.id,
          })
        );
      },
    })
  );

  const cancelDeletionMutation = useMutation(
    trpc.project.cancelDeletion.mutationOptions({
      onError: handleError,
      onSuccess: () => {
        toast.success(
          isZh ? '已取消项目删除计划' : 'Project deletion cancelled'
        );
        queryClient.invalidateQueries(
          trpc.project.getProjectWithClients.queryFilter({
            projectId: project.id,
          })
        );
      },
    })
  );

  const deleteTitle = isZh ? '删除项目' : 'Delete Project';

  return (
    <Widget className="w-full max-w-screen-md">
      <WidgetHead>
        <span className="title">{deleteTitle}</span>
      </WidgetHead>
      <WidgetBody className="space-y-4">
        <p>
          {isZh
            ? '删除此项目将从当前工作区中移除该项目及其所有数据，并在 24 小时后永久删除。'
            : "Deleting your project will remove it from your organization and all of its data. It'll be permanently deleted after 24 hours."}
        </p>
        {project?.deleteAt && (
          <Alert variant="destructive">
            <AlertTitle>
              {isZh ? '项目已计划删除' : 'Project scheduled for deletion'}
            </AlertTitle>
            <AlertDescription>
              {isZh ? '此项目将于 ' : 'This project will be deleted on '}
              <span className="font-medium">
                {
                  // add 1 hour and round to the nearest hour
                  // Since we run cron once an hour
                  format(
                    startOfHour(addHours(project.deleteAt, 1)),
                    'yyyy-MM-dd HH:mm:ss'
                  )
                }
              </span>
              {isZh
                ? ' 被删除，与该项目关联的所有事件也将一并删除。'
                : '. Any event associated with this project will be deleted.'}
              {isOrgScheduledForDeletion &&
                (isZh
                  ? ' 整个工作区当前已计划删除，如需保留此项目，请前往工作区设置取消删除。'
                  : ' The whole organization is scheduled for deletion. To keep this project, cancel the deletion from the organization settings.')}
            </AlertDescription>
          </Alert>
        )}
        <div className="flex justify-start gap-4">
          {project?.deleteAt && (
            <Button
              disabled={isOrgScheduledForDeletion}
              loading={cancelDeletionMutation.isPending}
              onClick={() => {
                cancelDeletionMutation.mutate({ projectId: project.id });
              }}
              variant="outline"
            >
              {isZh ? '取消删除' : 'Cancel deletion'}
            </Button>
          )}
          <Button
            disabled={!!project?.deleteAt}
            icon={TrashIcon}
            loading={mutation.isPending}
            onClick={() => {
              showConfirm({
                title: deleteTitle,
                text: isZh
                  ? '确定要删除此项目吗？'
                  : 'Are you sure you want to delete this project?',
                onConfirm: () => {
                  mutation.mutate({ projectId: project.id });
                },
              });
            }}
            variant="destructive"
          >
            {deleteTitle}
          </Button>
        </div>
      </WidgetBody>
    </Widget>
  );
}
