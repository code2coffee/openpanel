import { createFileRoute } from '@tanstack/react-router';
import { ExternalLinkIcon, PlusIcon } from 'lucide-react';
import CopyInput from '@/components/forms/copy-input';
import Syntax from '@/components/syntax';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button, buttonVariants } from '@/components/ui/button';
import { useAppContext } from '@/hooks/use-app-context';
import { useTranslation } from '@/i18n';
import { pushModal } from '@/modals';
import { cn } from '@/utils/cn';

export const Route = createFileRoute(
  '/_app/$organizationId/$projectId/settings/_tabs/mcp'
)({
  component: Component,
});

const TOKEN_PLACEHOLDER = 'BASE64_TOKEN';
const DOCS_URL = 'https://openpanel.dev/docs/mcp';

type AiClient = {
  id: string;
  name: string;
  description: React.ReactNode;
  configFile?: string;
  language: 'json' | 'bash';
  snippet: (mcpUrl: string) => string;
};

const buildClients = (mcpEndpoint: string, isZh: boolean): AiClient[] => {
  const url = mcpEndpoint;
  const headers = { Authorization: `Bearer ${TOKEN_PLACEHOLDER}` };
  // Fallback for clients that can't send headers.
  const urlWithToken = `${mcpEndpoint}?token=${TOKEN_PLACEHOLDER}`;

  return [
    {
      id: 'claude-desktop',
      name: 'Claude Desktop',
      description: isZh ? (
        <>
          将以下配置添加到 <code>claude_desktop_config.json</code>。可通过{' '}
          <strong>Settings → Developer → Edit Config</strong> 打开该文件。
        </>
      ) : (
        <>
          Add the following block to <code>claude_desktop_config.json</code>.
          You can open it from{' '}
          <strong>Settings → Developer → Edit Config</strong>.
        </>
      ),
      configFile:
        'macOS: ~/Library/Application Support/Claude/claude_desktop_config.json',
      language: 'json',
      snippet: () =>
        JSON.stringify(
          {
            mcpServers: {
              openpanel: {
                type: 'streamable-http',
                url,
                headers,
              },
            },
          },
          null,
          2
        ),
    },
    {
      id: 'claude-code',
      name: 'Claude Code (CLI)',
      description: isZh ? (
        <>
          在终端运行一次以下命令。如果当前环境无法传递请求头，请改用{' '}
          <code>"{urlWithToken}"</code> 作为 URL 并移除 <code>--header</code>{' '}
          参数。
        </>
      ) : (
        <>
          Run this once in your terminal. If your setup can't pass headers, use{' '}
          <code>"{urlWithToken}"</code> as the URL instead and drop the{' '}
          <code>--header</code> flag.
        </>
      ),
      language: 'bash',
      snippet: () =>
        `claude mcp add --transport http openpanel ${url} \\\n  --header "Authorization: Bearer ${TOKEN_PLACEHOLDER}"`,
    },
    {
      id: 'cursor',
      name: 'Cursor',
      description: isZh ? (
        <>
          将该服务添加到全局配置 <code>~/.cursor/mcp.json</code> 或项目配置{' '}
          <code>.cursor/mcp.json</code> 中。
        </>
      ) : (
        <>
          Add the server to your global config at{' '}
          <code>~/.cursor/mcp.json</code> or your project config at{' '}
          <code>.cursor/mcp.json</code>.
        </>
      ),
      configFile: '~/.cursor/mcp.json',
      language: 'json',
      snippet: () =>
        JSON.stringify(
          {
            mcpServers: {
              openpanel: {
                url,
                transport: 'streamable-http',
                headers,
              },
            },
          },
          null,
          2
        ),
    },
    {
      id: 'windsurf',
      name: 'Windsurf',
      description: isZh ? (
        <>
          将该服务添加到 <code>~/.codeium/windsurf/mcp_config.json</code>
          。Windsurf 同时支持 <code>serverUrl</code> 和 <code>url</code>。
        </>
      ) : (
        <>
          Add the server to <code>~/.codeium/windsurf/mcp_config.json</code>.
          Windsurf accepts both <code>serverUrl</code> and <code>url</code>.
        </>
      ),
      configFile: '~/.codeium/windsurf/mcp_config.json',
      language: 'json',
      snippet: () =>
        JSON.stringify(
          {
            mcpServers: {
              openpanel: {
                serverUrl: url,
                headers,
              },
            },
          },
          null,
          2
        ),
    },
    {
      id: 'vscode',
      name: 'VS Code (Copilot)',
      description: isZh ? (
        <>
          将该服务添加到工作区的 <code>.vscode/mcp.json</code> 或用户级 MCP
          配置中。
        </>
      ) : (
        <>
          Add the server to <code>.vscode/mcp.json</code> in your workspace, or
          to your user-level MCP config.
        </>
      ),
      configFile: '.vscode/mcp.json',
      language: 'json',
      snippet: () =>
        JSON.stringify(
          {
            servers: {
              openpanel: {
                type: 'http',
                url,
                headers,
              },
            },
          },
          null,
          2
        ),
    },
    {
      id: 'raycast',
      name: 'Raycast',
      description: isZh ? (
        <>
          复制下方 JSON，然后在 Raycast 中运行 <strong>Install Server</strong>{' '}
          命令，它会自动从剪贴板填充表单。该安装表单仅接受 URL，因此 Token
          需放在查询参数中。
        </>
      ) : (
        <>
          Copy the JSON below, then run the <strong>Install Server</strong>{' '}
          command in Raycast — it auto-fills the form from your clipboard. The
          install form takes a URL only, so the token goes in the query string.
        </>
      ),
      language: 'json',
      snippet: () =>
        JSON.stringify(
          {
            name: 'openpanel',
            transport: 'streamable-http',
            url: urlWithToken,
          },
          null,
          2
        ),
    },
  ];
};

