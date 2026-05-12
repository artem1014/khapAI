import { AppError } from "../../shared/errors/app-error.js";
import type { McpClient, McpToolDescriptor } from "./mcp-client.interface.js";

const STUB_MESSAGE =
  "MCP client not configured in 001-telegram-text-intake";

export class N8nMcpClient implements McpClient {
  public listTools(): Promise<readonly McpToolDescriptor[]> {
    throw new AppError("N8N_MCP_UNAVAILABLE", STUB_MESSAGE);
  }

  public callTool(_name: string, _input: unknown): Promise<unknown> {
    throw new AppError("N8N_MCP_UNAVAILABLE", STUB_MESSAGE);
  }
}
