export interface McpToolDescriptor {
  name: string;
  description?: string;
  inputSchema?: unknown;
}

export interface McpClient {
  listTools(): Promise<readonly McpToolDescriptor[]>;
  callTool(name: string, input: unknown): Promise<unknown>;
}