function Component() {
  const { apiUrl } = useAppContext();
  const { locale } = useTranslation();
  const isZh = locale === 'zh-CN';
  const mcpEndpoint = `${apiUrl}/mcp`;
  const clients = buildClients(mcpEndpoint, isZh);

  return (
    <div className="col gap-6">
      <div className="col gap-2">
        <h2 className="font-semibold text-lg">
          {isZh ? 'MCP 服务' : 'MCP Server'}
        </h2>
        <p className="text-muted-foreground text-sm">
          {isZh
            ? '将任意兼容 MCP 的 AI 客户端（Claude、Cursor、Windsurf 等）连接到你的 OpenPanel 数据。大多数工具用于读取（事件、会话、用户画像、漏斗、留存等），但也可创建、编辑和删除仪表盘与报表，请将 Token 视为具有写入权限。'
            : 'Connect any MCP-compatible AI client (Claude, Cursor, Windsurf, …) to your OpenPanel data. Most of its tools read — events, sessions, profiles, funnels, retention and more — but it can also create, edit and delete dashboards and reports, so treat the token as write access.'}
        </p>
      </div>

      <div className="col gap-2">
        <CopyInput label={isZh ? '端点地址' : 'Endpoint'} value={mcpEndpoint} />
        <p className="text-muted-foreground text-xs">
          {isZh ? (
            <>
              通过 <code>Authorization: Bearer</code> 请求头发送 Token，并将{' '}
              <code>{TOKEN_PLACEHOLDER}</code> 替换为{' '}
              <code>base64(clientId:clientSecret)</code>
              。无法设置请求头的客户端可改用 <code>?token=</code> 查询参数。
            </>
          ) : (
            <>
              Send your token as an <code>Authorization: Bearer</code> header,
              with <code>base64(clientId:clientSecret)</code> in place of{' '}
              <code>{TOKEN_PLACEHOLDER}</code>. Clients that can't set headers
              take it as a <code>?token=</code> query param instead.
            </>
          )}
        </p>
      </div>

      <div className="col gap-3 rounded-lg border bg-def-200 p-4">
        <div className="col gap-1">
          <div className="font-medium">
            {isZh ? '需要 Token？' : 'Need a token?'}
          </div>
          <p className="text-muted-foreground text-sm">
            {isZh ? (
              <>
                仅 <code>read</code> 和 <code>root</code> 客户端可通过 MCP
                认证。请创建一个客户端并在成功页面复制 MCP Token（仅显示一次）。
              </>
            ) : (
              <>
                Only <code>read</code> and <code>root</code> clients can
                authenticate with MCP. Create one and copy the MCP token from
                the success screen — it's only shown once.
              </>
            )}
          </p>
        </div>
        <div>
          <Button icon={PlusIcon} onClick={() => pushModal('AddClient')}>
            {isZh ? '创建 MCP 客户端' : 'Create MCP client'}
          </Button>
        </div>
      </div>

      <div className="col gap-2">
        <div className="font-medium">
          {isZh ? '配置你的 AI 客户端' : 'Configure your AI client'}
        </div>
        <Accordion className="rounded-lg border" collapsible type="single">
          {clients.map((client) => (
            <AccordionItem className="px-4" key={client.id} value={client.id}>
              <AccordionTrigger>{client.name}</AccordionTrigger>
              <AccordionContent className="col gap-3">
                <p className="text-muted-foreground text-sm">
                  {client.description}
                </p>
                {client.configFile && (
                  <p className="text-muted-foreground text-xs">
                    <span className="font-medium">
                      {isZh ? '配置文件：' : 'Config file:'}
                    </span>{' '}
                    <code>{client.configFile}</code>
                  </p>
                )}
                <Syntax
                  className="border"
                  code={client.snippet(mcpEndpoint)}
                  language={client.language}
                />
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>

      <a
        className={cn(buttonVariants({ variant: 'outline' }), 'self-start')}
        href={DOCS_URL}
        rel="noreferrer"
        target="_blank"
      >
        <ExternalLinkIcon className="h-4 w-4" />
        {isZh ? '阅读完整 MCP 文档' : 'Read the full MCP docs'}
      </a>
    </div>
  );
}
