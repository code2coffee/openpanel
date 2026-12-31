import type { IServiceProjectWithClients } from '@openpanel/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Widget, WidgetBody, WidgetHead } from '@/components/widget';
import { useTranslation } from '@/i18n';
import { handleError, useTRPC } from '@/integrations/trpc/react';

interface Props {
  project: IServiceProjectWithClients;
}

export default function EditProjectAi({ project }: Props) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { locale } = useTranslation();
  const isZh = locale === 'zh-CN';
  const mutation = useMutation(
    trpc.project.update.mutationOptions({
      onError: handleError,
      onSuccess: () => {
        toast.success(isZh ? 'AI 设置已更新' : 'AI settings updated');
        queryClient.invalidateQueries(
          trpc.project.getProjectWithClients.queryFilter({
            projectId: project.id,
          })
        );
      },
    })
  );

  return (
    <div className="space-y-6">
      <Widget>
        <WidgetHead>
          <span className="title">{isZh ? '内容存储' : 'Content storage'}</span>
        </WidgetHead>
        <WidgetBody className="col gap-4">
          <div className="row items-center justify-between gap-6">
            <div className="col gap-1">
              <Label htmlFor="ai-store-content">
                {isZh
                  ? '存储 Prompt 与 Completion 内容'
                  : 'Store prompts and completions'}
              </Label>
              <p className="text-muted-foreground text-sm">
                {isZh
                  ? '关闭后，OpenPanel 仍会记录模型、Token、成本、延迟与错误，但会在落库前丢弃消息、输出和工具定义。已存储的内容无论开关状态均会在 30 天后过期。'
                  : 'When off, OpenPanel keeps model, tokens, cost, latency and errors for every call but drops the messages, outputs and tool definitions before they are stored. Stored content expires after 30 days either way.'}
              </p>
            </div>
            <Switch
              checked={project.aiStoreContent}
              disabled={mutation.isPending}
              id="ai-store-content"
              onCheckedChange={(checked) =>
                mutation.mutate({ id: project.id, aiStoreContent: checked })
              }
            />
          </div>
        </WidgetBody>
      </Widget>
      <Widget>
        <WidgetHead>
          <span className="title">{isZh ? '计费价格' : 'Pricing'}</span>
        </WidgetHead>
        <WidgetBody>
          <p className="text-muted-foreground text-sm">
            {isZh ? (
              <>
                成本在数据写入时按内置主流模型价格目录计算。你也可以在事件中上报{' '}
                <code className="font-mono">cost</code>{' '}
                字段以记录网关返回的实际价格。未收录模型的调用成本记为 0。
              </>
            ) : (
              <>
                Cost is computed at ingest from a built-in price catalog
                covering the major providers. Send{' '}
                <code className="font-mono">cost</code> on an event to store the
                price your gateway reports instead. Calls to a model that is not
                in the catalog are stored with a cost of zero.
              </>
            )}
          </p>
        </WidgetBody>
      </Widget>
    </div>
  );
}
