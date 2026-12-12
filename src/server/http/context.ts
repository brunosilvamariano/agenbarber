export type EndpointContext = {
  user: { id: number; role: string };
  body: Record<string, unknown>;
  params: Record<string, string>;
  request: Request;
};
